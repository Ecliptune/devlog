import Link from "next/link";
import type { TagSummary } from "@/lib/content/types";

export default function TagNav({
  tags,
  total,
  active,
}: {
  tags: readonly TagSummary[];
  total: number;
  /** 현재 보고 있는 태그 슬러그. 없으면 전체 목록이다. */
  active?: string;
}) {
  return (
    <nav className="tag-nav" aria-label="태그로 글 고르기">
      <ul>
        <li>
          <Link href="/" className="chip" aria-current={active ? undefined : "page"}>
            전체<span className="chip-count">{total}</span>
          </Link>
        </li>
        {tags.map((tag) => (
          <li key={tag.slug}>
            <Link
              href={`/tags/${tag.slug}/`}
              className="chip"
              aria-current={tag.slug === active ? "page" : undefined}
            >
              {tag.label}
              <span className="chip-count">{tag.count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
