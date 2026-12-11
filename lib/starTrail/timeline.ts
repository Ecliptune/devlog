import { clamp, easeOutCubic, lerp, segment, type Range } from "./math.ts";

/** 노출 동안 하늘이 도는 각도 — 시간당 15°라 6시간 노출에 해당한다 */
export const SWEEP_DEG = 90;

/** 연출 단계(초). 노출이 길고 나머지는 무대 전환이다. 하늘은 노출이 끝나도 멈추지 않고 마무리 내내 돈다 */
export const PHASES = {
  lookUp: [0, 1.1],
  aperture: [1.1, 2.3],
  exposure: [2.3, 8.7],
  release: [8.7, 10.5],
} as const satisfies Record<string, Range>;

export const DURATION = PHASES.release[1];

/** 노출이 쌓이며 하늘빛과 희미한 별이 자리 잡는 구간 — 마무리 전에 다 차오른다 */
const BUILD: Range = [PHASES.exposure[0], 7.9];
/** 하늘은 처음 이만큼(초)만 부드럽게 가속하고 그 뒤로는 실제 하늘처럼 같은 속도로 돈다 */
const SWEEP_EASE_IN = 0.8;

/** 동작 줄이기: 돌거나 움직이지 않고 완성된 사진만 겹쳤다가 사라진다 */
const REDUCED = { in: [0, 0.6], out: [4.6, 5.6] } as const satisfies Record<string, Range>;
export const REDUCED_DURATION = REDUCED.out[1];

/** 중간에 나갈 때 평소로 돌아가는 시간. 궤적은 앞쪽 QUICK_FX 안에 먼저 걷힌다 */
export const QUICK_RELEASE = 0.9;
const QUICK_FX = 0.55;
const QUICK_PAGE: Range = [0.25, QUICK_RELEASE];

export type TrailState = {
  /** 본문·헤더가 보이는 정도 — 1이면 평소 */
  readonly page: number;
  readonly header: number;
  /** 하늘을 올려다보며 별이 내려간 정도 0..1 */
  readonly drift: number;
  /** 셔터가 열리기 전 평소 별의 반짝임 크기. 0이면 궤적 레이어로 그린다 */
  readonly twinkle: number;
  /** 연출이 시작될 때 날던 유성의 남은 밝기 */
  readonly shots: number;
  readonly vignette: number;
  readonly glow: number;
  /** 극에서 멀수록 궤적을 덜어 내는 세기 */
  readonly falloff: number;
  /** 마무리에서 바깥부터 궤적이 지워진 정도 */
  readonly dissolve: number;
  /** 조리개가 열리며 드러난 희미한 별의 밝기 */
  readonly faint: number;
  /** 궤적 레이어 전체 밝기 */
  readonly field: number;
  /** 원래 자리로 돌아오는 평소 별의 밝기 */
  readonly live: number;
  readonly caption: number;
  /** 하늘이 돈 정도 0..1 — 1이면 SWEEP_DEG */
  readonly sweep: number;
  /** 별 색이 색온도 쪽으로 옮겨 간 정도 */
  readonly tint: number;
  /** 조리개가 열려 화면의 별이 밝아진 배율 */
  readonly gain: number;
  /** 새로 드러난 희미한 별의 점 밝기 배율 */
  readonly boost: number;
};

