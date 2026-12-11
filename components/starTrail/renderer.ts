import { COLORS, skyDrift, type ColorKey, type TrailField, type Viewport } from "@/lib/starTrail/field";
import { TAU, lerp, smoothstep } from "@/lib/starTrail/math";
import { SWEEP_DEG, type TrailState } from "@/lib/starTrail/timeline";

const SWEEP_RAD = (SWEEP_DEG * Math.PI) / 180;
/** 극에서 가장 먼 곳의 궤적을 이만큼 덜어 낸다(q² 비례) — 바깥 궤적이 길어 빽빽해지는 것을 누른다 */
const FALLOFF = 0.4;
/** 마무리에서 바깥부터 지워지는 경계의 폭(극~모서리 거리 비율) */
const DISSOLVE_BAND = 0.6;
const ERASE_STOPS = 10;

/** 조리개가 열릴 때의 빛 — 연출을 열 때와 리사이즈 때만 만든다 */
export type TrailLight = { readonly vignette: CanvasGradient; readonly glow: CanvasGradient };

export function makeTrailLight(ctx: CanvasRenderingContext2D, view: Viewport): TrailLight {
  const { w, h } = view;
  const diag = Math.hypot(w, h) / 2;
  const vignette = ctx.createRadialGradient(w / 2, h * 0.46, diag * 0.42, w / 2, h * 0.46, diag * 1.08);
  vignette.addColorStop(0, "rgba(3, 5, 10, 0)");
  vignette.addColorStop(0.6, "rgba(3, 5, 10, 0.32)");
  vignette.addColorStop(1, "rgba(3, 5, 10, 0.72)");
  /* 노출이 쌓이며 하늘이 차갑게 밝아진다 — 지평선 쪽이 조금 더 */
  const glow = ctx.createLinearGradient(0, h, 0, 0);
  glow.addColorStop(0, "rgba(46, 60, 112, 0.30)");
  glow.addColorStop(0.45, "rgba(30, 40, 82, 0.16)");
  glow.addColorStop(1, "rgba(22, 28, 60, 0.10)");
  return { vignette, glow };
}

export type TrailPaint = {
  readonly field: TrailField;
  readonly state: TrailState;
  readonly view: Viewport;
  readonly light: TrailLight;
  /** 평소 별을 alpha 배율·반짝임 크기로 그린다 */
  readonly drawLive: (alpha: number, twinkle: number) => void;
  /** 연출이 시작될 때 날던 유성을 alpha 배율로 그린다 */
  readonly drawShots: (alpha: number) => void;
};

function tinted(from: ColorKey, to: ColorKey, k: number): string {
  const a = COLORS[from];
  const b = COLORS[to];
  return `rgb(${Math.round(lerp(a[0], b[0], k))}, ${Math.round(lerp(a[1], b[1], k))}, ${Math.round(lerp(a[2], b[2], k))})`;
}

