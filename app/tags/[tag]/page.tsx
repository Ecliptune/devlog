import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PostList from "@/components/PostList";
import TagNav from "@/components/TagNav";
import { withTag } from "@/lib/content/collection";
import { ContentError } from "@/lib/content/frontmatter";
import { pageMetadata } from "@/lib/metadata";
import { getPosts, getTagMap, getTagSummaries } from "@/lib/posts";

type Params = Promise<{ tag: string }>;

export const dynamicParams = false;

// 등록된 태그마다 페이지를 만든다. 글이 없는 태그도 만들어 두어야 정적 내보내기가
// "빈 generateStaticParams" 오류로 멈추지 않는다. 그런 페이지는 목록·사이트맵에서 빠지고 noindex다.
export function generateStaticParams() {
  const slugs = [...getTagMap().keys()];
  if (slugs.length === 0) {
    throw new ContentError("content/tags.yml에 태그가 하나도 없다 — 태그를 하나 이상 등록한다");
  }
  return slugs.map((tag) => ({ tag }));
}

function findTag(slug: string) {
  const label = getTagMap().get(slug);
  if (label === undefined) return undefined;
  const posts = withTag(getPosts(), slug);
  return { slug, label, posts };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const tag = findTag((await params).tag);
  if (!tag) return {};
  return pageMetadata({
    path: `/tags/${tag.slug}/`,
    title: `#${tag.label}`,
    description: `${tag.label} 태그가 달린 글 ${tag.posts.length}편`,
    noindex: tag.posts.length === 0,
  });
}

export default async function TagPage({ params }: { params: Params }) {
  const tag = findTag((await params).tag);
  if (!tag) notFound();
  // 글이 없는 태그는 태그 목록에 없으므로 이 페이지에서만 덧붙여 현재 위치를 보여 준다
  const summaries = getTagSummaries();
  const navTags = tag.posts.length > 0 ? summaries : [...summaries, { slug: tag.slug, label: tag.label, count: 0 }];
  return (
    <>
      <header className="page-head">
        <p className="eyebrow">Tag</p>
        <h1>#{tag.label}</h1>
        <p className="page-lead">
          {tag.label} 태그가 달린 글 {tag.posts.length}편
        </p>
      </header>
      <TagNav tags={navTags} total={getPosts().length} active={tag.slug} />
      <PostList posts={tag.posts} tagMap={getTagMap()} />
    </>
  );
}
