import PostList from "@/components/PostList";
import TagNav from "@/components/TagNav";
import { pageMetadata } from "@/lib/metadata";
import { getPosts, getTagMap, getTagSummaries } from "@/lib/posts";
import { SITE_DESCRIPTION } from "@/lib/site";

export const metadata = pageMetadata({ path: "/", description: SITE_DESCRIPTION });

export default function HomePage() {
  const posts = getPosts();
  return (
    <>
      <header className="page-head">
        <p className="eyebrow">Devlog</p>
        <h1>개발 일지</h1>
        <p className="page-lead">{SITE_DESCRIPTION}</p>
      </header>
      <TagNav tags={getTagSummaries()} total={posts.length} />
      <PostList posts={posts} tagMap={getTagMap()} />
    </>
  );
}
