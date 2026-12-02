import type { MetadataRoute } from "next";
import { lastModified, withTag } from "@/lib/content/collection";
import { getPosts, getTagSummaries } from "@/lib/posts";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

function changed(date: string | undefined) {
  return date ? { lastModified: date } : {};
}

export default function sitemap(): MetadataRoute.Sitemap {
  const posts = getPosts();
  return [
    { url: `${SITE_URL}/`, ...changed(lastModified(posts)) },
    ...posts.map((post) => ({
      url: `${SITE_URL}/posts/${post.slug}/`,
      ...changed(post.updated ?? post.date),
    })),
    ...getTagSummaries().map((tag) => ({
      url: `${SITE_URL}/tags/${tag.slug}/`,
      ...changed(lastModified(withTag(posts, tag.slug))),
    })),
  ];
}
