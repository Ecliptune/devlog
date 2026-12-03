import { parse, YAMLParseError } from "yaml";
import type { PostMeta, TagMap } from "./types.ts";

/** 글이나 태그 파일이 형식에 맞지 않을 때. 빌드를 멈추고 무엇이 틀렸는지 알린다. 위치(파일 이름)는 호출한 쪽이 붙인다. */
export class ContentError extends Error {
  override name = "ContentError";
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// 숫자로 시작하면 YAML이 숫자로 읽어 순서와 타입이 틀어진다
const TAG_SLUG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const FRONTMATTER = /^\uFEFF?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/;
// XML 1.0과 화면 어디에도 쓸 수 없는 문자: 제어 문자, 비문자, 짝 없는 서로게이트 (탭·줄바꿈은 공백으로 접는다)
const UNUSABLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uFFFE\uFFFF]|\p{Cs}/u;
const POST_FIELDS = new Set(["title", "date", "updated", "summary", "tags", "draft"]);
// 프런트매터는 파일 2번째 줄에서 시작한다 (1번째 줄은 '---')
const FRONTMATTER_LINE_OFFSET = 1;

export function isValidSlug(value: string): boolean {
  return SLUG.test(value);
}

export function isValidTagSlug(value: string): boolean {
  return TAG_SLUG.test(value);
}

export function isValidDate(value: string): boolean {
  const match = DATE.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** bodyLine은 본문이 시작하는 파일의 줄 번호(1부터)다. */
export function splitFrontmatter(source: string): { data: string; body: string; bodyLine: number } {
  const match = FRONTMATTER.exec(source);
  if (!match) {
    throw new ContentError("파일이 '---'로 감싼 프런트매터로 시작하지 않는다");
  }
  const bodyLine = match[0].split("\n").length + (match[0].endsWith("\n") ? 0 : 1);
  return { data: match[1] ?? "", body: source.slice(match[0].length), bodyLine };
}

function parseYaml(text: string, lineOffset: number): unknown {
  try {
    return parse(text);
  } catch (error) {
    if (!(error instanceof YAMLParseError)) throw error;
    const line = error.linePos?.[0].line;
    const where = line === undefined ? "" : ` (${line + lineOffset}번째 줄)`;
    // yaml의 메시지 끝에 붙는 위치는 프런트매터 기준이라 지우고 파일 기준 줄만 남긴다
    const reason = error.message.split("\n")[0]?.replace(/ at line \d+, column \d+:?$/, "");
    throw new ContentError(`YAML 문법 오류${where}: ${reason}`, { cause: error });
  }
}

function isMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(field: string, value: string): string {
  if (UNUSABLE.test(value)) {
    throw new ContentError(`'${field}'에 보이지 않는 제어 문자나 깨진 문자가 들어 있다 — 붙여 넣은 글이라면 다시 입력한다`);
  }
  return value.replace(/\s+/g, " ").trim();
}

function requireText(data: Record<string, unknown>, key: string): string {
  const value = data[key];
  if (typeof value === "number" || typeof value === "boolean") {
    throw new ContentError(`'${key}'는 문자열이어야 한다 — 따옴표로 감싼다 (예: ${key}: "${String(value)}")`);
  }
  if (typeof value === "object" && value !== null) {
    throw new ContentError(`'${key}'는 문자열이어야 한다 — [ 나 { 로 시작하면 YAML이 목록으로 읽으므로 따옴표로 감싼다`);
  }
  const text = typeof value === "string" ? cleanText(key, value) : "";
  if (text === "") {
    throw new ContentError(`'${key}'가 없거나 비어 있다 — 값이 #로 시작하면 YAML 주석이 되므로 따옴표로 감싼다`);
  }
  return text;
}

function readDate(data: Record<string, unknown>, key: string): string {
  const value = data[key];
  if (typeof value !== "string" || !isValidDate(value)) {
    throw new ContentError(`'${key}'는 실제 날짜인 YYYY-MM-DD여야 한다 (받은 값: ${String(value)})`);
  }
  return value;
}

function readTags(value: unknown, tags: TagMap): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.every((tag) => typeof tag === "string")) {
    throw new ContentError("'tags'는 태그 슬러그의 목록이어야 한다 (예: tags: [studio])");
  }
  const seen = new Set<string>();
  for (const tag of value) {
    if (!tags.has(tag)) {
      throw new ContentError(
        `태그 '${tag}'가 content/tags.yml에 없다 (있는 태그: ${[...tags.keys()].join(", ") || "없음"})`,
      );
    }
    if (seen.has(tag)) {
      throw new ContentError(`태그 '${tag}'가 두 번 들어 있다`);
    }
    seen.add(tag);
  }
  return [...seen];
}

export function parsePostMeta(slug: string, yaml: string, tags: TagMap): PostMeta {
  const data = parseYaml(yaml, FRONTMATTER_LINE_OFFSET);
  if (data === null || data === undefined) {
    throw new ContentError("프런트매터가 비어 있다 — title, date, summary는 꼭 적는다");
  }
  if (!isMapping(data)) {
    throw new ContentError("프런트매터는 'key: value' mapping이어야 한다");
  }

  const unknown = Object.keys(data).filter((key) => !POST_FIELDS.has(key));
  if (unknown.length > 0) {
    throw new ContentError(
      `알 수 없는 필드 ${unknown.map((key) => `'${key}'`).join(", ")} (쓸 수 있는 필드: ${[...POST_FIELDS].join(", ")})`,
    );
  }

  const title = requireText(data, "title");
  const summary = requireText(data, "summary");
  const date = readDate(data, "date");

  let updated: string | undefined;
  if (data.updated !== undefined) {
    updated = readDate(data, "updated");
    if (updated < date) {
      throw new ContentError(`'updated'(${updated})가 'date'(${date})보다 앞선다`);
    }
  }

  if (data.draft !== undefined && typeof data.draft !== "boolean") {
    throw new ContentError("'draft'는 true 또는 false여야 한다");
  }

  return {
    slug,
    title,
    date,
    ...(updated ? { updated } : {}),
    summary,
    tags: readTags(data.tags, tags),
    draft: data.draft === true,
  };
}

export function parseTagMap(yaml: string): TagMap {
  const data = parseYaml(yaml, 0);
  if (data === null || data === undefined) return new Map();
  if (!isMapping(data)) {
    throw new ContentError("'슬러그: 이름' mapping이어야 한다");
  }
  const tags = new Map<string, string>();
  for (const [slug, label] of Object.entries(data)) {
    if (!isValidTagSlug(slug)) {
      throw new ContentError(`태그 슬러그 '${slug}'는 영문 소문자로 시작하고 영문 소문자·숫자·하이픈만 쓸 수 있다`);
    }
    if (typeof label !== "string" || cleanText(slug, label) === "") {
      throw new ContentError(`'${slug}'의 이름은 비어 있지 않은 문자열이어야 한다`);
    }
    tags.set(slug, cleanText(slug, label));
  }
  return tags;
}
