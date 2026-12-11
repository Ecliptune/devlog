import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_SHOTS,
  addShot,
  containsPoint,
  idleTick,
  isRepeatTap,
  isTap,
  linePad,
  makeShot,
  makeStar,
  starTarget,
  syncStars,
  twinkleAlpha,
} from "../lib/galaxy.ts";

/** 테스트마다 같은 수열을 내는 난수 (mulberry32) */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("the star count follows the viewport area within fixed bounds", () => {
  assert.equal(starTarget(320, 480), 60);
  assert.equal(starTarget(1440, 900), 81);
  assert.equal(starTarget(3840, 2160), 170);
});

test("stars keep normalized positions and stay visible", () => {
  const rng = seeded(1);
  for (let i = 0; i < 200; i += 1) {
    const star = makeStar(rng);
    assert.ok(star.nx >= 0 && star.nx < 1);
    assert.ok(star.ny >= 0 && star.ny < 1);
    assert.ok(star.r >= 0.4 && star.r <= 1.3);
  }
});

test("a twinkling star never fades out completely", () => {
  const rng = seeded(5);
  let dipped = false;
  for (let i = 0; i < 200; i += 1) {
    const star = makeStar(rng);
    // 밝기 진폭이 기본 밝기보다 큰 별도 있다 — 그래도 바닥(0.05) 밑으로 내려가지 않아야 한다
    if (star.base - star.amp < 0.05) dipped = true;
    for (let t = 0; t < 20000; t += 137) {
      const alpha = twinkleAlpha(star, t);
      assert.ok(alpha >= 0.05 && alpha <= 1, `alpha ${alpha} at ${t}`);
    }
  }
  assert.ok(dipped, "the sample includes stars that would dip below the floor");
});

test("the twinkle amount scales the swing around the base brightness", () => {
  const star = { nx: 0.5, ny: 0.5, r: 1, base: 0.5, amp: 0.3, phase: Math.PI / 2, speed: 1, gold: false };
  // phase π/2, time 0 → sin = 1, so the full swing is +amp
  assert.ok(Math.abs(twinkleAlpha(star, 0) - 0.8) < 1e-9);
  assert.ok(Math.abs(twinkleAlpha(star, 0, 0.5) - 0.65) < 1e-9);
  assert.equal(twinkleAlpha(star, 0, 0), 0.5, "no twinkle leaves the base brightness");
});

test("the first sync fills the sky and a small resize keeps every star", () => {
  const rng = seeded(2);
  const first = syncStars([], 1440, 900, rng);
  assert.equal(first.length, 81);

  // 면적이 20% 미만으로 변하면 그대로 둔다 — 주소창이 접히는 정도의 리사이즈
  const nudged = syncStars(first, 1440, 960, rng);
  assert.equal(nudged, first);
});

test("a large resize adds or drops stars without moving the existing ones", () => {
  const rng = seeded(3);
  const small = syncStars([], 1024, 768, rng);
  const grown = syncStars(small, 1920, 1080, rng);
  assert.equal(grown.length, starTarget(1920, 1080));
  assert.deepEqual(grown.slice(0, small.length), small);

  const shrunk = syncStars(grown, 1024, 768, rng);
  assert.equal(shrunk.length, starTarget(1024, 768));
  assert.deepEqual(shrunk, grown.slice(0, shrunk.length));
  // 원본 배열은 건드리지 않는다
  assert.equal(grown.length, starTarget(1920, 1080));
});

test("a shooting star falls downward and passes the clicked point while visible", () => {
  for (let seed = 1; seed <= 300; seed += 1) {
    const shot = makeShot(500, 400, seeded(seed));
    assert.ok(shot.vy > 0, "falls downward");
    assert.ok(Math.abs(shot.vx) > 0, "moves sideways too");
    assert.equal(shot.life, shot.ttl);

    // 머리가 클릭 지점의 높이를 지나는 시각 — 수명 안이어야 하고 그때 가로로도 근처여야 한다
    const tPass = (400 - shot.y) / shot.vy;
    assert.ok(tPass > 0 && tPass < shot.ttl, `passes within its life (seed ${seed})`);
    const xAtPass = shot.x + shot.vx * tPass;
    assert.ok(Math.abs(xAtPass - 500) <= 60, `passes near the click (seed ${seed})`);
  }
});

test("shooting stars are capped by dropping the oldest", () => {
  const rng = seeded(4);
  let shots = [] as ReturnType<typeof makeShot>[];
  const made = Array.from({ length: MAX_SHOTS + 2 }, () => makeShot(0, 0, rng));
  for (const shot of made) shots = addShot(shots, shot);
  assert.equal(shots.length, MAX_SHOTS);
  assert.deepEqual(shots, made.slice(2));
});

test("idle ticks advance on a fixed boundary", () => {
  assert.equal(idleTick(0), 0);
  assert.equal(idleTick(44.9), 0);
  assert.equal(idleTick(45), 1);
  assert.equal(idleTick(1000), 22);
});

test("a press counts as a tap only when it stays in place and ends quickly", () => {
  const down = { x: 100, y: 100, time: 1000 };
  assert.equal(isTap(down, { x: 100, y: 100, time: 1080 }), true);
  assert.equal(isTap(down, { x: 106, y: 108, time: 1300 }), true);
  // 끌기(글 고르기, 스크롤바 잡기)
  assert.equal(isTap(down, { x: 100, y: 140, time: 1300 }), false);
  // 길게 누르기
  assert.equal(isTap(down, { x: 100, y: 100, time: 1900 }), false);
});

test("a quick press on the same spot after a tap counts as a repeat", () => {
  const last = { x: 100, y: 100, time: 1000 };
  assert.equal(isRepeatTap(null, last), false, "the first tap is not a repeat");
  assert.equal(isRepeatTap(last, { x: 104, y: 98, time: 1300 }), true);
  assert.equal(isRepeatTap(last, { x: 100, y: 100, time: 1501 }), false, "too late");
  assert.equal(isRepeatTap(last, { x: 140, y: 100, time: 1100 }), false, "another spot");
});

test("the gap between lines is split evenly above and below a line box", () => {
  assert.equal(linePad(31, 20), 5.5);
  // 글자 상자가 줄 높이보다 크면 넓히지 않는다
  assert.equal(linePad(18, 20), 0);
  // line-height: normal 은 숫자로 읽히지 않는다
  assert.equal(linePad(Number.NaN, 20), 0);
});

test("a point is inside text when it falls in a line box, with vertical padding", () => {
  const lines = [
    { left: 100, right: 400, top: 200, bottom: 220 },
    { left: 100, right: 250, top: 232, bottom: 252 },
  ];
  assert.equal(containsPoint(lines, 150, 210, 0), true);
  // 둘째 줄은 짧다 — 줄 끝 오른쪽은 빈 공간
  assert.equal(containsPoint(lines, 300, 240, 0), false);
  // 줄 사이 틈은 패딩을 주면 글자 영역으로 본다
  assert.equal(containsPoint(lines, 150, 226, 0), false);
  assert.equal(containsPoint(lines, 150, 226, 6), true);
  assert.equal(containsPoint(lines, 90, 210, 6), false);
  assert.equal(containsPoint([], 150, 210, 6), false);
});
