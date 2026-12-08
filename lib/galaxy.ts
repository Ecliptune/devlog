/** 배경 별 캔버스의 계산 부분. DOM을 쓰지 않아 테스트에서 그대로 돌린다. */

export type Rng = () => number;

export interface Star {
  /** 화면 크기에 대한 비율 좌표(0~1) — 리사이즈해도 자리가 유지된다 */
  readonly nx: number;
  readonly ny: number;
  readonly r: number;
  readonly base: number;
  readonly amp: number;
  readonly phase: number;
  readonly speed: number;
  readonly gold: boolean;
}

/** 프레임마다 x·y·life가 바뀐다 */
export interface ShootingStar {
  x: number;
  y: number;
  readonly vx: number;
  readonly vy: number;
  life: number;
  readonly ttl: number;
  readonly tail: number;
  readonly gold: boolean;
}

/** 누르거나 뗀 순간의 자리와 시각(ms) */
export interface Press {
  readonly x: number;
  readonly y: number;
  readonly time: number;
}

export interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export const MAX_SHOTS = 6;

/** 별 하나가 차지하는 화면 넓이(px²) */
const STAR_DENSITY_PX = 16000;
const MIN_STARS = 60;
const MAX_STARS = 170;
/** 별 수가 이 비율 넘게 달라져야 다시 맞춘다 */
const RESYNC_RATIO = 0.2;

/** 이보다 많이 움직였거나 오래 눌렀으면 탭이 아니다(끌기, 길게 누르기) */
const TAP_SLOP_PX = 10;
const TAP_MAX_MS = 700;

/** 유성이 없을 때(반짝임만 있을 때)의 갱신 주기. 헤더 blur가 뒤 배경을 다시 계산하는 횟수를 줄인다. */
export const IDLE_TICK_MS = 45;

export function idleTick(time: number): number {
  return Math.floor(time / IDLE_TICK_MS);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function between(rng: Rng, min: number, max: number): number {
  return min + rng() * (max - min);
}

export function starTarget(width: number, height: number): number {
  return clamp(Math.round((width * height) / STAR_DENSITY_PX), MIN_STARS, MAX_STARS);
}

export function makeStar(rng: Rng): Star {
  return {
    nx: rng(),
    ny: rng(),
    r: between(rng, 0.4, 1.3),
    base: between(rng, 0.2, 0.75),
    amp: between(rng, 0.08, 0.35),
    phase: between(rng, 0, Math.PI * 2),
    speed: between(rng, 0.4, 1.3),
    gold: rng() < 0.12,
  };
}

/** 반짝이는 별의 그 순간 밝기. 진폭이 기본 밝기보다 큰 별도 완전히 꺼지지는 않는다. */
export function twinkleAlpha(star: Star, time: number): number {
  return clamp(star.base + Math.sin(time * 0.001 * star.speed + star.phase) * star.amp, 0.05, 1);
}

/** 화면 넓이에 맞는 별 목록을 돌려준다. 넓이가 조금만 바뀌었으면 받은 배열을 그대로 돌려준다. */
export function syncStars(
  stars: readonly Star[],
  width: number,
  height: number,
  rng: Rng,
): readonly Star[] {
  const target = starTarget(width, height);
  if (stars.length === 0) return Array.from({ length: target }, () => makeStar(rng));
  if (Math.abs(target - stars.length) / stars.length < RESYNC_RATIO) return stars;
  if (target < stars.length) return stars.slice(0, target);
  return [...stars, ...Array.from({ length: target - stars.length }, () => makeStar(rng))];
}

/** (cx, cy)를 지나 비스듬히 떨어지는 유성. 조금 위에서 출발해 수명 안에 그 지점을 지난다. */
export function makeShot(cx: number, cy: number, rng: Rng): ShootingStar {
  const angle = between(rng, Math.PI * 0.28, Math.PI * 0.4);
  const dir = rng() < 0.5 ? -1 : 1;
  const speed = between(rng, 420, 640);
  const vx = Math.cos(angle) * speed * dir;
  const vy = Math.sin(angle) * speed;
  const ttl = between(rng, 0.55, 0.8);
  const back = ttl * speed * between(rng, 0.35, 0.5);
  return {
    x: cx - (vx / speed) * back + between(rng, -30, 30),
    y: cy - (vy / speed) * back + between(rng, -24, 24),
    vx,
    vy,
    life: ttl,
    ttl,
    tail: between(rng, 90, 150),
    gold: rng() < 0.35,
  };
}

/** 유성을 더한다. 한꺼번에 MAX_SHOTS개까지만 두고 넘치면 오래된 것부터 뺀다. */
export function addShot(shots: readonly ShootingStar[], shot: ShootingStar): ShootingStar[] {
  return [...shots, shot].slice(-MAX_SHOTS);
}

export function isTap(down: Press, up: Press): boolean {
  return (
    up.time - down.time <= TAP_MAX_MS &&
    Math.hypot(up.x - down.x, up.y - down.y) <= TAP_SLOP_PX
  );
}

/** 줄 상자(글자 높이)를 줄 높이까지 넓히려면 위아래로 얼마씩 더해야 하는가. 줄 높이를 모르면(NaN) 0. */
export function linePad(lineHeight: number, boxHeight: number): number {
  const pad = (lineHeight - boxHeight) / 2;
  return pad > 0 ? pad : 0;
}

/** 점이 상자들 중 하나에 들어가는가. padY만큼 위아래로 넓혀 본다(글의 줄 사이 틈을 메우는 데 쓴다). */
export function containsPoint(boxes: Iterable<Box>, x: number, y: number, padY: number): boolean {
  for (const box of boxes) {
    if (x >= box.left && x <= box.right && y >= box.top - padY && y <= box.bottom + padY) {
      return true;
    }
  }
  return false;
}
