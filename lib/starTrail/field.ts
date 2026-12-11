import { clamp, mulberry32 } from "./math.ts";

export type Point = { readonly x: number; readonly y: number };
export type Viewport = { readonly w: number; readonly h: number };

/** 배경 캔버스에 지금 떠 있는 별(CSS px) */
export type SkyStar = {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly base: number;
  readonly gold: boolean;
};

export type ColorKey = "ink" | "cool" | "warm" | "gold";

/** 사이트 팔레트 안의 색온도 — 금색은 원래 금색 별에만 남긴다 */
export const COLORS: Record<ColorKey, readonly [number, number, number]> = {
  ink: [233, 235, 243],
  cool: [200, 212, 246],
  warm: [238, 222, 190],
  gold: [217, 179, 108],
};

/** sky: 화면에 떠 있던 별 · edge: 화면 밖에서 원을 그리며 들어오는 별 · faint: 조리개가 열려 드러난 별 */
export type TrailKind = "sky" | "edge" | "faint";

/** 극 기준 극좌표 — 시작 각도 a0에서 sweep만큼 돌고, 머리 점은 반지름 head로 찍는다 */
export type TrailItem = {
  readonly kind: TrailKind;
  readonly R: number;
  readonly a0: number;
  readonly head: number;
};

/** 같은 색·굵기·밝기의 궤적을 한 번의 stroke로 그리기 위한 묶음 */
export type TrailBucket = {
  readonly faint: boolean;
  readonly from: ColorKey;
  readonly to: ColorKey;
  readonly width: number;
  readonly alpha: number;
  readonly items: readonly TrailItem[];
};

export type TrailField = {
  readonly pole: Point;
  /** 극에서 가장 먼 화면 모서리까지(하늘이 내려가는 만큼 포함) — 희미하게 하는 그라디언트의 반경 */
  readonly reach: number;
  readonly buckets: readonly TrailBucket[];
  readonly count: number;
};

/** 실제 별 궤적 사진처럼 극은 화면 위쪽에 둔다. 누른 곳을 따르되 원이 화면 안에 읽히도록 당긴다 */
const POLE_X: readonly [number, number] = [0.22, 0.78];
const POLE_X_NARROW: readonly [number, number] = [0.3, 0.7];
const NARROW_W = 640;
const POLE_Y: readonly [number, number] = [0.12, 0.36];
/** 헤더(56px) 밑 16px */
const POLE_TOP_MIN = 72;

/** 하늘을 올려다볼 때 별이 내려가는 거리(화면 높이 비율) */
const SKY_DRIFT = 0.03;
/** 조리개가 열려 드러나는 희미한 별 — 데스크톱 화면 별 밀도(1/16000px²)의 2.1배 */
const FAINT_DENSITY = 2.1 / 16000;
export const FAINT_CAP = 700;
const EDGE_PAD = 3;
const ALPHA_STEP = 0.04;

const SKY_TEMPS: readonly (readonly [ColorKey, number])[] = [
  ["cool", 0.4],
  ["ink", 0.45],
  ["warm", 0.15],
];
const EXTRA_TEMPS: readonly (readonly [ColorKey, number])[] = [
  ["cool", 0.38],
  ["ink", 0.42],
  ["warm", 0.12],
  ["gold", 0.08],
];

export function skyDrift(view: Viewport): number {
  return Math.round(view.h * SKY_DRIFT);
}

export function polePoint(click: Point, view: Viewport): Point {
  const [x0, x1] = view.w < NARROW_W ? POLE_X_NARROW : POLE_X;
  return {
    x: clamp(click.x, view.w * x0, view.w * x1),
    y: clamp(click.y, Math.max(POLE_TOP_MIN, view.h * POLE_Y[0]), view.h * POLE_Y[1]),
  };
}

function poleSeed(pole: Point): number {
  return (Math.imul(Math.round(pole.x), 73856093) ^ Math.imul(Math.round(pole.y), 19349663) ^ 0x5eed) >>> 0;
}

