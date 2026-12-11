import { test } from "node:test";
import assert from "node:assert/strict";
import { FAINT_CAP, buildTrailField, polePoint, skyDrift, type SkyStar, type Viewport } from "../lib/starTrail/field.ts";
import { mulberry32 } from "../lib/starTrail/math.ts";
import {
  NO_STREAK,
  TRIGGER_CLICKS,
  TRIGGER_WINDOW_MS,
  classifyTap,
  countClick,
  nextStreak,
  streakReady,
  type Streak,
} from "../lib/starTrail/streak.ts";
import {
  DURATION,
  PHASES,
  QUICK_RELEASE,
  REDUCED_DURATION,
  canExit,
  exitTime,
  exposureMinutes,
  formatElapsed,
  trailEnd,
  trailState,
} from "../lib/starTrail/timeline.ts";

const DESKTOP: Viewport = { w: 1440, h: 900 };
const PHONE: Viewport = { w: 390, h: 844 };

function taps(times: readonly number[]): Streak {
  return times.reduce(countClick, NO_STREAK);
}

function skyStars(view: Viewport, n: number, seed = 7): SkyStar[] {
  const rng = mulberry32(seed);
  return Array.from({ length: n }, () => ({
    x: rng() * view.w,
    y: rng() * view.h,
    r: 0.4 + rng() * 0.9,
    base: 0.2 + rng() * 0.55,
    gold: rng() < 0.12,
  }));
}

/* ── tap streak ─────────────────────────────────────────────────── */

test("the tenth tap within 30 seconds opens the star trail", () => {
  assert.equal(TRIGGER_CLICKS, 10);
  assert.equal(TRIGGER_WINDOW_MS, 30_000);
  const times = Array.from({ length: TRIGGER_CLICKS }, (_, i) => i * 250);
  assert.equal(streakReady(taps(times.slice(0, -1))), false);
  assert.equal(streakReady(taps(times)), true);
});

test("ten taps spread over exactly 30 seconds open it, a millisecond more does not", () => {
  const spread = (span: number) => Array.from({ length: TRIGGER_CLICKS }, (_, i) => (i * span) / (TRIGGER_CLICKS - 1));
  assert.equal(streakReady(taps(spread(TRIGGER_WINDOW_MS))), true);
  assert.equal(streakReady(taps(spread(TRIGGER_WINDOW_MS + 1))), false);
});

test("a pause inside the window keeps counting, taps pushed out of it drop", () => {
  const first = [0, 300, 600, 900, 1200];
  const after = [20_000, 20_300, 20_600, 20_900, 21_200];
  assert.equal(streakReady(taps([...first, ...after])), true);
  const late = after.map((t) => t + 10_000);
  assert.equal(streakReady(taps([...first, ...late])), false);
});

test("sparse taps never open it and the remembered taps stay bounded", () => {
  let streak: Streak = NO_STREAK;
  for (let i = 0; i < 200; i++) {
    streak = countClick(streak, i * 3_500);
    assert.equal(streakReady(streak), false, `i=${i}`);
    assert.ok(streak.length <= TRIGGER_CLICKS);
  }
});

test("only empty-space taps count and a link or button tap starts over", () => {
  let streak: Streak = NO_STREAK;
  for (let i = 0; i < TRIGGER_CLICKS - 1; i++) streak = nextStreak(streak, "sky", i * 100);
  assert.equal(streak.length, TRIGGER_CLICKS - 1);
  assert.equal(nextStreak(streak, "other", 3000), streak, "a tap on text or a picture leaves the count as is");
  // 링크가 시작한 부드러운 스크롤 중에 마지막 탭이 들어와 곧바로 나가지 않게 한다
  assert.deepEqual(nextStreak(streak, "interactive", 3000), NO_STREAK);
  assert.equal(streakReady(nextStreak(streak, "sky", 3000)), true);
});

test("a tap is sorted into empty space, a link or button, or something else", () => {
  const sky = {
    interactive: false,
    occupied: false,
    selectionCollapsed: true,
    repeat: false,
    onScrollbar: false,
    overText: false,
  };
  assert.equal(classifyTap(sky), "sky");
  assert.equal(classifyTap({ ...sky, interactive: true, occupied: true, overText: true }), "interactive");
  assert.equal(classifyTap({ ...sky, occupied: true }), "other", "pictures, code and tables are not empty space");
  assert.equal(classifyTap({ ...sky, overText: true }), "other");
  assert.equal(classifyTap({ ...sky, onScrollbar: true }), "other");
  assert.equal(classifyTap({ ...sky, selectionCollapsed: false }), "other", "a drag or long-press selection is not a tap on the sky");
  assert.equal(classifyTap({ ...sky, selectionCollapsed: false, repeat: true }), "sky", "a word picked by rapid taps is a by-product");
  assert.equal(classifyTap({ ...sky, selectionCollapsed: false, repeat: true, overText: true }), "other");
});

