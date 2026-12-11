import type { TrailField, Viewport } from "@/lib/starTrail/field";
import { exitTime, trailEnd, trailState, type TrailState } from "@/lib/starTrail/timeline";
import { PageVeil, TrailCaption, type CaptionElements } from "./page";
import { makeTrailLight, paintTrailFrame, primeTrailPipelines, type TrailLight } from "./renderer";

/** 페이지를 움직이거나 다른 곳으로 가려는 키 — 연출을 일찍 끝내는 신호다 */
const EXIT_KEYS = new Set(["Escape", "PageDown", "PageUp", " ", "ArrowDown", "ArrowUp", "Home", "End"]);
/** 이만큼 끌어야 스크롤 의도로 본다 — 마지막 탭의 손떨림으로 끝나지 않게 */
const TOUCH_SLOP_PX = 10;
/** 스크롤바를 끌어 이만큼 움직이면 나간다 */
const SCROLL_SLOP_PX = 8;
/** 휴대폰 주소창이 접히고 펴지는 정도의 높이 변화는 연출을 끊지 않는다 */
const RESIZE_SLOP_PX = 120;

export type TrailHost = {
  readonly ctx: CanvasRenderingContext2D;
  readonly caption: CaptionElements;
  /** 노출 시간 문구 — {h}·{m}을 채운다 */
  readonly captionTemplate: string;
  readonly drawLive: (alpha: number, twinkle: number) => void;
  /** 연출이 시작된 뒤 elapsed초 지난 자리에 날던 유성을 alpha 배율로 그린다 */
  readonly drawShots: (elapsed: number, alpha: number) => void;
};

/** 캔버스에 그릴 값이 지난 프레임과 같으면 다시 그리지 않는다(동작 줄이기의 정지 사진) */
function paintKey(s: TrailState): string {
  return [s.sweep, s.field, s.faint, s.glow, s.vignette, s.live, s.drift, s.dissolve, s.falloff, s.tint, s.gain, s.boost, s.shots]
    .map((v) => v.toFixed(4))
    .join();
}

/** 30초 안에 빈 공간을 10번 누르면 열리는 별 궤적 장노출 한 번. 시간은 첫 프레임부터 재고, 상태는 경과 시간만으로 정해진다 */
export class StarTrailEffect {
  private startedAt: number | null = null;
  private exitAt: number | null = null;
  private exitWanted = false;
  private touch: { x: number; y: number } | null = null;
  private readonly scrollY = window.scrollY;
  private light: TrailLight;
  private painted = "";
  private readonly veil = new PageVeil();
  private readonly caption: TrailCaption;
  private readonly listeners: readonly (readonly [string, EventListener, AddEventListenerOptions])[];
  private readonly host: TrailHost;
  private readonly field: TrailField;
  private view: Viewport;
  private readonly reduced: boolean;

  constructor(host: TrailHost, field: TrailField, view: Viewport, reduced: boolean) {
    this.host = host;
    this.field = field;
    this.view = view;
    this.reduced = reduced;
    this.light = makeTrailLight(host.ctx, view);
    this.caption = new TrailCaption(host.caption, host.captionTemplate);
    /* 다른 코드가 preventDefault하는 입력도 보도록 capture·passive로 듣고, 막지 않는다 */
    const opts = { capture: true, passive: true };
    this.listeners = [
      ["keydown", ((e: KeyboardEvent) => {
        if (EXIT_KEYS.has(e.key)) this.requestExit();
      }) as EventListener, opts],
      /* 연출 중에는 페이지가 inert라 Tab이 갈 곳이 없어 브라우저 주소창으로 빠진다. 이동은 막고 나가기만 한다 —
         돌아온 페이지에서 원래 포커스부터 다시 Tab을 누르면 된다 */
      ["keydown", ((e: KeyboardEvent) => {
        if (e.key !== "Tab") return;
        e.preventDefault();
        this.requestExit();
      }) as EventListener, { capture: true }],
      ["wheel", () => this.requestExit(), opts],
      ["touchstart", ((e: TouchEvent) => {
        const t = e.touches[0];
        this.touch = t ? { x: t.clientX, y: t.clientY } : null;
      }) as EventListener, opts],
      ["touchmove", ((e: TouchEvent) => {
        const t = e.touches[0];
        if (t && this.touch && Math.hypot(t.clientX - this.touch.x, t.clientY - this.touch.y) > TOUCH_SLOP_PX) {
          this.requestExit();
        }
      }) as EventListener, opts],
      ["scroll", () => {
        if (Math.abs(window.scrollY - this.scrollY) > SCROLL_SLOP_PX) this.requestExit();
      }, opts],
      /* 뒤로 가기로 다른 페이지가 들어오면 그 페이지도 곧 보이게 한다 */
      ["popstate", () => this.requestExit(), opts],
    ];
    for (const [type, fn, o] of this.listeners) window.addEventListener(type, fn, o);
  }

  /** 다음 프레임에서 지금 상태로 멈추고 짧게 돌아간다. 탭은 여기 오지 않는다 — 연출 중 탭은 무시한다 */
  requestExit(): void {
    this.exitWanted = true;
  }

  /** 한 프레임을 그린다. 끝났으면 false — 호출한 쪽이 dispose하고 평소 하늘로 돌아간다 */
  frame(now: number): boolean {
    const first = this.startedAt === null;
    this.startedAt ??= now;
    const t = (now - this.startedAt) / 1000;
    if (this.exitWanted) {
      this.exitWanted = false;
      this.exitAt = exitTime(this.exitAt, t, this.reduced);
    }
    if (t >= trailEnd(this.exitAt, this.reduced)) return false;
    const state = trailState(t, this.exitAt, this.reduced);
    this.veil.apply(state);
    this.caption.apply(state);
    /* 반짝이는 평소 별이 보이는 동안은 시간마다 달라 늘 그린다 */
    const key = paintKey(state);
    const animated = !this.reduced && (state.twinkle > 0 || state.live > 0.001);
    if (!animated && key === this.painted) return true;
    this.painted = key;
    const paint = {
      field: this.field,
      state,
      view: this.view,
      light: this.light,
      drawLive: this.host.drawLive,
      drawShots: (alpha: number) => this.host.drawShots(t, alpha),
    };
    paintTrailFrame(this.host.ctx, paint);
    if (first) {
      primeTrailPipelines(this.host.ctx, paint);
      /* 예열로 덧그린 것이 남지 않게 다음 프레임은 꼭 다시 그린다 */
      this.painted = "";
    }
    return true;
  }

  /** 캔버스 크기가 바뀌면 빛을 다시 만든다. 폭이 바뀌거나 높이가 크게 바뀌면 사진 구도가 깨지므로 끝낸다 */
  resize(view: Viewport): void {
    if (view.w !== this.view.w || Math.abs(view.h - this.view.h) >= RESIZE_SLOP_PX) this.requestExit();
    this.view = view;
    this.light = makeTrailLight(this.host.ctx, view);
    this.painted = "";
  }

  dispose(): void {
    for (const [type, fn, o] of this.listeners) window.removeEventListener(type, fn, o);
    this.veil.restore();
    this.caption.hide();
  }
}
