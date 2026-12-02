import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  adjacentPosts,
  groupByYear,
  lastModified,
  sortPosts,
  tagSummaries,
  withTag,
} from "../lib/content/collection.ts";
import type { PostMeta } from "../lib/content/types.ts";

function post(slug: string, date: string, tags: string[] = []): PostMeta {
  return { slug, title: slug, date, summary: "", tags, draft: false };
}

const a = post("a", "2025-11-30", ["unity"]);
const b = post("b", "2026-01-15", ["notice", "unity"]);
const c = post("c", "2026-01-15");
const d = post("d", "2026-12-02", ["notice"]);

describe("sortPosts", () => {
  test("orders newest first and breaks ties by slug", () => {
    assert.deepEqual(
      sortPosts([a, c, d, b]).map((p) => p.slug),
      ["d", "b", "c", "a"],
    );
  });

  test("does not reorder the input", () => {
    const input = [a, d];
    sortPosts(input);
    assert.deepEqual(input, [a, d]);
  });
});

describe("adjacentPosts", () => {
  const sorted = sortPosts([a, b, c, d]);

  test("finds the newer and older neighbours", () => {
    const { newer, older } = adjacentPosts(sorted, "b");
    assert.equal(newer?.slug, "d");
    assert.equal(older?.slug, "c");
  });

  test("the newest post has no newer neighbour", () => {
    const { newer, older } = adjacentPosts(sorted, "d");
    assert.equal(newer, undefined);
    assert.equal(older?.slug, "b");
  });

  test("the oldest post has no older neighbour", () => {
    const { newer, older } = adjacentPosts(sorted, "a");
    assert.equal(newer?.slug, "c");
    assert.equal(older, undefined);
  });

  test("an unknown slug has no neighbours", () => {
    assert.deepEqual(adjacentPosts(sorted, "missing"), {});
  });
});

describe("groupByYear", () => {
  test("groups consecutive posts under their year, keeping order", () => {
    const groups = groupByYear(sortPosts([a, b, c, d]));
    assert.deepEqual(
      groups.map((g) => [g.year, g.posts.map((p) => p.slug)]),
      [
        ["2026", ["d", "b", "c"]],
        ["2025", ["a"]],
      ],
    );
  });

  test("returns nothing for no posts", () => {
    assert.deepEqual(groupByYear([]), []);
  });
});

describe("tagSummaries", () => {
  const registry = new Map([
    ["unity", "Unity"],
    ["server", "서버"],
    ["notice", "소식"],
  ]);

  test("lists used tags in registry order with their counts", () => {
    assert.deepEqual(tagSummaries([a, b, c, d], registry), [
      { slug: "unity", label: "Unity", count: 2 },
      { slug: "notice", label: "소식", count: 2 },
    ]);
  });
});

describe("withTag", () => {
  test("keeps only posts carrying the tag, in the given order", () => {
    assert.deepEqual(
      withTag(sortPosts([a, b, c, d]), "notice").map((p) => p.slug),
      ["d", "b"],
    );
  });
});

describe("lastModified", () => {
  test("is the latest of every post date and update date", () => {
    const updatedOld = { ...a, updated: "2026-12-10" };
    assert.equal(lastModified([d, b, updatedOld]), "2026-12-10");
    assert.equal(lastModified([c, a]), "2026-01-15");
  });

  test("is undefined without posts", () => {
    assert.equal(lastModified([]), undefined);
  });
});
