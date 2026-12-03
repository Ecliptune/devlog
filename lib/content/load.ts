import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { sortPosts } from "./collection.ts";
import { ContentError, isValidSlug, parsePostMeta, parseTagMap, splitFrontmatter } from "./frontmatter.ts";
import { inspectMarkdown } from "./markdown.ts";
import { readingMinutes } from "./reading-time.ts";
import type { Post, TagMap } from "./types.ts";

/** 오류 메시지 앞에 파일을 한 번만 붙인다. */
function located<T>(where: string, read: () => T): T {
  try {
    return read();
  } catch (error) {
    if (error instanceof ContentError) {
      throw new ContentError(`${where}: ${error.message}`, { cause: error });
    }
    throw error;
  }
}

export function loadTagMap(file: string): TagMap {
  return located(path.basename(file), () => parseTagMap(readFileSync(file, "utf8")));
}

export interface LoadOptions {
  postsDir: string;
  tagMap: TagMap;
  includeDrafts: boolean;
}

function readPost(file: string, slug: string, tagMap: TagMap): Post {
  return located(path.basename(file), () => {
    const { data, body, bodyLine } = splitFrontmatter(readFileSync(file, "utf8"));
    const meta = parsePostMeta(slug, data, tagMap);
    const { text, problems } = inspectMarkdown(body, bodyLine);
    if (problems.length > 0) throw new ContentError(problems.join("; "));
    return { ...meta, body, readingMinutes: readingMinutes(text) };
  });
}

/**
 * content/posts/*.md를 읽어 검증하고 최신순으로 돌려준다. 형식이 틀린 파일이 있으면 던진다.
 * 글이 조용히 빠지지 않도록 하위 폴더와 확장자가 .md가 아닌 Markdown 파일도 오류로 본다.
 * 이름이 .으로 시작하는 숨은 파일·폴더(편집기 설정 등)는 건너뛴다.
 */
export function loadPosts({ postsDir, tagMap, includeDrafts }: LoadOptions): Post[] {
  const posts: Post[] = [];
  for (const entry of readdirSync(postsDir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    if (entry.isDirectory()) {
      throw new ContentError(`${entry.name}/: 하위 폴더는 읽지 않는다 — 글 파일은 content/posts 바로 아래에 둔다`);
    }
    if (!entry.isFile()) continue;
    if (!entry.name.endsWith(".md")) {
      if (/\.(md|mdx|markdown)$/i.test(entry.name)) {
        throw new ContentError(`${entry.name}: 확장자는 소문자 .md만 읽는다`);
      }
      continue;
    }
    const slug = entry.name.slice(0, -".md".length);
    if (!isValidSlug(slug)) {
      throw new ContentError(
        `${entry.name}: 파일 이름이 URL이 된다 — 영문 소문자·숫자·하이픈만 쓴다 (예: first-build.md)`,
      );
    }
    posts.push(readPost(path.join(postsDir, entry.name), slug, tagMap));
  }
  return sortPosts(includeDrafts ? posts : posts.filter((post) => !post.draft));
}
