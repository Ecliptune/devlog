import rehypeShiki from "@shikijs/rehype";
import { slug } from "github-slugger";
import type { Element, ElementContent, Root as HastRoot } from "hast";
import { toString as hastToString } from "hast-util-to-string";
import type { Nodes as MdastNodes } from "mdast";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeRaw from "rehype-raw";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { SKIP, visit } from "unist-util-visit";

const HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
// 레이아웃(main-content)과 각주 머리(footnote-label)가 이미 쓰는 id. 본문 제목이 같은 id를 받으면 링크가 엉뚱한 곳으로 간다.
const RESERVED_IDS = ["main-content", "footnote-label"];

function element(tagName: string, properties: Element["properties"], children: ElementContent[]): Element {
  return { type: "element", tagName, properties, children };
}

function isFootnoteRef(node: ElementContent): boolean {
  return (
    node.type === "element" &&
    node.tagName === "sup" &&
    node.children.some((child) => child.type === "element" && child.properties.dataFootnoteRef !== undefined)
  );
}

/** 제목 글자에서 각주 번호를 뺀 것 */
function headingText(heading: Element): string {
  return hastToString({ ...heading, children: heading.children.filter((child) => !isFootnoteRef(child)) }).trim();
}

/**
 * 제목에 GitHub 방식의 id를 붙인다. 레이아웃·각주·본문 HTML이 이미 쓰는 id와 겹치면 -1, -2를 붙이고,
 * 앞뒤의 이모지·기호는 빼며, 글자가 하나도 없으면 section을 쓴다.
 */
function rehypeHeadingIds() {
  return (tree: HastRoot) => {
    const taken = new Set(RESERVED_IDS);
    visit(tree, "element", (node) => {
      if (node.properties.id != null) taken.add(String(node.properties.id));
    });
    visit(tree, "element", (node) => {
      if (!HEADINGS.has(node.tagName) || node.properties.id != null) return;
      const base = slug(headingText(node)).replace(/^-+|-+$/g, "") || "section";
      let id = base;
      for (let n = 1; taken.has(id); n += 1) id = `${base}-${n}`;
      taken.add(id);
      node.properties.id = id;
    });
  };
}

/** 제목(title)이 붙은 이미지가 홀로 한 문단이면 figure + figcaption으로 바꾼다. */
function rehypeFigure() {
  return (tree: HastRoot) => {
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "p" || !parent || index === undefined) return;
      const content = node.children.filter((child) => !(child.type === "text" && child.value.trim() === ""));
      const image = content[0];
      if (content.length !== 1 || image?.type !== "element" || image.tagName !== "img") return;
      const { title, ...properties } = image.properties;
      if (typeof title !== "string" || title.trim() === "") return;
      parent.children[index] = element("figure", {}, [
        { ...image, properties },
        element("figcaption", {}, [{ type: "text", value: title.trim() }]),
      ]);
      return SKIP;
    });
  };
}

function rehypeImageLoading() {
  return (tree: HastRoot) => {
    visit(tree, "element", (node) => {
      if (node.tagName !== "img") return;
      node.properties.loading ??= "lazy";
      node.properties.decoding ??= "async";
    });
  };
}

/** 좁은 화면에서 표가 본문 폭을 밀어내지 않도록 키보드로도 스크롤할 수 있는 상자로 감싼다. */
function rehypeTableWrap() {
  return (tree: HastRoot) => {
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "table" || !parent || index === undefined) return;
      parent.children[index] = element(
        "div",
        { className: ["table-wrap"], tabIndex: 0, role: "region", ariaLabel: "표" },
        [node],
      );
      return [SKIP, index + 1];
    });
  };
}

/** Shiki의 언어 이름은 소문자다. ```JS도 GitHub처럼 하이라이트되도록 맞춘다. */
function rehypeCodeLanguageCase() {
  return (tree: HastRoot) => {
    visit(tree, "element", (node) => {
      if (node.tagName !== "code" || !Array.isArray(node.properties.className)) return;
      node.properties.className = node.properties.className.map((name) =>
        typeof name === "string" && name.startsWith("language-") ? name.toLowerCase() : name,
      );
    });
  };
}

