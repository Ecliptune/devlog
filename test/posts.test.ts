import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { ContentError } from "../lib/content/frontmatter.ts";
import { loadPosts, loadTagMap } from "../lib/content/load.ts";

let root = "";

async function write(relative: string, text: string) {
  const file = path.join(root, relative);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, text, "utf8");
}

before(async () => {
  root = await mkdtemp(path.join(tmpdir(), "devlog-content-"));
  await write("tags.yml", "notice: 소식\nunity: Unity\n");
  await write(
    "posts/older.md",
    "---\ntitle: 오래된 글\ndate: 2026-01-10\nsummary: 첫 번째\ntags: [unity]\n---\n\n" + "가".repeat(1200),
  );
  await write(
    "posts/newer.md",
    "---\ntitle: 새 글\ndate: 2026-12-02\nsummary: 두 번째\ntags: [notice]\n---\n\n본문",
  );
  await write(
    "posts/wip.md",
    "---\ntitle: 쓰는 중\ndate: 2026-12-03\nsummary: 초안\ndraft: true\n---\n\n본문",
  );
  await write("posts/README.txt", "글이 아닌 파일");
});

after(async () => {
  await rm(root, { recursive: true, force: true });
});

function options(includeDrafts: boolean, postsDir = path.join(root, "posts")) {
  return { postsDir, tagMap: loadTagMap(path.join(root, "tags.yml")), includeDrafts };
}

describe("loadPosts", () => {
  test("reads published posts newest first", () => {
    const posts = loadPosts(options(false));
    assert.deepEqual(posts.map((p) => p.slug), ["newer", "older"]);
  });

  test("includes drafts only when asked", () => {
    const posts = loadPosts(options(true));
    assert.deepEqual(posts.map((p) => p.slug), ["wip", "newer", "older"]);
    assert.equal(posts[0]?.draft, true);
  });

  test("keeps the markdown body and estimates reading time", () => {
    const older = loadPosts(options(false)).find((p) => p.slug === "older");
    assert.ok(older);
    assert.equal(older.body.trim(), "가".repeat(1200));
    assert.equal(older.readingMinutes, 3);
  });

  test("names the file once when a post is invalid", async () => {
    const dir = path.join(root, "broken");
    await write("broken/bad-date.md", "---\ntitle: t\ndate: 2026-02-30\nsummary: s\n---\n");
    assert.throws(
      () => loadPosts(options(true, dir)),
      (error: unknown) =>
        error instanceof ContentError &&
        /bad-date\.md/.test(error.message) &&
        error.message.split("bad-date").length === 2,
    );
  });

  test("points at the file line of a top-level heading in the body", async () => {
    const dir = path.join(root, "h1");
    await write("h1/big-title.md", "---\ntitle: t\ndate: 2026-12-02\nsummary: s\n---\n\n# 큰 제목\n");
    assert.throws(() => loadPosts(options(true, dir)), /big-title\.md.*7번째 줄/);
  });

  test("rejects script tags in the body", async () => {
    const dir = path.join(root, "script");
    await write("script/embed.md", "---\ntitle: t\ndate: 2026-12-02\nsummary: s\n---\n\n<script>x()</script>\n");
    assert.throws(() => loadPosts(options(true, dir)), /embed\.md.*script/);
  });

  test("refuses folders inside the posts directory instead of skipping them", async () => {
    const dir = path.join(root, "nested");
    await write("nested/2026/first.md", "---\ntitle: t\ndate: 2026-12-02\nsummary: s\n---\n");
    assert.throws(() => loadPosts(options(true, dir)), /2026/);
  });

  test("skips hidden folders and files such as editor settings", async () => {
    const dir = path.join(root, "hidden");
    await write("hidden/.obsidian/app.json", "{}");
    await write("hidden/.DS_Store", "");
    await write("hidden/only.md", "---\ntitle: t\ndate: 2026-12-02\nsummary: s\n---\n");
    assert.deepEqual(loadPosts(options(true, dir)).map((post) => post.slug), ["only"]);
  });

  test("refuses Markdown files whose extension is not exactly .md", async () => {
    for (const name of ["upper.MD", "long.markdown"]) {
      const dir = path.join(root, `ext-${name}`);
      await write(`ext-${name}/${name}`, "---\ntitle: t\ndate: 2026-12-02\nsummary: s\n---\n");
      assert.throws(() => loadPosts(options(true, dir)), new RegExp(name.replace(".", "\\.")));
    }
  });

  test("rejects a file name that is not a valid slug", async () => {
    const dir = path.join(root, "badname");
    await write("badname/Hello World.md", "---\ntitle: t\ndate: 2026-12-02\nsummary: s\n---\n");
    assert.throws(() => loadPosts(options(true, dir)), /Hello World\.md/);
  });
});

describe("the repository's own content", () => {
  test("every post and tag in content/ is valid", () => {
    const contentDir = path.resolve(import.meta.dirname, "..", "content");
    const posts = loadPosts({
      postsDir: path.join(contentDir, "posts"),
      tagMap: loadTagMap(path.join(contentDir, "tags.yml")),
      includeDrafts: true,
    });
    assert.ok(posts.length > 0, "content/posts에 글이 하나 이상 있어야 한다");
  });

  test("at least one post is published, or the export has no post pages to build", () => {
    const contentDir = path.resolve(import.meta.dirname, "..", "content");
    const published = loadPosts({
      postsDir: path.join(contentDir, "posts"),
      tagMap: loadTagMap(path.join(contentDir, "tags.yml")),
      includeDrafts: false,
    });
    assert.ok(published.length > 0, "draft가 아닌 글이 하나 이상 있어야 배포할 수 있다");
  });

  test("at least one tag is registered, or the export has no tag pages to build", () => {
    const contentDir = path.resolve(import.meta.dirname, "..", "content");
    assert.ok(loadTagMap(path.join(contentDir, "tags.yml")).size > 0, "content/tags.yml에 태그가 하나 이상 있어야 한다");
  });
});
