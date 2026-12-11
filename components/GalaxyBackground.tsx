"use client";

import { useEffect, useRef } from "react";
import { StarTrailEffect } from "@/components/starTrail/effect";
import {
  addShot,
  clamp,
  containsPoint,
  idleTick,
  isRepeatTap,
  isTap,
  linePad,
  makeShot,
  syncStars,
  twinkleAlpha,
  type Press,
  type ShootingStar,
  type Star,
} from "@/lib/galaxy";
import { buildTrailField, polePoint } from "@/lib/starTrail/field";
import {
  NO_STREAK,
  classifyTap,
  nextStreak,
  streakReady,
  type TapFacts,
  type TapKind,
} from "@/lib/starTrail/streak";

const STAR_COLOR = "#e9ebf3";
const GOLD_COLOR = "#d9b36c";
const STAR_RGB = "233, 235, 243";
const GOLD_RGB = "217, 179, 108";

/** 별 궤적 연출의 사진 캡션 */
const CAPTION = { label: "장노출", settings: "f/2.8 · ISO 800", elapsed: "{h}시간 {m}분" };

/** 눌러서 쓰는 것 — 누르면 별 궤적 연출의 셈을 처음부터 다시 한다 */
const INTERACTIVE =
  'a, button, input, textarea, select, summary, label, [role="button"], [contenteditable]:not([contenteditable="false"])';
/** 눌러서 쓰는 것과 그림·코드·표 — 그 위는 빈 공간이 아니다 */
const OCCUPIED = `${INTERACTIVE}, pre, img, picture, svg, video, audio, iframe, table`;

/** 글자를 찾을 때 요소 상자 밖으로 이만큼까지는 들여다본다(줄 사이 틈을 넓혀 보는 폭보다 크게) */
const BOX_SLACK_PX = 16;

function lineHeightOf(style: CSSStyleDeclaration): number {
  return Number.parseFloat(style.lineHeight);
}

/** 누른 자리가 스크롤바인가 — 창의 스크롤바와, 가로로 넘치는 표 같은 스크롤 상자의 스크롤바 */
function isOnScrollbar(target: Element, style: CSSStyleDeclaration, x: number, y: number): boolean {
  const root = document.documentElement;
  if (x >= root.clientWidth || y >= root.clientHeight) return true;
  if (!/auto|scroll/.test(style.overflowX + style.overflowY)) return false;
  const box = target.getBoundingClientRect();
  return (
    x >= box.left + target.clientLeft + target.clientWidth ||
    y >= box.top + target.clientTop + target.clientHeight
  );
}

/** 누른 자리에 글자가 있는가. 글자가 있는 줄만 보므로 짧은 줄의 오른쪽 여백과 문단 사이는 빈 공간이다. */
function isOverText(target: Element, style: CSSStyleDeclaration, x: number, y: number): boolean {
  /* 목록의 번호·불릿은 li 상자 왼쪽 바깥에 그려지는데 누르면 li가 대상이 된다 */
  if (style.display === "list-item" && x < target.getBoundingClientRect().left) return true;

  /* 인라인 요소는 패딩·배경(코드 칩, 배지)과 ::after 글자까지 글자로 본다 */
  if (style.display.startsWith("inline")) {
    const boxes = target.getClientRects();
    const first = boxes[0];
    if (first && containsPoint(boxes, x, y, linePad(lineHeightOf(style), first.height))) return true;
  }

  /* 줄 사이 틈을 누르면 대상은 문단이지만 그 줄의 글자는 strong·a·code 같은 자식 안에 있을 수 있다.
     그래서 자손의 글자까지 본다. 누른 자리와 먼 요소는 통째로 건너뛴다. */
  const walker = document.createTreeWalker(
    target,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    (node) => {
      if (!(node instanceof Element)) return NodeFilter.FILTER_ACCEPT;
      const box = node.getBoundingClientRect();
      /* display: contents 는 상자가 없다 — 판단할 수 없으니 안을 본다 */
      if (box.width === 0 && box.height === 0) return NodeFilter.FILTER_ACCEPT;
      const near =
        x >= box.left - BOX_SLACK_PX &&
        x <= box.right + BOX_SLACK_PX &&
        y >= box.top - BOX_SLACK_PX &&
        y <= box.bottom + BOX_SLACK_PX;
      return near ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  );
  const range = document.createRange();
  const lineHeights = new Map<Element, number>([[target, lineHeightOf(style)]]);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (node.nodeType !== Node.TEXT_NODE || !parent || !node.nodeValue?.trim()) continue;
    range.selectNodeContents(node);
    const lines = range.getClientRects();
    const first = lines[0];
    if (!first) continue;
    let lineHeight = lineHeights.get(parent);
    if (lineHeight === undefined) {
      lineHeight = lineHeightOf(getComputedStyle(parent));
      lineHeights.set(parent, lineHeight);
    }
    /* 줄 상자는 글자 높이만큼이라 줄 사이에 틈이 남는다 — 줄 높이에서 남는 만큼 위아래로 넓혀 메운다 */
    if (containsPoint(lines, x, y, linePad(lineHeight, first.height))) return true;
  }
  return false;
}