function isScreenReaderOnly(node: Element): boolean {
  const className = node.properties.className;
  return Array.isArray(className) && className.includes("sr-only");
}

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype, {
    allowDangerousHtml: true,
    footnoteLabel: "각주",
    footnoteBackLabel: (referenceIndex, rereferenceIndex) =>
      `${referenceIndex + 1}번 각주를 단 곳으로 돌아가기${rereferenceIndex > 1 ? ` (${rereferenceIndex}번째)` : ""}`,
  })
  .use(rehypeRaw)
  .use(rehypeFigure)
  .use(rehypeImageLoading)
  .use(rehypeTableWrap)
  .use(rehypeHeadingIds)
  // 링크를 제목 밖(옆)에 두어 제목의 접근성 이름에 링크 이름이 섞이지 않게 한다
  .use(rehypeAutolinkHeadings, {
    behavior: "after",
    test: (node) => !isScreenReaderOnly(node),
    group: (heading) => element("div", { className: ["heading-group", `heading-${heading.tagName}`] }, []),
    properties: (heading) => ({
      className: ["heading-anchor"],
      ariaLabel: `섹션 링크: ${headingText(heading)}`,
    }),
    content: element("span", { ariaHidden: "true" }, [{ type: "text", value: "#" }]),
  })
  .use(rehypeCodeLanguageCase)
  .use(rehypeShiki, {
    // 색과 글꼴 모양은 CSS 변수로만 내보내고 적용은 globals.css가 맡는다.
    // 테마는 모든 토큰이 코드 배경(--code-bg) 위에서 WCAG AA(4.5:1)를 넘는 것으로 골랐다.
    themes: { dark: "catppuccin-mocha" },
    defaultColor: false,
    defaultLanguage: "text",
    fallbackLanguage: "text",
    lazy: true,
  })
  .use(rehypeStringify);

/** 신뢰된 저장소 콘텐츠 전용: 본문 안의 HTML을 그대로 통과시킨다. */
export async function renderMarkdown(markdown: string): Promise<string> {
  return String(await processor.process(markdown));
}

const parser = unified().use(remarkParse).use(remarkGfm);

const BLOCKS = new Set(["paragraph", "heading", "code", "html", "listItem", "tableCell", "blockquote", "footnoteDefinition"]);

const H1_PROBLEM = "본문에 h1('# 제목'이나 <h1>)을 쓸 수 없다 — 글 제목이 h1이므로 본문 제목은 '##'부터 쓴다";
const SCRIPT_PROBLEM =
  "<script>는 쓸 수 없다 — 사이트 안에서 이동해 들어오면 실행되지 않는다. 외부 콘텐츠는 <iframe>으로 넣는다";

/** 렌더되지 않는 HTML 주석을 지운다. 문제 위치의 줄 번호가 그대로이도록 줄바꿈은 남긴다. */
function withoutComments(html: string): string {
  return html.replace(/<!--[\s\S]*?(?:-->|$)/g, (comment) => comment.replace(/[^\n]/g, ""));
}

function inspectHtml(html: string, line: number, out: string[], problems: string[]): void {
  const visible = withoutComments(html);
  const lineAt = (index: number) => line + (visible.slice(0, index).match(/\n/g)?.length ?? 0);
  const h1 = visible.search(/<h1[\s/>]/i);
  if (h1 !== -1) problems.push(`${lineAt(h1)}번째 줄: ${H1_PROBLEM}`);
  const script = visible.search(/<script\b/i);
  if (script !== -1) problems.push(`${lineAt(script)}번째 줄: ${SCRIPT_PROBLEM}`);
  // 화면에 보이지 않는 script·style의 내용과 태그는 읽기 시간에서 뺀다
  out.push(visible.replace(/<(script|style)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, " ").replace(/<[^>]*>/g, " "));
}

function collectText(node: MdastNodes, out: string[], problems: string[], lineOffset: number): void {
  const line = (node.position?.start.line ?? 1) + lineOffset;
  if (node.type === "heading" && node.depth === 1) {
    problems.push(`${line}번째 줄: ${H1_PROBLEM}`);
  }
  if (node.type === "html") {
    inspectHtml(node.value, line, out, problems);
  } else if ("value" in node) {
    out.push(node.value);
  }
  if ("children" in node) {
    for (const child of node.children) collectText(child, out, problems, lineOffset);
  }
  if (BLOCKS.has(node.type)) out.push("\n");
}

/**
 * 본문을 한 번 읽어 읽기 시간용 글자(text)와 쓸 수 없는 구성(problems)을 돌려준다.
 * startLine은 본문이 시작하는 파일의 줄 번호로, 문제 위치를 파일 기준으로 알리는 데 쓴다.
 */
export function inspectMarkdown(markdown: string, startLine = 1): { text: string; problems: string[] } {
  const out: string[] = [];
  const problems: string[] = [];
  collectText(parser.parse(markdown), out, problems, startLine - 1);
  return { text: out.join(""), problems };
}
