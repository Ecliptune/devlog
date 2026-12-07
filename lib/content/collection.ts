import type { PostMeta, TagMap, TagSummary } from "./types.ts";

/** 최신 글이 먼저. 같은 날짜면 슬러그 순으로 고정한다. */
export function sortPosts<T extends PostMeta>(posts: readonly T[]): T[] {
  return [...posts].sort((x, y) =>
    x.date === y.date ? x.slug.localeCompare(y.slug) : y.date.localeCompare(x.date),
  );
}

/** sorted는 sortPosts의 결과(최신순)여야 한다. */
export function adjacentPosts<T extends PostMeta>(
  sorted: readonly T[],
  slug: string,
): { newer?: T; older?: T } {
  const index = sorted.findIndex((post) => post.slug === slug);
  if (index === -1) return {};
  const newer = sorted[index - 1];
  const older = sorted[index + 1];
  return { ...(newer ? { newer } : {}), ...(older ? { older } : {}) };
}

export function groupByYear<T extends PostMeta>(sorted: readonly T[]): { year: string; posts: T[] }[] {
  const groups: { year: string; posts: T[] }[] = [];
  for (const post of sorted) {
    const year = post.date.slice(0, 4);
    const last = groups.at(-1);
    if (last?.year === year) {
      last.posts.push(post);
    } else {
      groups.push({ year, posts: [post] });
    }
  }
  return groups;
}

/** 글이 하나라도 달린 태그만, tags.yml에 적힌 순서대로. */
export function tagSummaries(posts: readonly PostMeta[], tags: TagMap): TagSummary[] {
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const tag of post.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...tags]
    .filter(([slug]) => counts.has(slug))
    .map(([slug, label]) => ({ slug, label, count: counts.get(slug) ?? 0 }));
}

export function withTag<T extends PostMeta>(posts: readonly T[], tag: string): T[] {
  return posts.filter((post) => post.tags.includes(tag));
}

/** 글의 날짜와 수정일 가운데 가장 늦은 날. 목록·피드·사이트맵의 "마지막 변경"에 쓴다. */
export function lastModified(posts: readonly PostMeta[]): string | undefined {
  let latest: string | undefined;
  for (const post of posts) {
    const changed = post.updated ?? post.date;
    if (latest === undefined || changed > latest) latest = changed;
  }
  return latest;
}
