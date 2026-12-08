# devlog

[devlog.ecliptune.com](https://devlog.ecliptune.com) — Ecliptune의 개발 과정을 기록하는 개발 일지입니다.

## 스택

- Next.js (App Router) — 정적 내보내기(`output: 'export'`), 서버 런타임 없음
- 글은 레포 안의 Markdown(`content/posts/*.md`) — 빌드할 때 unified(remark-gfm) + Shiki로 HTML을 만든다
- Pretendard Variable(본문) + Space Grotesk(숫자·라틴 표기). 색·로고·배경(성운과 별)과 12컬럼 페이지 그리드, 헤더·푸터의 배치는 [소개 사이트](https://about.ecliptune.com)와 같다
- Cloudflare Pages — `main` 푸시 시 자동 배포

## 개발

Node는 `.nvmrc`(22.18+)를 따릅니다. `npm test`가 `.ts`를 직접 실행하므로
무플래그 타입 스트리핑이 되는 버전이 필요합니다.

```bash
npm install
npm run dev        # http://localhost:3000 — 초안(draft)도 보인다. 휴대폰으로 보려면 npm run dev -- -H 0.0.0.0
npm run build      # 정적 사이트를 out/ 에 생성 — 초안은 빠진다
npm test           # 콘텐츠 모듈 테스트 + content/의 모든 글 검증
npm run typecheck  # tsc --noEmit
npm run og         # public/og.png 재생성 (공유 카드, sharp 필요)
```

## 글 쓰기

글 하나가 `content/posts/<slug>.md` 파일 하나입니다. 파일 이름이 주소가 됩니다
(`content/posts/first-build.md` → `/posts/first-build/`). 파일 이름에는 영문 소문자·숫자·하이픈만 씁니다.

```markdown
---
title: 첫 빌드를 돌려 보며
date: 2026-12-02
summary: 목록과 공유 카드에 보이는 한두 문장 요약.
tags: [studio]
---

본문은 여기부터 Markdown으로 씁니다.
```

| 필드 | 필수 | 설명 |
| --- | --- | --- |
| `title` | ✓ | 글 제목 |
| `date` | ✓ | 발행일 `YYYY-MM-DD` (한국 시간 기준). 목록은 이 날짜의 최신순 |
| `summary` | ✓ | 목록·검색 결과·공유 카드에 쓰는 요약 |
| `tags` | | 태그 슬러그 목록. `content/tags.yml`에 있는 것만 쓸 수 있다 |
| `updated` | | 크게 고친 날 `YYYY-MM-DD`. 글 머리에 "수정"으로 표시된다 |
| `draft` | | `true`면 `npm run dev`에서만 보이고 배포된 사이트의 목록·페이지에서 빠진다 |

본문의 제목은 `##`부터 씁니다. 글 제목이 페이지의 `#`(h1)이기 때문입니다(HTML `<h1>`도 막습니다).

형식이 틀리면(모르는 필드, 없는 날짜, 등록되지 않은 태그, 본문의 `#` 제목 등) `npm test`와
`npm run build`가 파일 이름과 이유를 알려 주며 실패합니다. `content/posts` 안에 하위 폴더를 만들거나
`.MD`·`.markdown` 확장자를 쓰는 것도 오류입니다(`.`으로 시작하는 숨은 파일·폴더는 건너뜁니다).
배포하려면 draft가 아닌 글이 하나 이상, `content/tags.yml`에 태그가 하나 이상 있어야 합니다.

> 레포가 공개되어 있으므로 push한 초안과 `public/media/`의 파일은 누구나 볼 수 있습니다.
> 아직 공개하면 안 되는 내용은 공개할 수 있을 때 커밋합니다.

### 태그

`content/tags.yml`에 `슬러그: 표시 이름`으로 등록합니다. 슬러그는 영문 소문자로 시작합니다. 글에는 슬러그를 씁니다.
태그 목록은 이 파일에 적은 순서를 따르고, 글이 하나도 없는 태그는 사이트에 나타나지 않습니다.
등록한 태그마다 `/tags/<slug>/` 페이지가 생깁니다(글이 없는 태그의 페이지는 검색에서 빠집니다).

### 이미지와 영상

파일은 `public/media/<slug>/`에 두고 `/media/<slug>/...`로 씁니다.

```markdown
![전투 화면](/media/first-build/battle.png "첫 전투 테스트")
```

따옴표 안의 제목을 붙인 이미지가 홀로 한 문단이면 캡션이 달린 그림이 됩니다.
Markdown 안의 HTML은 그대로 렌더되므로 영상은 `<video src="/media/first-build/clip.mp4" controls></video>`처럼,
외부 영상은 `<iframe>`으로 넣습니다. 높이를 적지 않은 `<iframe>`은 16:9로 맞춰집니다.
`<script>`는 쓸 수 없습니다(사이트 안에서 이동해 들어오면 실행되지 않아 빌드가 막습니다).
빌드는 `<script>`와 `<h1>`만 막고 나머지 HTML은 그대로 내보내므로 레포에 커밋할 수 있는 사람만 글을 씁니다.

`/media/*`는 하루 동안 캐시되므로 이미 올린 파일을 고칠 때는 같은 이름으로 덮어쓰지 말고 새 이름을 씁니다.

### 코드

코드 블록에 언어를 적으면 Shiki로 하이라이트됩니다(` ```csharp `, ` ```ts ` 등, 대소문자는 가리지 않습니다).
모르는 언어거나 언어를 적지 않으면 일반 텍스트로 나옵니다.

## Cloudflare Pages 설정

- Framework preset: **Next.js (Static HTML Export)**
- Build command: `npx next build`
- Build output directory: `out`
- Production branch: `main`
- Custom domain: `devlog.ecliptune.com`

사이트 주소는 `lib/site.ts`의 `SITE_URL` 한 곳에 있습니다. `public/_headers`가 보안 헤더와
캐시 정책을 정합니다. 없는 주소는 빌드가 만든 `404.html`로 응답합니다.

배포는 Cloudflare의 Git 연동 빌드(Linux)로만 합니다. Windows에서 `next build`로 만든 `out/`은
페이지 미리 불러오기 파일 경로가 어긋나서, 로컬에서 띄우면 `__next.*.txt` 요청이 404로 보이고
그대로 업로드하면 같은 문제가 배포됩니다(페이지 이동 자체는 됩니다).
