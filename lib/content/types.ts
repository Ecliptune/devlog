/** 태그 슬러그 → 화면에 보이는 이름. 작성 순서가 곧 표시 순서다. */
export type TagMap = ReadonlyMap<string, string>;

export interface PostMeta {
  /** 파일 이름에서 온 URL 조각 (`content/posts/<slug>.md`) */
  slug: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** YYYY-MM-DD, date 이후 */
  updated?: string;
  summary: string;
  /** 태그 슬러그. 모두 TagMap에 있다. */
  tags: readonly string[];
  draft: boolean;
}

export interface Post extends PostMeta {
  /** 프런트매터를 뺀 Markdown 본문 */
  body: string;
  readingMinutes: number;
}

export interface TagSummary {
  slug: string;
  label: string;
  count: number;
}
