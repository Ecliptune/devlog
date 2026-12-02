import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { pageMetadata, RSS_ALTERNATE } from "../lib/metadata.ts";
import { DEFAULT_OG_IMAGE, SITE_TITLE } from "../lib/site.ts";

// Next는 metadata를 얕게 합치므로 페이지 metadata 하나만으로 공통 값이 모두 갖춰져야 한다
describe("pageMetadata", () => {
  test("carries the RSS link, canonical URL and the shared card fields on every page", () => {
    const meta = pageMetadata({ path: "/tags/studio/", title: "#스튜디오", description: "d" });
    assert.deepEqual(meta.alternates, { canonical: "/tags/studio/", types: RSS_ALTERNATE });
    assert.equal(meta.title, "#스튜디오");
    assert.deepEqual(meta.openGraph, {
      siteName: SITE_TITLE,
      locale: "ko_KR",
      title: "#스튜디오",
      description: "d",
      url: "/tags/studio/",
      images: [DEFAULT_OG_IMAGE],
      type: "website",
    });
    assert.equal(meta.robots, undefined);
  });

  test("uses the site title for the home page card and keeps the layout's title", () => {
    const meta = pageMetadata({ path: "/", description: "d" });
    assert.equal(meta.title, undefined);
    assert.equal((meta.openGraph as { title?: string }).title, SITE_TITLE);
  });

  test("describes a post as an article", () => {
    const meta = pageMetadata({
      path: "/posts/a/",
      title: "글",
      description: "d",
      article: { publishedTime: "2026-12-02T00:00:00+09:00", tags: ["스튜디오"] },
    });
    assert.deepEqual(
      { ...(meta.openGraph as object), images: undefined },
      {
        siteName: SITE_TITLE,
        locale: "ko_KR",
        title: "글",
        description: "d",
        url: "/posts/a/",
        images: undefined,
        type: "article",
        publishedTime: "2026-12-02T00:00:00+09:00",
        tags: ["스튜디오"],
      },
    );
  });

  test("leaves out the canonical URL for a page without its own address", () => {
    const meta = pageMetadata({ title: "없음", description: "d" });
    assert.deepEqual(meta.alternates, { types: RSS_ALTERNATE });
    assert.equal((meta.openGraph as { url?: string }).url, undefined);
    assert.equal((meta.openGraph as { title?: string }).title, "없음");
  });

  test("marks a page noindex when asked", () => {
    assert.deepEqual(pageMetadata({ path: "/tags/x/", title: "#x", description: "d", noindex: true }).robots, {
      index: false,
    });
  });
});
