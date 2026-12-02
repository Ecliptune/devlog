import type { Metadata } from "next";
import { DEFAULT_OG_IMAGE, SITE_TITLE } from "./site.ts";

export const RSS_ALTERNATE = {
  "application/rss+xml": [{ url: "/feed.xml", title: SITE_TITLE }],
};

interface PageMeta {
  /** 끝 슬래시를 포함한 사이트 내부 경로. 고유 주소가 없는 페이지(404)는 비운다 */
  path?: string;
  /** 없으면 레이아웃의 기본 제목(사이트 이름)을 쓴다 */
  title?: string;
  description: string;
  noindex?: boolean;
  article?: { publishedTime: string; modifiedTime?: string; tags: string[] };
}

/**
 * 페이지 metadata. Next는 metadata를 얕게 합쳐서 페이지가 alternates나 openGraph를 정하면
 * 레이아웃의 같은 키를 통째로 덮는다. 그래서 RSS 링크와 공통 공유 카드 값을 여기서 매번 함께 넣는다.
 */
export function pageMetadata({ path, title, description, noindex, article }: PageMeta): Metadata {
  const shared = {
    siteName: SITE_TITLE,
    locale: "ko_KR",
    title: title ?? SITE_TITLE,
    description,
    ...(path ? { url: path } : {}),
    images: [DEFAULT_OG_IMAGE],
  };
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { ...(path ? { canonical: path } : {}), types: RSS_ALTERNATE },
    ...(noindex ? { robots: { index: false } } : {}),
    openGraph: article
      ? {
          ...shared,
          type: "article",
          publishedTime: article.publishedTime,
          ...(article.modifiedTime ? { modifiedTime: article.modifiedTime } : {}),
          tags: article.tags,
        }
      : { ...shared, type: "website" },
  };
}
