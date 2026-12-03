import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PostTags from "@/components/PostTags";
import { adjacentPosts } from "@/lib/content/collection";
import { formatDate } from "@/lib/content/format";
import { ContentError } from "@/lib/content/frontmatter";
import { renderMarkdown } from "@/lib/content/markdown";
import type { Post } from "@/lib/content/types";
import { pageMetadata } from "@/lib/metadata";
import { getPost, getPosts, getTagMap } from "@/lib/posts";
import { DEFAULT_OG_IMAGE, SITE_URL, STUDIO_URL } from "@/lib/site";

type Params = Promise<{ slug: string }>;

export const dynamicParams = false;

export function generateStaticParams() {
  const posts = getPosts();
  if (posts.length === 0) {
    throw new ContentError("배포할 글이 없다 — content/posts에 draft가 아닌 글이 하나 이상 있어야 한다");
  }
  return posts.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const post = getPost((await params).slug);
  if (!post) return {};
  const tagMap = getTagMap();
  return pageMetadata({
    path: `/posts/${post.slug}/`,
    title: post.title,
    description: post.summary,
    article: {
      publishedTime: `${post.date}T00:00:00+09:00`,
      ...(post.updated ? { modifiedTime: `${post.updated}T00:00:00+09:00` } : {}),
      tags: post.tags.map((tag) => tagMap.get(tag) ?? tag),
    },
  });
}

function articleJsonLd(post: Post, tagLabels: string[]): string {
  const url = `${SITE_URL}/posts/${post.slug}/`;
  const studio = { "@type": "Organization", name: "Ecliptune", url: STUDIO_URL };
  const data = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.summary,
    datePublished: `${post.date}T00:00:00+09:00`,
    dateModified: `${post.updated ?? post.date}T00:00:00+09:00`,
    inLanguage: "ko",
    url,
    mainEntityOfPage: url,
    image: `${SITE_URL}${DEFAULT_OG_IMAGE.url}`,
    ...(tagLabels.length > 0 ? { keywords: tagLabels } : {}),
    author: studio,
    publisher: {
      ...studio,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/brand/ecliptune-icon.svg` },
    },
  };
  // 제목에 "</script>"가 들어가도 스크립트 블록을 끊지 못하게 한다
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export default async function PostPage({ params }: { params: Params }) {
  const post = getPost((await params).slug);
  if (!post) notFound();

  const tagMap = getTagMap();
  const html = await renderMarkdown(post.body);
  const { newer, older } = adjacentPosts(getPosts(), post.slug);
  const tagLabels = post.tags.map((tag) => tagMap.get(tag) ?? tag);

  return (
    <article className="post">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: articleJsonLd(post, tagLabels) }}
      />
      <Link href="/" className="back-link">
        <span aria-hidden="true">←</span> 글 목록
      </Link>
      <header className="post-header">
        <div className="post-heading">
          <h1 className="headline">{post.title}</h1>
          <p className="headline headline-sub">{post.summary}</p>
        </div>
        {/* 넓은 화면에서는 제목 왼쪽 칸에 선다 */}
        <div className="post-info">
          <p className="post-meta">
            <time dateTime={post.date}>{formatDate(post.date)}</time>
            <span>읽는 데 {post.readingMinutes}분</span>
            {post.updated && (
              <span>
                <time dateTime={post.updated}>{formatDate(post.updated)}</time> 수정
              </span>
            )}
            {post.draft && <span className="draft-badge">초안</span>}
          </p>
          <PostTags tags={post.tags} tagMap={tagMap} className="post-tags" />
        </div>
      </header>

      <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />

      {(newer || older) && (
        <nav className="post-pager" aria-label="이전 글과 다음 글">
          {older && (
            <Link href={`/posts/${older.slug}/`} className="pager-link pager-older" rel="prev">
              <span className="pager-label">
                <span aria-hidden="true">←</span> 이전 글
              </span>
              <span className="pager-title">{older.title}</span>
            </Link>
          )}
          {newer && (
            <Link href={`/posts/${newer.slug}/`} className="pager-link pager-newer" rel="next">
              <span className="pager-label">
                다음 글 <span aria-hidden="true">→</span>
              </span>
              <span className="pager-title">{newer.title}</span>
            </Link>
          )}
        </nav>
      )}
    </article>
  );
}
