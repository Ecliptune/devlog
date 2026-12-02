import { lastModified } from "./collection.ts";
import type { PostMeta, TagMap } from "./types.ts";

export interface FeedSite {
  /** 끝 슬래시 없는 절대 URL */
  url: string;
  title: string;
  description: string;
}

const XML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => XML_ESCAPES[char] ?? char);
}

/** 글의 날짜는 한국 시간 자정에 발행된 것으로 본다. */
export function rfc822(date: string): string {
  return new Date(`${date}T00:00:00+09:00`).toUTCString();
}

/** posts는 최신순이어야 한다. 빌드 시각 대신 가장 늦은 글·수정 날짜를 써서 같은 입력이면 같은 파일이 나온다. */
export function buildRssFeed(posts: readonly PostMeta[], tags: TagMap, site: FeedSite): string {
  const items = posts.map((post) => {
    const link = `${site.url}/posts/${post.slug}/`;
    const categories = post.tags
      .map((tag) => `      <category>${escapeXml(tags.get(tag) ?? tag)}</category>`)
      .join("\n");
    return [
      "    <item>",
      `      <title>${escapeXml(post.title)}</title>`,
      `      <link>${link}</link>`,
      `      <guid isPermaLink="true">${link}</guid>`,
      `      <pubDate>${rfc822(post.date)}</pubDate>`,
      `      <description>${escapeXml(post.summary)}</description>`,
      ...(categories ? [categories] : []),
      "    </item>",
    ].join("\n");
  });

  const changed = lastModified(posts);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${escapeXml(site.title)}</title>`,
    `    <link>${site.url}/</link>`,
    `    <description>${escapeXml(site.description)}</description>`,
    "    <language>ko</language>",
    ...(changed ? [`    <lastBuildDate>${rfc822(changed)}</lastBuildDate>`] : []),
    `    <atom:link href="${site.url}/feed.xml" rel="self" type="application/rss+xml"/>`,
    ...items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}
