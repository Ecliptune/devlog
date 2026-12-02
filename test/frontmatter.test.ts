import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  ContentError,
  isValidDate,
  isValidSlug,
  isValidTagSlug,
  parsePostMeta,
  parseTagMap,
  splitFrontmatter,
} from "../lib/content/frontmatter.ts";

const TAGS = new Map([
  ["notice", "소식"],
  ["unity", "Unity"],
]);

describe("splitFrontmatter", () => {
  test("separates the YAML block from the body", () => {
    const { data, body, bodyLine } = splitFrontmatter("---\ntitle: 안녕\n---\n\n본문\n");
    assert.equal(data, "title: 안녕");
    assert.equal(body, "\n본문\n");
    assert.equal(bodyLine, 4);
  });

  test("accepts CRLF line endings and a byte order mark", () => {
    const { data, body } = splitFrontmatter("﻿---\r\ntitle: a\r\n---\r\nbody");
    assert.equal(data, "title: a");
    assert.equal(body, "body");
  });

  test("accepts trailing spaces after either fence", () => {
    const { data, body } = splitFrontmatter("--- \ntitle: a\n---\t\nbody");
    assert.equal(data, "title: a");
    assert.equal(body, "body");
  });

  test("keeps a horizontal rule inside the body", () => {
    const { body } = splitFrontmatter("---\ntitle: a\n---\nfirst\n\n---\n\nsecond");
    assert.equal(body, "first\n\n---\n\nsecond");
  });

  test("allows an empty body", () => {
    assert.deepEqual(splitFrontmatter("---\ntitle: a\n---"), { data: "title: a", body: "", bodyLine: 4 });
  });

  test("allows an empty block so the fields get checked one by one", () => {
    assert.equal(splitFrontmatter("---\n---\nbody").data, "");
  });

  test("rejects a file without frontmatter", () => {
    assert.throws(() => splitFrontmatter("# 제목\n본문"), ContentError);
  });

  test("rejects an unterminated block", () => {
    assert.throws(() => splitFrontmatter("---\ntitle: a\n본문"), ContentError);
  });
});

describe("isValidSlug", () => {
  test("accepts lowercase words joined by single hyphens", () => {
    for (const slug of ["hello", "hello-devlog", "build-2026", "2026-recap", "a1-b2-c3"]) {
      assert.ok(isValidSlug(slug), slug);
    }
  });

  test("rejects everything else", () => {
    for (const slug of ["", "Hello", "a--b", "-a", "a-", "a_b", "a b", "한글", "a.b"]) {
      assert.ok(!isValidSlug(slug), slug);
    }
  });
});

describe("isValidTagSlug", () => {
  test("must start with a letter so YAML never reads it as a number", () => {
    assert.ok(isValidTagSlug("unity"));
    assert.ok(isValidTagSlug("idle-rpg"));
    assert.ok(isValidTagSlug("v2"));
    assert.ok(!isValidTagSlug("2026"));
    assert.ok(!isValidTagSlug("3d"));
  });
});

describe("isValidDate", () => {
  test("accepts real calendar dates", () => {
    for (const date of ["2026-12-02", "2024-02-29", "2026-01-31"]) {
      assert.ok(isValidDate(date), date);
    }
  });

  test("rejects malformed or impossible dates", () => {
    for (const date of ["2026-2-1", "2026-02-30", "2025-02-29", "2026-13-01", "2026/12/02", "2026-12-02T00:00"]) {
      assert.ok(!isValidDate(date), date);
    }
  });
});