function pick(rng: () => number, weights: readonly (readonly [ColorKey, number])[]): ColorKey {
  let x = rng();
  for (const [key, w] of weights) {
    x -= w;
    if (x < 0) return key;
  }
  return weights[weights.length - 1][0];
}

function quantize(alpha: number): number {
  return Math.max(ALPHA_STEP, Math.round(alpha / ALPHA_STEP) * ALPHA_STEP);
}

/** 극 둘레를 돌 별 전체. 화면 밖·희미한 별은 극 좌표로 정해지는 시드에서 나와 같은 극이면 같은 하늘이 된다 */
export function buildTrailField(stars: readonly SkyStar[], pole: Point, view: Viewport): TrailField {
  const rng = mulberry32(poleSeed(pole));
  const between = (a: number, b: number) => a + rng() * (b - a);
  const reach =
    Math.hypot(Math.max(pole.x, view.w - pole.x), Math.max(pole.y, view.h - pole.y) + skyDrift(view)) +
    EDGE_PAD + 1;
  const buckets = new Map<string, { bucket: TrailBucket; items: TrailItem[] }>();

  function add(kind: TrailKind, x: number, y: number, r: number, alpha: number, from: ColorKey, to: ColorKey) {
    const faint = kind === "faint";
    const width = faint ? (r < 0.5 ? 0.6 : 0.9) : r < 0.7 ? 0.8 : r < 1 ? 1.3 : 1.9;
    const a = quantize(alpha);
    const key = `${faint ? "f" : "m"}|${from}|${to}|${width}|${a.toFixed(2)}`;
    let entry = buckets.get(key);
    if (!entry) {
      const items: TrailItem[] = [];
      entry = { bucket: { faint, from, to, width, alpha: a, items }, items };
      buckets.set(key, entry);
    }
    const dx = x - pole.x;
    const dy = y - pole.y;
    entry.items.push({ kind, R: Math.hypot(dx, dy), a0: Math.atan2(dy, dx), head: faint ? Math.max(0.6, r) : r });
  }

  /* 1) 화면의 별 — 그대로 궤적의 머리가 된다 */
  for (const s of stars) {
    const to = s.gold ? "gold" : pick(rng, SKY_TEMPS);
    add("sky", s.x, s.y, s.r, s.base, s.gold ? "gold" : "ink", to);
  }

  /* 2) 화면 밖 별 — 같은 밀도로 원반을 채워 모서리에도 원이 들어온다 */
  const area = Math.PI * reach * reach;
  const density = stars.length / (view.w * view.h);
  const edgeCount = Math.round(density * area);
  for (let i = 0; i < edgeCount; i++) {
    const rad = reach * Math.sqrt(rng());
    const ang = rng() * Math.PI * 2;
    const x = pole.x + Math.cos(ang) * rad;
    const y = pole.y + Math.sin(ang) * rad;
    const r = between(0.4, 1.3);
    const alpha = between(0.2, 0.75);
    const color = pick(rng, EXTRA_TEMPS);
    const inside = x > -EDGE_PAD && x < view.w + EDGE_PAD && y > -EDGE_PAD && y < view.h + EDGE_PAD;
    if (!inside) add("edge", x, y, r, alpha, color, color);
  }

  /* 3) 조리개가 열려 드러나는 희미한 별 */
  const faintCount = Math.min(FAINT_CAP, Math.round(FAINT_DENSITY * area));
  for (let i = 0; i < faintCount; i++) {
    const rad = reach * Math.sqrt(rng());
    const ang = rng() * Math.PI * 2;
    const color = pick(rng, EXTRA_TEMPS);
    add("faint", pole.x + Math.cos(ang) * rad, pole.y + Math.sin(ang) * rad, between(0.3, 0.75), between(0.07, 0.25), color, color);
  }

  /* 4) 극 바로 옆의 별 — 실제 사진처럼 가운데에 작은 원을 남긴다 */
  add("faint", pole.x + 7, pole.y - 5, 1, 0.8, "ink", "ink");

  const list = [...buckets.values()].map((e) => e.bucket);
  return { pole, reach, buckets: list, count: list.reduce((n, b) => n + b.items.length, 0) };
}
