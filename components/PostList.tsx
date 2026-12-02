import Link from "next/link";
import PostTags from "@/components/PostTags";
import { groupByYear } from "@/lib/content/collection";
import { formatMonthDay } from "@/lib/content/format";
import type { PostMeta, TagMap } from "@/lib/content/types";

interface ListedPost extends PostMeta {
  readingMinutes: number;
}

/** posts는 최신순이어야 한다. */
export default function PostList({
  posts,
  tagMap,
}: {
  posts: readonly ListedPost[];
  tagMap: TagMap;
}) {
  if (posts.length === 0) {
    return <p className="empty">아직 올라온 글이 없습니다.</p>;
  }

  return (
    <div className="post-list">
      {groupByYear(posts).map(({ year, posts: yearPosts }) => (
        <section key={year} className="year-group" aria-labelledby={`year-${year}`}>
          <h2 id={`year-${year}`} className="year-label">
            {year}
          </h2>
          <ol className="post-rows">
            {yearPosts.map((post) => (
              <li key={post.slug} className="post-row">
                <time className="row-date" dateTime={post.date}>
                  {formatMonthDay(post.date)}
                </time>
                <div className="row-body">
                  <h3 className="row-title">
                    <Link href={`/posts/${post.slug}/`} className="row-link">
                      {post.title}
                    </Link>
                    {post.draft && <span className="draft-badge">초안</span>}
                  </h3>
                  <p className="row-summary">{post.summary}</p>
                  <div className="row-meta">
                    <span>읽는 데 {post.readingMinutes}분</span>
                    <PostTags tags={post.tags} tagMap={tagMap} className="row-tags" />
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