describe("parsePostMeta", () => {
  const minimal = 'title: 첫 글\ndate: 2026-12-02\nsummary: "요약"';

  test("fills defaults for optional fields", () => {
    assert.deepEqual(parsePostMeta("first", minimal, TAGS), {
      slug: "first",
      title: "첫 글",
      date: "2026-12-02",
      summary: "요약",
      tags: [],
      draft: false,
    });
  });

  test("reads every supported field", () => {
    const meta = parsePostMeta(
      "first",
      `${minimal}\nupdated: 2026-12-05\ntags: [notice, unity]\ndraft: true`,
      TAGS,
    );
    assert.equal(meta.updated, "2026-12-05");
    assert.deepEqual(meta.tags, ["notice", "unity"]);
    assert.equal(meta.draft, true);
  });

  test("trims text and folds line breaks into single spaces", () => {
    const meta = parsePostMeta(
      "first",
      'title: "  공백  "\ndate: 2026-12-02\nsummary: |\n  첫 줄\n  둘째 줄\n',
      TAGS,
    );
    assert.equal(meta.title, "공백");
    assert.equal(meta.summary, "첫 줄 둘째 줄");
  });

  const rejects: Array<[string, string, RegExp]> = [
    ["missing title", "date: 2026-12-02\nsummary: s", /title/],
    ["empty title", 'title: ""\ndate: 2026-12-02\nsummary: s', /title/],
    ["a title that YAML reads as a comment", "title: #1 업데이트\ndate: 2026-12-02\nsummary: s", /따옴표/],
    ["a title that YAML reads as a number", "title: 2026\ndate: 2026-12-02\nsummary: s", /따옴표/],
    ["a title that YAML reads as a list", "title: [초안]\ndate: 2026-12-02\nsummary: s", /title.*문자열.*따옴표/],
    ["a broken character in the title", 'title: "a\\uD800"\ndate: 2026-12-02\nsummary: s', /title.*깨진 문자/],
    ["a control character in the title", 'title: "제목\\b"\ndate: 2026-12-02\nsummary: s', /title.*제어 문자/],
    ["a control character in the summary", "title: t\ndate: 2026-12-02\nsummary: \"요약\\u0001\"", /summary/],
    ["missing summary", "title: t\ndate: 2026-12-02", /summary/],
    ["missing date", "title: t\nsummary: s", /date/],
    ["malformed date", "title: t\ndate: 2026-12-2\nsummary: s", /date/],
    ["impossible date", "title: t\ndate: 2026-02-30\nsummary: s", /date/],
    ["updated before date", `${minimal}\nupdated: 2026-12-01`, /updated/],
    ["unknown tag", `${minimal}\ntags: [notice, godot]`, /godot/],
    ["tags not a list", `${minimal}\ntags: notice`, /tags/],
    ["duplicate tag", `${minimal}\ntags: [notice, notice]`, /notice/],
    ["draft not a boolean", `${minimal}\ndraft: yes`, /draft/],
    ["unknown field", `${minimal}\nsummery: typo`, /summery/],
    ["an empty block", "", /비어/],
    ["not a mapping", "- a\n- b", /mapping/],
    ["broken YAML, pointing at the file line", "title: t\ndate: [unclosed", /YAML.*3번째 줄(?!.*at line)/],
  ];

  for (const [name, yaml, message] of rejects) {
    test(`rejects ${name}`, () => {
      assert.throws(
        () => parsePostMeta("broken-post", yaml, TAGS),
        (error: unknown) => error instanceof ContentError && message.test(error.message),
      );
    });
  }
});

describe("parseTagMap", () => {
  test("keeps the order the tags are written in", () => {
    const tags = parseTagMap("unity: Unity\nnotice: 소식\nserver: 서버");
    assert.deepEqual([...tags.keys()], ["unity", "notice", "server"]);
    assert.equal(tags.get("notice"), "소식");
  });

  test("treats an empty file as no tags", () => {
    assert.equal(parseTagMap("").size, 0);
    assert.equal(parseTagMap("# 주석만\n").size, 0);
  });

  test("rejects a slug that cannot be a URL segment", () => {
    assert.throws(() => parseTagMap("서버: 서버"), /서버/);
  });

  test("rejects a slug that starts with a digit", () => {
    assert.throws(() => parseTagMap("unity: Unity\n2026: 2026년"), /2026/);
  });

  test("rejects a label that is not text", () => {
    assert.throws(() => parseTagMap("unity: 3"), /unity/);
    assert.throws(() => parseTagMap('unity: ""'), /unity/);
    assert.throws(() => parseTagMap('unity: "Uni\\u0007ty"'), /unity/);
  });

  test("rejects a list instead of a mapping", () => {
    assert.throws(() => parseTagMap("- unity"), ContentError);
  });
});
