import Link from "next/link";
import type { TagMap } from "@/lib/content/types";

export default function PostTags({
  tags,
  tagMap,
  className,
}: {
  tags: readonly string[];
  tagMap: TagMap;
  className: string;
}) {
  if (tags.length === 0) return null;
  return (
    <ul className={className} role="list" aria-label="태그">
      {tags.map((tag) => (
        <li key={tag}>
          <Link href={`/tags/${tag}/`}>#{tagMap.get(tag) ?? tag}</Link>
        </li>
      ))}
    </ul>
  );
}
