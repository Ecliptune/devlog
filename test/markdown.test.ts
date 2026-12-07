import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { inspectMarkdown, renderMarkdown } from "../lib/content/markdown.ts";

function count(text: string, pattern: RegExp): number {
  return text.match(new RegExp(pattern.source, `${pattern.flags.replace("g", "")}g`))?.length ?? 0;
}

/** 코드 블록 토큰에 쓰인 서로 다른 색의 수. 일반 텍스트로 나오면 0이다. */
function tokenColors(html: string): number {
  return new Set([...html.matchAll(/<span style="--shiki-dark:(#[0-9A-Fa-f]+)/g)].map((m) => m[1])).size;
}

describe("renderMarkdown — headings", () => {
  test("gives headings a Korean-friendly id and a link placed beside the heading", async () => {
    const html = await renderMarkdown("## 서버 틱 설계\n\n본문");
    assert.match(html, /<div class="heading-group heading-h2"><h2 id="서버-틱-설계">서버 틱 설계<\/h2><a /);
    const anchor = html.match(/<a [^>]*>/)?.[0] ?? "";
    assert.match(anchor, /class="heading-anchor"/);
    assert.match(anchor, /href="#서버-틱-설계"/);
    assert.match(anchor, /aria-label="섹션 링크: 서버 틱 설계"/);
  });

  test("never reuses an id the page layout or footnotes already own", async () => {
    const html = await renderMarkdown("## Main Content\n\n## Footnote Label\n\n본문[^1]\n\n[^1]: 각주");
    assert.match(html, /<h2 id="main-content-1">/);
    assert.equal(count(html, /id="footnote-label"/), 1);
  });

  test("falls back to a section id when the text has no usable characters", async () => {
    const html = await renderMarkdown("## 🎮\n\n## ???");
    const ids = [...html.matchAll(/<h2 id="([^"]*)"/g)].map((m) => m[1]);
    assert.deepEqual(ids, ["section", "section-1"]);
  });

  test("keeps the words of a heading that starts or ends with an emoji or symbol", async () => {
    const html = await renderMarkdown("## 🎮 게임 루프\n\n## → 다음 단계 🚀\n\n## Section");
    const ids = [...html.matchAll(/<h2 id="([^"]*)"/g)].map((m) => m[1]);
    assert.deepEqual(ids, ["게임-루프", "다음-단계", "section"]);
  });

  test("avoids ids that raw HTML in the post already uses", async () => {
    const html = await renderMarkdown('<h2 id="intro">Raw</h2>\n\n## Intro\n\n<div id="faq"></div>\n\n## FAQ');
    const ids = [...html.matchAll(/<h2 id="([^"]*)"/g)].map((m) => m[1]);
    assert.deepEqual(ids, ["intro", "intro-1", "faq-1"]);
  });

  test("leaves footnote numbers out of the id and the link label", async () => {
    const html = await renderMarkdown("## 측정 결과[^a]\n\n[^a]: 출처");
    assert.match(html, /<h2 id="측정-결과">/);
    assert.match(html, /aria-label="섹션 링크: 측정 결과"/);
  });

  test("does not add a link to the hidden footnote heading", async () => {
    const html = await renderMarkdown("본문[^1]\n\n[^1]: 각주");
    assert.doesNotMatch(html, /href="#footnote-label"/);
  });

  // app/globals.css의 .sr-only가 이 제목을 화면에서 숨긴다
  test("marks the footnote heading for screen readers only", async () => {
    const html = await renderMarkdown("본문[^1]\n\n[^1]: 각주");
    assert.match(html, /<h2 class="sr-only" id="footnote-label">/);
  });
});

describe("renderMarkdown — code", () => {
  test("highlights fenced code with colors from CSS variables only", async () => {
    const html = await renderMarkdown("```ts\nconst tick = 60;\n```");
    assert.match(html, /<pre class="shiki[^"]*"/);
    assert.ok(tokenColors(html) > 2);
    assert.doesNotMatch(html, /\sstyle="[^"]*\bcolor:#/i);
  });

  test("matches the language name regardless of case", async () => {
    const html = await renderMarkdown("```JS\nconst tick = 60;\n```");
    assert.ok(tokenColors(html) > 2);
  });

  test("renders code in an unknown or missing language as plain text", async () => {
    for (const source of ["```not-a-language\nconst x = 1;\n```", "```\nconst x = 1;\n```"]) {
      const html = await renderMarkdown(source);
      assert.match(html, /<pre class="shiki/);
      assert.equal(tokenColors(html), 0, source);
    }
  });
});

describe("renderMarkdown — other blocks", () => {
  test("supports GitHub-style tables in a labelled, focusable scroll box", async () => {
    const html = await renderMarkdown("| a | b |\n| - | - |\n| 1 | 2 |");
    assert.match(html, /<div class="table-wrap" tabindex="0" role="region" aria-label="표"><table>/);
  });

  test("turns a titled image on its own line into a captioned figure", async () => {
    const html = await renderMarkdown('![전투 화면](/media/a/shot.png "첫 전투 테스트")');
    assert.match(html, /<figure>/);
    assert.match(html, /<img[^>]*alt="전투 화면"/);
    assert.match(html, /<figcaption>첫 전투 테스트<\/figcaption>/);
    assert.doesNotMatch(html, /title="첫 전투 테스트"/);
  });

  test("keeps an image with surrounding text or inside a link out of figures", async () => {
    const inline = await renderMarkdown('아이콘 ![a](/a.png "제목") 다음 글자');
    const linked = await renderMarkdown('[![a](/a.png "제목")](https://example.com)');
    assert.doesNotMatch(inline, /<figure>/);
    assert.doesNotMatch(linked, /<figure>/);
  });

  test("leaves an untitled image inline and lazy-loads every image", async () => {
    const html = await renderMarkdown("![지도](/media/a/map.png)");
    assert.doesNotMatch(html, /<figure>/);
    assert.match(html, /<img[^>]*loading="lazy"/);
    assert.match(html, /<img[^>]*decoding="async"/);
  });

  test("passes raw HTML such as video through", async () => {
    const html = await renderMarkdown('<video src="/media/a/clip.mp4" controls></video>');
    assert.match(html, /<video src="\/media\/a\/clip.mp4" controls><\/video>/);
  });

  test("keeps footnotes and strikethrough from GFM", async () => {
    const html = await renderMarkdown("~~취소~~ 본문[^1]\n\n[^1]: 각주");
    assert.match(html, /<del>취소<\/del>/);
    assert.match(html, /data-footnotes/);
  });

  test("gives each footnote back-link its own name", async () => {
    const html = await renderMarkdown("첫째[^1] 둘째[^1]\n\n[^1]: 같은 각주");
    const labels = [...html.matchAll(/data-footnote-backref="" aria-label="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(labels.length, 2);
    assert.equal(new Set(labels).size, 2);
  });
});

describe("inspectMarkdown", () => {
  test("extracts readable text without markdown syntax", () => {
    const { text } = inspectMarkdown(
      "## 제목\n\n**굵게** 그리고 [링크](https://example.com)\n\n```ts\nconst a = 1;\n```",
    );
    assert.match(text, /제목/);
    assert.match(text, /굵게 그리고 링크/);
    assert.match(text, /const a = 1;/);
    assert.doesNotMatch(text, /\*\*|\]\(|##|```/);
  });

  test("counts the words inside raw HTML blocks but not the tags", () => {
    const { text } = inspectMarkdown('<div class="note">\n상자 안의 글\n</div>');
    assert.match(text, /상자 안의 글/);
    assert.doesNotMatch(text, /class|div/);
  });

  test("reports a top-level heading with its line, since the post title is the page's h1", () => {
    assert.deepEqual(inspectMarkdown("본문\n\n# 큰 제목\n").problems.length, 1);
    assert.match(inspectMarkdown("본문\n\n# 큰 제목\n", 10).problems[0] ?? "", /12번째 줄.*##/);
    assert.deepEqual(inspectMarkdown("## 괜찮은 제목").problems, []);
  });

  test("reports script tags, which do not run after in-site navigation", () => {
    const { problems } = inspectMarkdown('<script src="https://example.com/embed.js"></script>');
    assert.equal(problems.length, 1);
    assert.match(problems[0] ?? "", /iframe/);
  });

  test("points at the line of the script tag inside a multi-line HTML block", () => {
    const { problems } = inspectMarkdown('<div>\n<p>설명</p>\n<script src="x.js"></script>\n</div>', 5);
    assert.match(problems[0] ?? "", /^7번째 줄/);
  });

  test("reports a raw HTML h1 the same way as '#'", () => {
    assert.match(inspectMarkdown("본문\n\n<h1>큰 제목</h1>\n").problems[0] ?? "", /^3번째 줄.*##/);
  });

  test("ignores HTML comments, and leaves comments, scripts and styles out of the text", () => {
    const { text, problems } = inspectMarkdown("<!-- <script> 예전 임베드 -->\n\n<style>.a{color:red}</style>\n\n본문");
    assert.deepEqual(problems, []);
    assert.doesNotMatch(text, /예전 임베드|color/);
    assert.match(text, /본문/);
  });
});