/** 누른 자리를 읽는다. 링크·그림 안이면 글자·스크롤바는 볼 필요가 없어 건너뛴다 */
function tapFacts(target: Element, x: number, y: number, repeat: boolean): TapFacts {
  const interactive = target.closest(INTERACTIVE) !== null;
  const occupied = !interactive && target.closest(OCCUPIED) !== null;
  const selection = window.getSelection();
  const style = interactive || occupied ? null : getComputedStyle(target);
  return {
    interactive,
    occupied,
    selectionCollapsed: !selection || selection.isCollapsed,
    repeat,
    onScrollbar: style !== null && isOnScrollbar(target, style, x, y),
    overText: style !== null && isOverText(target, style, x, y),
  };
}

function tapKind(target: EventTarget | null, x: number, y: number, repeat: boolean): TapKind {
  return target instanceof Element ? classifyTap(tapFacts(target, x, y, repeat)) : "other";
}

/** 성운 그라디언트 위에 별을 그리는 고정 배경. 빈 공간을 누르면 그 자리로 유성이 떨어지고,
    30초 안에 10번 누르면 별 궤적 장노출 연출이 열린다. */
export default function GalaxyBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const captionRef = useRef<HTMLParagraphElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = canvasRef.current;
    const context = el?.getContext("2d");
    const captionEl = captionRef.current;
    const fillEl = fillRef.current;
    const timeEl = timeRef.current;
    if (!el || !context || !captionEl || !fillEl || !timeEl) return;
    /* 아래 함수들이 null 검사 없이 쓰도록 좁힌 타입으로 다시 잡는다 */
    const canvas: HTMLCanvasElement = el;
    const ctx: CanvasRenderingContext2D = context;
    const caption = { root: captionEl, fill: fillEl, time: timeEl };

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    /* 강제 색 모드에서는 캔버스를 숨기므로(globals.css) 본문만 걷혀 빈 화면이 된다 — 연출을 열지 않는다 */
    const forced = window.matchMedia("(forced-colors: active)");
    let stars: readonly Star[] = [];
    let shots: ShootingStar[] = [];
    let raf = 0;
    let lastDraw = 0;
    let lastTick = -1;
    let width = 0;
    let height = 0;
    let lastDpr = 0;
    let clock = 0;
    let pressed: Press | null = null;
    let lastTap: Press | null = null;
    let streak = NO_STREAK;
    /* 열려 있는 동안은 유성도 탭 셈도 멈춘다 */
    let trail: StarTrailEffect | null = null;
    /* 연출이 열릴 때 날던 유성 — 연출 안에서 시간에 따라 사라진다 */
    let frozenShots: ShootingStar[] = [];

    /** view를 주면 그 크기 기준 자리에 그린다 — 연출 중에는 궤적을 만든 순간의 화면 크기 */
    function drawStars(t: number, alpha = 1, twinkle = 1, view = { w: width, h: height }) {
      for (const s of stars) {
        ctx.globalAlpha = (media.matches ? s.base : twinkleAlpha(s, t, twinkle)) * alpha;
        ctx.fillStyle = s.gold ? GOLD_COLOR : STAR_COLOR;
        ctx.beginPath();
        ctx.arc(s.nx * view.w, s.ny * view.h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawShot(shot: ShootingStar, alpha = 1) {
      if (shot.life <= 0) return;
      const progress = 1 - shot.life / shot.ttl;
      /* 처음 15% 동안 나타나고 수명에 비례해 흐려진다 */
      const fade = clamp(Math.min(progress / 0.15, 1) * (shot.life / shot.ttl), 0, 1) * alpha;
      const speed = Math.hypot(shot.vx, shot.vy);
      const tailX = shot.x - (shot.vx / speed) * shot.tail;
      const tailY = shot.y - (shot.vy / speed) * shot.tail;
      const rgb = shot.gold ? GOLD_RGB : STAR_RGB;
      const grad = ctx.createLinearGradient(shot.x, shot.y, tailX, tailY);
      grad.addColorStop(0, `rgba(${rgb}, ${0.9 * fade})`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(shot.x, shot.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
      ctx.globalAlpha = 0.85 * fade;
      ctx.fillStyle = `rgb(${rgb})`;
      ctx.beginPath();
      ctx.arc(shot.x, shot.y, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    function frame(t: number) {
      raf = requestAnimationFrame(frame);
      clock = t;
      if (trail) {
        if (trail.frame(t)) return;
        endTrail();
        if (media.matches) {
          stopLoop();
          renderStatic();
          return;
        }
      }
      /* 유성이 없으면 반짝임만 바뀐다 — 고정 주기(약 22fps)로만 다시 그려도 차이가 보이지 않는다 */
      const tick = idleTick(t);
      if (shots.length === 0 && lastDraw && tick === lastTick) return;
      lastTick = tick;
      const dt = lastDraw ? Math.min((t - lastDraw) / 1000, 0.05) : 0.016;
      lastDraw = t;
      ctx.clearRect(0, 0, width, height);
      drawStars(t);
      shots = shots.filter((s) => s.life > 0);
      for (const s of shots) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
        drawShot(s);
      }
    }

    function startLoop() {
      if (raf) return;
      lastDraw = 0;
      raf = requestAnimationFrame(frame);
    }

    function stopLoop() {
      cancelAnimationFrame(raf);
      raf = 0;
    }

    function renderStatic() {
      ctx.clearRect(0, 0, width, height);
      drawStars(0);
    }

    function startTrail(x: number, y: number) {
      const view = { w: width, h: height };
      const sky = stars.map((s) => ({ x: s.nx * width, y: s.ny * height, r: s.r, base: s.base, gold: s.gold }));
      const field = buildTrailField(sky, polePoint({ x, y }, view), view);
      frozenShots = shots.map((s) => ({ ...s }));
      shots = [];
      trail = new StarTrailEffect(
        {
          ctx,
          caption,
          captionTemplate: CAPTION.elapsed,
          /* 주소창처럼 높이가 조금 바뀌어도 연출은 이어진다 — 평소 별은 궤적이 시작된 자리에 그대로 둔다 */
          drawLive: (alpha, twinkle) => drawStars(clock, alpha, twinkle, view),
          drawShots: (sec, alpha) => {
            for (const s of frozenShots) {
              drawShot({ ...s, x: s.x + s.vx * sec, y: s.y + s.vy * sec, life: s.life - sec }, alpha);
            }
          },
        },
        field,
        view,
        media.matches,
      );
      startLoop();
    }

    function endTrail() {
      trail?.dispose();
      trail = null;
      frozenShots = [];
      streak = NO_STREAK;
      lastDraw = 0;
      lastTick = -1;
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      /* clientWidth는 스크롤바 폭을 빼므로 fixed 레이어의 실제 폭과 같다 */
      const w = document.documentElement.clientWidth;
      const h = window.innerHeight;
      if (w === width && h === height && dpr === lastDpr) return;
      width = w;
      height = h;
      lastDpr = dpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = syncStars(stars, width, height, Math.random);
      trail?.resize({ w, h });
      /* 캔버스 크기를 바꾸면 그림이 지워진다. 루프가 돌면 다음 프레임이 주기를 기다리지 않고 바로 그리게 하고,
         멈춰 있으면 여기서 그린다 — 창 크기를 끄는 동안 별이 깜빡이지 않는다 */
      if (raf) lastTick = -1;
      else renderStatic();
    }

    /* click 대신 누름·뗌을 직접 본다 — iOS Safari는 링크나 버튼이 아닌 곳의 click을 window까지 올려 주지 않는다 */
    function onPointerDown(e: PointerEvent) {
      pressed =
        e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, time: e.timeStamp } : null;
    }

    function onPointerUp(e: PointerEvent) {
      const down = pressed;
      pressed = null;
      /* 연출 중에는 유성도 셈도 없고, 연출을 끝내지도 않는다 — 빠르게 누르던 다음 탭이 곧바로 온다 */
      if (!down || !e.isPrimary || trail) return;
      const up = { x: e.clientX, y: e.clientY, time: e.timeStamp };
      if (!isTap(down, up)) return;
      const repeat = isRepeatTap(lastTap, down);
      lastTap = up;
      const kind = tapKind(e.target, up.x, up.y, repeat);
      if (kind === "sky" && !media.matches) shots = addShot(shots, makeShot(up.x, up.y, Math.random));
      streak = nextStreak(streak, kind, up.time);
      if (!streakReady(streak)) return;
      streak = NO_STREAK;
      if (!forced.matches) startTrail(up.x, up.y);
    }

    function onPointerCancel() {
      pressed = null;
    }

    /* 빈 공간을 빠르게 연타하면 브라우저가 더블·트리플 클릭으로 보고 옆 단어나 문단을 고른다.
       고르려고 누른 것이 아니니 막는다 — 글자 위의 더블클릭은 그대로 둔다 */
    function onMouseDown(e: MouseEvent) {
      if (e.button !== 0 || e.detail < 2 || trail) return;
      if (tapKind(e.target, e.clientX, e.clientY, true) === "sky") e.preventDefault();
    }

    /* 길게 누르거나 끌어서 연 링크, 키보드로 연 링크는 탭이 아니어도 click이 온다 — 그때도 셈을 처음부터 한다.
       링크·버튼의 click은 iOS Safari에서도 window까지 올라온다 */
    function onClick(e: MouseEvent) {
      if (e.target instanceof Element && e.target.closest(INTERACTIVE)) streak = NO_STREAK;
    }

    function onVisibility() {
      if (document.hidden) {
        if (trail) {
          endTrail();
          if (media.matches) renderStatic();
        }
        stopLoop();
      } else if (!media.matches) {
        startLoop();
      }
    }

    function onMediaChange() {
      shots = [];
      if (trail) endTrail();
      if (media.matches) {
        stopLoop();
        renderStatic();
      } else if (!document.hidden) {
        startLoop();
      }
    }

    resize();
    if (!media.matches && !document.hidden) startLoop();
    window.addEventListener("resize", resize);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("click", onClick, true);
    document.addEventListener("visibilitychange", onVisibility);
    media.addEventListener("change", onMediaChange);
    forced.addEventListener("change", onMediaChange);

    return () => {
      endTrail();
      stopLoop();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("click", onClick, true);
      document.removeEventListener("visibilitychange", onVisibility);
      media.removeEventListener("change", onMediaChange);
      forced.removeEventListener("change", onMediaChange);
    };
  }, []);

  return (
    <div className="galaxy" aria-hidden="true">
      <canvas ref={canvasRef} className="galaxy-canvas" />
      <p ref={captionRef} className="startrail-caption">
        <span className="startrail-caption-track">
          <span ref={fillRef} className="startrail-caption-fill" />
        </span>
        <span>
          <span className="startrail-caption-label">{CAPTION.label}</span>
          <span className="startrail-caption-sep">—</span>
          {CAPTION.settings} · <span ref={timeRef} />
        </span>
      </p>
    </div>
  );
}
