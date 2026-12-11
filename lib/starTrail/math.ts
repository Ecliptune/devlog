/** 별 궤적 연출에서 쓰는 보간·난수 도우미 */

export type Range = readonly [number, number];

export const TAU = Math.PI * 2;

export function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** p가 range 구간을 얼마나 지났는지 0..1로 */
export function segment(p: number, [start, end]: Range): number {
  return clamp((p - start) / (end - start));
}

export function smoothstep(t: number): number {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
}

export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp(t), 3);
}

/** 시드가 같으면 같은 수열을 내는 난수 — 같은 극이면 같은 하늘을 만든다 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
