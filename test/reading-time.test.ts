import { test } from "node:test";
import assert from "node:assert/strict";
import { readingMinutes } from "../lib/content/reading-time.ts";

test("an empty or tiny text still takes one minute", () => {
  assert.equal(readingMinutes(""), 1);
  assert.equal(readingMinutes("짧은 글"), 1);
});

test("Korean text is counted by characters, ignoring spaces", () => {
  assert.equal(readingMinutes("가".repeat(500)), 1);
  assert.equal(readingMinutes("가 ".repeat(501)), 2);
  assert.equal(readingMinutes("가".repeat(2400)), 5);
});

test("Latin text is counted by words", () => {
  assert.equal(readingMinutes("word ".repeat(230)), 1);
  assert.equal(readingMinutes("word ".repeat(231)), 2);
});

test("mixed text adds both parts", () => {
  // 250자 ≈ 0.5분 + 115단어 ≈ 0.5분 → 1분
  assert.equal(readingMinutes(`${"가".repeat(250)} ${"word ".repeat(115)}`), 1);
  // 500자 ≈ 1분 + 230단어 ≈ 1분 → 2분
  assert.equal(readingMinutes(`${"가".repeat(500)} ${"word ".repeat(230)}`), 2);
});

test("numbers and identifiers count as words", () => {
  assert.equal(readingMinutes("update_tick() 60 fps ".repeat(77)), 2);
});