/* ── timeline ───────────────────────────────────────────────────── */

test("the first moment looks like the normal page", () => {
  const s = trailState(0, null, false);
  assert.equal(s.page, 1);
  assert.equal(s.header, 1);
  assert.equal(s.twinkle, 1);
  assert.equal(s.sweep, 0);
  assert.equal(s.drift, 0);
  assert.equal(s.shots, 1);
});

test("looking up fades the header and the page together", () => {
  for (let t = 0; t <= PHASES.lookUp[1]; t += 0.05) {
    const x = trailState(t, null, false);
    assert.equal(x.header, x.page, "the page must not show through the header band");
  }
  const up = trailState(PHASES.lookUp[1], null, false);
  assert.equal(up.page, 0);
  assert.equal(up.header, 0);
  assert.equal(up.twinkle, 0, "the trail layer takes over once the shutter opens");
  assert.equal(trailState(0.45, null, false).shots, 0, "shooting stars fade while looking up");
});

test("the sky turns fully during the exposure and the caption shows", () => {
  let prev = -1;
  for (let t = PHASES.exposure[0]; t <= PHASES.exposure[1]; t += 0.1) {
    const s = trailState(t, null, false);
    assert.ok(s.sweep >= prev, `sweep never goes back (t=${t})`);
    prev = s.sweep;
  }
  const mid = trailState((PHASES.exposure[0] + PHASES.exposure[1]) / 2, null, false);
  assert.equal(mid.caption, 1);
  assert.equal(mid.page, 0);
  assert.ok(Math.abs(trailState(PHASES.exposure[1], null, false).sweep - 1) < 1e-9);
  assert.equal(PHASES.release[0], PHASES.exposure[1], "the outside-in dissolve starts right when the sweep completes");
});

test("the sky keeps turning at a constant speed until the trails are gone", () => {
  const dt = 0.1;
  const speed = (t: number) => (trailState(t + dt, null, false).sweep - trailState(t, null, false).sweep) / dt;
  const cruise = speed((PHASES.exposure[0] + PHASES.exposure[1]) / 2);
  assert.ok(cruise > 0);
  for (let t = PHASES.exposure[0] + 1; t <= DURATION - dt; t += 0.05) {
    assert.ok(Math.abs(speed(t) - cruise) < 1e-9, `t=${t.toFixed(2)}`);
  }
  const fading = trailState(PHASES.release[0] + 0.5, null, false);
  assert.ok(fading.dissolve > 0 && fading.dissolve < 1);
  assert.ok(fading.sweep > 1);
});

test("the page returns only after the trails have nearly dissolved", () => {
  for (let t = PHASES.release[0]; t <= DURATION; t += 0.05) {
    const s = trailState(t, null, false);
    if (s.dissolve < 0.9) assert.ok(s.page <= 0.1, `t=${t.toFixed(2)} page=${s.page}`);
  }
});

test("every value is back to normal at the end", () => {
  const s = trailState(DURATION, null, false);
  assert.equal(s.page, 1);
  assert.equal(s.header, 1);
  assert.equal(s.drift, 0);
  assert.equal(s.live, 1);
  assert.equal(s.caption, 0);
  assert.equal(s.vignette, 0);
  assert.equal(s.glow, 0);
  assert.equal(s.dissolve, 1);
});

test("reduced motion shows the finished photo without turning or moving", () => {
  for (let t = 0; t <= REDUCED_DURATION; t += 0.1) {
    const s = trailState(t, null, true);
    assert.equal(s.sweep, 1);
    assert.equal(s.drift, 0);
    assert.equal(s.twinkle, 0);
    assert.equal(s.shots, 0);
  }
  const hold = trailState(2, null, true);
  assert.equal(hold.field, 1);
  assert.equal(hold.page, 0);
  const end = trailState(REDUCED_DURATION, null, true);
  assert.equal(end.field, 0);
  assert.equal(end.live, 1);
  assert.equal(end.page, 1);
});

test("an early exit fades the trails while the sky keeps turning", () => {
  const exitAt = 4;
  const at = trailState(exitAt, exitAt, false).sweep;
  const later = trailState(exitAt + 0.3, exitAt, false).sweep;
  assert.equal(later, trailState(exitAt + 0.3, null, false).sweep);
  assert.ok(later > at);
  assert.equal(trailEnd(exitAt, false), exitAt + QUICK_RELEASE);
  const rest = trailState(exitAt + QUICK_RELEASE, exitAt, false);
  assert.equal(rest.page, 1);
  assert.equal(rest.header, 1);
  assert.equal(rest.field, 0);
  assert.equal(rest.live, 1);
  assert.equal(rest.caption, 0);
  assert.equal(rest.drift, 0);
});

