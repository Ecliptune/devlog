import { buildRssFeed } from "@/lib/content/feed";
import { getPosts, getTagMap } from "@/lib/posts";
import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export function GET() {
  const xml = buildRssFeed(getPosts(), getTagMap(), {
    url: SITE_URL,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  });
  return new Response(xml, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}
