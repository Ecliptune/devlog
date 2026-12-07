import path from "node:path";
import { tagSummaries } from "./content/collection.ts";
import { loadPosts, loadTagMap } from "./content/load.ts";
import type { Post, TagMap, TagSummary } from "./content/types.ts";

const CONTENT_DIR = path.join(process.cwd(), "content");

interface Content {
  posts: Post[];
  tags: TagMap;
}

let cached: Content | undefined;

function load(): Content {
  const tags = loadTagMap(path.join(CONTENT_DIR, "tags.yml"));
  const posts = loadPosts({
    postsDir: path.join(CONTENT_DIR, "posts"),
    tagMap: tags,
    // 초안은 개발 서버에서만 보인다
    includeDrafts: process.env.NODE_ENV !== "production",
  });
  return { posts, tags };
}

function content(): Content {
  // 개발 중에는 글을 고치고 새로고침하면 바로 보이도록 매번 다시 읽는다
  if (process.env.NODE_ENV === "development") return load();
  cached ??= load();
  return cached;
}

/** 최신순 */
export function getPosts(): Post[] {
  return content().posts;
}

export function getPost(slug: string): Post | undefined {
  return content().posts.find((post) => post.slug === slug);
}

export function getTagMap(): TagMap {
  return content().tags;
}

export function getTagSummaries(): TagSummary[] {
  const { posts, tags } = content();
  return tagSummaries(posts, tags);
}