test("leaving while looking up restores the normal twinkle", () => {
  const exitAt = 0.5;
  assert.equal(trailState(exitAt + QUICK_RELEASE, exitAt, false).twinkle, 1);
  assert.equal(trailState(5 + QUICK_RELEASE, 5, false).twinkle, 0, "leaving during the trail clears the trail layer");
});

test("an exit keeps the first exit time and is refused once the release starts", () => {
  assert.equal(exitTime(null, 3, false), 3);
  assert.equal(exitTime(3, 4, false), 3);
  assert.equal(exitTime(null, PHASES.release[0] + 0.1, false), null);
  assert.equal(canExit(PHASES.release[0] - 0.01, false), true);
  assert.equal(canExit(PHASES.release[0], false), false);
  assert.equal(trailEnd(null, false), DURATION);
  assert.equal(trailEnd(null, true), REDUCED_DURATION);
  assert.equal(trailEnd(DURATION - 0.1, false), DURATION, "never ends later than the full run");
});

test("the caption clock follows the sweep at 15 degrees an hour", () => {
  assert.equal(exposureMinutes(0), 0);
  assert.equal(exposureMinutes(1), 360);
  assert.equal(exposureMinutes(0.5), 180);
  assert.equal(exposureMinutes(1.25), 450, "it keeps counting after the full sweep");
  assert.equal(formatElapsed("{h}시간 {m}분", 360), "6시간 00분");
  assert.equal(formatElapsed("{h}시간 {m}분", 95), "1시간 35분");
});

/* ── pole and stars ─────────────────────────────────────────────── */

test("the pole follows the tap but is pulled into the upper middle", () => {
  assert.deepEqual(polePoint({ x: 900, y: 250 }, DESKTOP), { x: 900, y: 250 });
  assert.deepEqual(polePoint({ x: 0, y: 0 }, DESKTOP), { x: 1440 * 0.22, y: 900 * 0.12 });
  assert.deepEqual(polePoint({ x: 1440, y: 900 }, DESKTOP), { x: 1440 * 0.78, y: 900 * 0.36 });
  assert.equal(polePoint({ x: 0, y: 0 }, PHONE).x, 390 * 0.3, "narrow screens pull it further in");
  assert.equal(polePoint({ x: 0, y: 0 }, { w: 1440, h: 400 }).y, 72, "it stays below the header");
});

test("the same pole builds the same sky", () => {
  const stars = skyStars(DESKTOP, 81);
  const pole = polePoint({ x: 1000, y: 230 }, DESKTOP);
  assert.deepEqual(buildTrailField(stars, pole, DESKTOP), buildTrailField(stars, pole, DESKTOP));
});

test("every star on screen heads a trail and the added stars are off-screen or faint", () => {
  const stars = skyStars(DESKTOP, 81);
  const pole = polePoint({ x: 1000, y: 230 }, DESKTOP);
  const field = buildTrailField(stars, pole, DESKTOP);
  const items = field.buckets.flatMap((b) => b.items);
  const visible = items.filter((it) => it.kind === "sky");
  assert.equal(visible.length, stars.length);
  for (const star of stars) {
    const hit = visible.some(
      (it) =>
        Math.abs(pole.x + Math.cos(it.a0) * it.R - star.x) < 1e-6 &&
        Math.abs(pole.y + Math.sin(it.a0) * it.R - star.y) < 1e-6 &&
        it.head === star.r,
    );
    assert.ok(hit, `star (${star.x.toFixed(1)}, ${star.y.toFixed(1)}) has no trail`);
  }
  for (const it of items.filter((x) => x.kind === "edge")) {
    const x = pole.x + Math.cos(it.a0) * it.R;
    const y = pole.y + Math.sin(it.a0) * it.R;
    assert.ok(x < 0 || x > DESKTOP.w || y < 0 || y > DESKTOP.h, "edge stars come in from off-screen");
  }
  const faint = items.filter((it) => it.kind === "faint");
  assert.ok(faint.length > 0 && faint.length <= FAINT_CAP);
  for (const it of items) assert.ok(it.R <= field.reach + 1e-9);
  assert.equal(field.count, items.length);
});

test("the trail radius reaches the farthest corner, including the drift", () => {
  const pole = polePoint({ x: 1000, y: 230 }, DESKTOP);
  const field = buildTrailField(skyStars(DESKTOP, 81), pole, DESKTOP);
  const corner = Math.hypot(
    Math.max(pole.x, DESKTOP.w - pole.x),
    Math.max(pole.y, DESKTOP.h - pole.y) + skyDrift(DESKTOP),
  );
  assert.ok(field.reach >= corner);
});

test("gold stars keep a gold trail", () => {
  const stars = skyStars(DESKTOP, 120).map((s, i) => ({ ...s, gold: i % 5 === 0 }));
  const field = buildTrailField(stars, polePoint({ x: 700, y: 200 }, DESKTOP), DESKTOP);
  for (const b of field.buckets) {
    if (b.from === "gold" || b.to === "gold") assert.equal(b.from, b.to);
  }
});