/** 궤적은 밝기가 고른 호(장노출을 쌓은 사진처럼 꼬리가 흐려지지 않는다), 머리는 지금 별이 있는 자리 */
function drawField(ctx: CanvasRenderingContext2D, field: TrailField, s: TrailState, fixedAlpha?: number): void {
  const { x: px, y: py } = field.pole;
  /* 북쪽 하늘처럼 화면에서 반시계 방향으로 돈다 */
  const sweep = -s.sweep * SWEEP_RAD;
  const colors = new Map<string, string>();
  ctx.lineCap = "round";
  for (const b of field.buckets) {
    const mul = s.field * (b.faint ? s.faint : s.gain);
    if (fixedAlpha === undefined && mul <= 0.002) continue;
    const key = `${b.from}|${b.to}`;
    let color = colors.get(key);
    if (!color) {
      color = tinted(b.from, b.to, s.tint);
      colors.set(key, color);
    }
    if (sweep < -0.0005) {
      ctx.globalAlpha = fixedAlpha ?? Math.min(1, b.alpha * (b.faint ? 0.85 : 0.92) * mul);
      ctx.strokeStyle = color;
      ctx.lineWidth = b.width;
      ctx.beginPath();
      for (const it of b.items) {
        ctx.moveTo(px + Math.cos(it.a0) * it.R, py + Math.sin(it.a0) * it.R);
        ctx.arc(px, py, it.R, it.a0, it.a0 + sweep, true);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = fixedAlpha ?? Math.min(1, b.alpha * (b.faint ? s.boost : 1) * mul);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const it of b.items) {
      const a = it.a0 + sweep;
      const hx = px + Math.cos(a) * it.R;
      const hy = py + Math.sin(a) * it.R;
      ctx.moveTo(hx + it.head, hy);
      ctx.arc(hx, hy, it.head, 0, TAU);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** 극에서 멀수록 덜어 내고(falloff), 마무리에서는 바깥부터 지운다(dissolve) — 별마다 밝기를 나누지 않고 한 번에 */
function eraseField(ctx: CanvasRenderingContext2D, field: TrailField, s: TrailState, view: Viewport, dy: number): void {
  if (s.falloff <= 0 && s.dissolve <= 0) return;
  const { x: px, y: py } = field.pole;
  const edge = (1 + DISSOLVE_BAND) * (1 - s.dissolve);
  const g = ctx.createRadialGradient(px, py, 0, px, py, field.reach);
  for (let i = 0; i <= ERASE_STOPS; i++) {
    const q = i / ERASE_STOPS;
    const fall = s.falloff * FALLOFF * q * q;
    const gone = s.dissolve > 0 ? smoothstep((q - (edge - DISSOLVE_BAND)) / DISSOLVE_BAND) : 0;
    g.addColorStop(q, `rgba(0, 0, 0, ${(1 - (1 - fall) * (1 - gone)).toFixed(3)})`);
  }
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = g;
  ctx.fillRect(0, -dy, view.w, view.h);
  ctx.globalCompositeOperation = "source-over";
}

/** 보이지 않는 밝기(8비트로 2) — 0으로 반올림되면 브라우저가 그리기를 건너뛴다 */
const PRIME_ALPHA = 2 / 255;

/** 궤적·그라디언트 합성을 처음 그릴 때 GPU가 셰이더를 만드느라 한 번 멈춘다(빈 캐시에서 약 140ms).
    연출을 여는 프레임 위에 노출 중반의 한 장을 같은 방식으로 보이지 않게 덧그려, 그 멈춤을 궤적이
    나타나는 순간(1.1초)이 아니라 누른 순간으로 옮긴다. 다음 프레임이 캔버스를 지운다.
    빛은 불투명도 1에서 다른 경로를 타므로(노출 끝, 7.9초) 한 픽셀만 1로 그려 둔다 */
export function primeTrailPipelines(ctx: CanvasRenderingContext2D, p: TrailPaint): void {
  const { field, view, light, state } = p;
  ctx.save();
  drawField(ctx, field, { ...state, sweep: 0.5 }, PRIME_ALPHA);
  eraseField(ctx, field, { ...state, falloff: PRIME_ALPHA, dissolve: 0 }, view, 0);
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = light.glow;
  ctx.globalAlpha = PRIME_ALPHA;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.globalAlpha = 1;
  ctx.fillRect(0, 0, 1, 1);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = light.vignette;
  ctx.fillRect(0, 0, 1, 1);
  ctx.globalAlpha = PRIME_ALPHA;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.restore();
}

export function paintTrailFrame(ctx: CanvasRenderingContext2D, p: TrailPaint): void {
  const { field, state: s, view, light } = p;
  ctx.clearRect(0, 0, view.w, view.h);
  /* 하늘을 올려다보면 별이 조금 내려간다 */
  const dy = s.drift * skyDrift(view);
  ctx.save();
  ctx.translate(0, dy);
  if (s.twinkle > 0) {
    p.drawLive(1, s.twinkle);
  } else {
    drawField(ctx, field, s);
    eraseField(ctx, field, s, view, dy);
    /* 원래 별은 궤적이 시작된 자리로 돌아온다 */
    if (s.live > 0.001) p.drawLive(s.live, 1);
  }
  ctx.restore();
  if (s.glow > 0.001) {
    ctx.globalCompositeOperation = "destination-over";
    ctx.globalAlpha = s.glow;
    ctx.fillStyle = light.glow;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }
  if (s.shots > 0.001) p.drawShots(s.shots);
  if (s.vignette > 0.001) {
    ctx.globalAlpha = s.vignette;
    ctx.fillStyle = light.vignette;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.globalAlpha = 1;
  }
}