function smootherstep(t: number): number {
  const x = clamp(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function ramp(t: number, range: Range): number {
  return smootherstep(segment(t, range));
}

/** 하늘이 돈 정도 — 노출이 끝나는 순간 1(SWEEP_DEG)이 되고, 감속하지 않고 그 뒤로도 같은 속도로 돌아
    마무리에서 궤적이 바깥부터 지워지는 동안에도 멈추지 않는다 */
function sweepAt(t: number): number {
  const [e0, e1] = PHASES.exposure;
  const run = Math.max(0, t - e0);
  const a = SWEEP_EASE_IN;
  const turned = run < a ? (run * run) / (2 * a) : run - a / 2;
  return turned / (e1 - e0 - a / 2);
}

function naturalState(t: number): TrailState {
  const [rs, end] = PHASES.release;
  const look = ramp(t, PHASES.lookUp);
  const ap = ramp(t, PHASES.aperture);
  const ex = segment(t, BUILD);
  const lightOut = ramp(t, [rs + 0.2, rs + 1.2]);
  return {
    /* 올려다볼 때 헤더와 본문은 함께 걷힌다(헤더가 먼저 걷히면 그 밑을 지나는 본문이 헤더 띠에 드러난다).
       본문은 궤적이 거의 지워진 뒤에 돌아오고, 헤더는 본문보다 조금 앞선다 */
    page: 1 - look * (1 - ramp(t, [rs + 0.8, end])),
    header: 1 - look * (1 - ramp(t, [rs + 0.8, end - 0.2])),
    drift: easeOutCubic(segment(t, PHASES.lookUp)) * (1 - ramp(t, [rs + 0.6, end])),
    twinkle: 1 - look,
    shots: 1 - segment(t, [0, 0.45]),
    vignette: ap * (1 - lightOut),
    glow: (0.5 * ap + 0.5 * smootherstep(ex)) * (1 - lightOut),
    falloff: ap,
    dissolve: segment(t, [rs, rs + 1]),
    faint: ap,
    field: 1,
    live: ramp(t, [rs + 0.2, rs + 1.1]),
    caption: ap * (1 - ramp(t, [rs, rs + 0.6])),
    sweep: sweepAt(t),
    tint: ap,
    gain: 1 + 0.15 * ap,
    boost: 1 + ap * (1.4 - 1.2 * smootherstep(ex)),
  };
}

function reducedState(t: number): TrailState {
  const on = ramp(t, REDUCED.in) * (1 - ramp(t, REDUCED.out));
  return {
    page: 1 - on,
    header: 1 - on,
    drift: 0,
    twinkle: 0,
    shots: 0,
    vignette: on,
    glow: on,
    falloff: on,
    dissolve: 0,
    faint: 1,
    field: on,
    live: 1 - on,
    caption: on,
    sweep: 1,
    tint: 1,
    gain: 1.15,
    boost: 1,
  };
}

/** 연출 시작 뒤 t초의 상태. exitAt이 있으면 그 순간의 모습에서 짧게 평소로 돌아간다(하늘은 계속 돈다) */
export function trailState(t: number, exitAt: number | null, reduced: boolean): TrailState {
  const at = reduced ? reducedState : naturalState;
  if (exitAt === null || t <= exitAt) return at(t);
  const s = at(exitAt);
  const fx = ramp(t, [exitAt, exitAt + QUICK_FX]);
  const page = ramp(t, [exitAt + QUICK_PAGE[0], exitAt + QUICK_PAGE[1]]);
  return {
    ...s,
    sweep: at(t).sweep,
    page: lerp(s.page, 1, page),
    header: lerp(s.header, 1, page),
    drift: lerp(s.drift, 0, page),
    twinkle: s.twinkle > 0 ? lerp(s.twinkle, 1, fx) : 0,
    shots: lerp(s.shots, 0, fx),
    vignette: lerp(s.vignette, 0, fx),
    glow: lerp(s.glow, 0, fx),
    field: lerp(s.field, 0, fx),
    live: lerp(s.live, 1, fx),
    caption: lerp(s.caption, 0, fx),
  };
}

export function trailEnd(exitAt: number | null, reduced: boolean): number {
  const end = reduced ? REDUCED_DURATION : DURATION;
  return exitAt === null ? end : Math.min(end, exitAt + QUICK_RELEASE);
}

/** 마무리가 시작되면 이미 돌아가는 중이라 나가기를 받지 않는다 */
export function canExit(t: number, reduced: boolean): boolean {
  return t < (reduced ? REDUCED.out[0] : PHASES.release[0]);
}

/** 나가기를 원한 프레임의 exitAt — 이미 나가는 중이거나 마무리가 시작됐으면 그대로 둔다 */
export function exitTime(exitAt: number | null, t: number, reduced: boolean): number | null {
  return exitAt === null && canExit(t, reduced) ? t : exitAt;
}

/** 캡션에 적을 노출 시간(분) — 하늘이 SWEEP_DEG를 지나 더 돌면 6시간을 넘겨 계속 흐른다 */
export function exposureMinutes(sweep: number): number {
  return Math.round(((Math.max(0, sweep) * SWEEP_DEG) / 15) * 60);
}

export function formatElapsed(template: string, minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = String(minutes % 60).padStart(2, "0");
  return template.replace("{h}", String(h)).replace("{m}", m);
}
