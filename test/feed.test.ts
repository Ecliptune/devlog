import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { buildRssFeed, rfc822 } from "../lib/content/feed.ts";
import { formatDate, formatMonthDay } from "../lib/content/format.ts";
import type { PostMeta } from "../lib/content/types.ts";

const site = {
  url: "https://devlog.example.com",
  title: "개발 일지",
  description: "설명 & 소개",
};

const tags = new Map([["notice", "소식 & 공지"]]);

const posts: PostMeta[] = [
  {
    slug: "second",
    title: "<새> 글 & \"따옴표\"",
    date: "2026-12-02",
    summary: "요약 <b>",
    tags: ["notice"],
    draft: false,
  },
  { slug: "first", title: "첫 글", date: "2026-01-10", summary: "처음", tags: [], draft: false },
];

describe("rfc822", () => {
  test("publishes a date at midnight Korean time", () => {
    assert.equal(rfc822("2026-12-02"), "Tue, 01 Dec 2026 15:00:00 GMT");
  });
});

describe("buildRssFeed", () => {
  const xml = buildRssFeed(posts, tags, site);

  test("is an RSS 2.0 document pointing at itself", () => {
    assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<rss version="2\.0"/);
    assert.match(xml, /<atom:link href="https:\/\/devlog\.example\.com\/feed\.xml" rel="self" type="application\/rss\+xml"\/>/);
    assert.match(xml, /<language>ko<\/language>/);
  });

  test("escapes text so titles cannot break the XML", () => {
    assert.match(xml, /<title>&lt;새&gt; 글 &amp; &quot;따옴표&quot;<\/title>/);
    assert.match(xml, /<description>요약 &lt;b&gt;<\/description>/);
    assert.match(xml, /<category>소식 &amp; 공지<\/category>/);
    assert.match(xml, /<description>설명 &amp; 소개<\/description>/);
  });

  test("lists items in the given order with permanent links", () => {
    const links = [...xml.matchAll(/<guid isPermaLink="true">([^<]+)<\/guid>/g)].map((m) => m[1]);
    assert.deepEqual(links, [
      "https://devlog.example.com/posts/second/",
      "https://devlog.example.com/posts/first/",
    ]);
  });

  test("uses the latest post or update date as the build date so the output is reproducible", () => {
    assert.match(xml, /<lastBuildDate>Tue, 01 Dec 2026 15:00:00 GMT<\/lastBuildDate>/);
    const [second, first] = posts as [PostMeta, PostMeta];
    const updated = buildRssFeed([second, { ...first, updated: "2026-12-20" }], tags, site);
    assert.match(updated, /<lastBuildDate>Sat, 19 Dec 2026 15:00:00 GMT<\/lastBuildDate>/);
  });

  test("adds no category to a post without tags", () => {
    const last = xml.slice(xml.lastIndexOf("<item>"));
    assert.doesNotMatch(last, /<category>/);
  });

  test("still produces a valid channel with no posts", () => {
    const empty = buildRssFeed([], tags, site);
    assert.match(empty, /<channel>[\s\S]*<\/channel>/);
    assert.doesNotMatch(empty, /<item>|<lastBuildDate>/);
  });
});

describe("format", () => {
  test("shows dates with dots", () => {
    assert.equal(formatDate("2026-12-02"), "2026.12.02");
    assert.equal(formatMonthDay("2026-01-05"), "01.05");
  });
});
