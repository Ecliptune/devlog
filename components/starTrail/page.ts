import { exposureMinutes, formatElapsed, type TrailState } from "@/lib/starTrail/timeline";

/** 하늘을 올려다보는 동안 걷어 낼 페이지 내용 — 배경(div.galaxy)은 body의 다른 자식이라 남는다 */
const PAGE_SELECTOR = "body > .skip-link, body > .site-header, body > main, body > .site-footer";

function round3(v: number): string {
  return String(Math.round(v * 1000) / 1000);
}

function clearOpacity(el: HTMLElement): void {
  el.style.removeProperty("opacity");
  if (el.getAttribute("style") === "") el.removeAttribute("style");
}

/** 본문을 걷어 내고 되돌린다. 투명도는 요소마다 인라인으로 준다 — <html>의 상속 변수로 주면 매 프레임
    문서 전체 스타일을 다시 계산한다. 누르기 막기와 다 걷힌 뒤 숨기기는 globals.css의 html[data-startrail] */
export class PageVeil {
  /** 붙잡은 요소와 원래 inert 값 */
  private readonly held = new Map<HTMLElement, boolean>();
  private readonly focused: Element | null;
  private last = "";

  constructor() {
    this.focused = document.activeElement;
    document.documentElement.dataset.startrail = "on";
    this.capture();
  }

  /** 뒤로 가기로 새로 그려진 본문도 붙잡는다. 새로 잡은 것이 있으면 true */
  private capture(): boolean {
    let added = false;
    /* 보이지 않는 동안 실수로 누르거나 포커스가 들어가지 않게 한다 */
    for (const el of document.querySelectorAll<HTMLElement>(PAGE_SELECTOR)) {
      if (this.held.has(el)) continue;
      this.held.set(el, el.inert);
      el.inert = true;
      added = true;
    }
    return added;
  }

  apply(s: TrailState): void {
    const added = this.capture();
    const page = round3(s.page);
    const header = round3(s.header);
    const key = `${page},${header}`;
    if (key === this.last && !added) return;
    this.last = key;
    for (const el of this.held.keys()) el.style.opacity = el.classList.contains("site-header") ? header : page;
    /* 다 걷히면 그리지도 않는다 */
    document.documentElement.dataset.startrail = page === "0" && header === "0" ? "hidden" : "on";
  }

  restore(): void {
    delete document.documentElement.dataset.startrail;
    for (const [el, inert] of this.held) {
      el.inert = inert;
      clearOpacity(el);
    }
    const active = document.activeElement;
    if (
      this.focused instanceof HTMLElement &&
      this.focused !== document.body &&
      this.focused.isConnected &&
      (!active || active === document.body)
    ) {
      this.focused.focus({ preventScroll: true });
    }
  }
}

export type CaptionElements = {
  readonly root: HTMLElement;
  readonly fill: HTMLElement;
  readonly time: HTMLElement;
};

/** 왼쪽 아래 사진 캡션 — 노출 시간이 하늘이 돈 만큼 흐른다 */
export class TrailCaption {
  private opacity = "";
  private text = "";
  private fill = "";
  private readonly el: CaptionElements;
  private readonly template: string;

  constructor(el: CaptionElements, template: string) {
    this.el = el;
    this.template = template;
  }

  apply(s: TrailState): void {
    const opacity = round3(s.caption);
    if (opacity !== this.opacity) {
      this.opacity = opacity;
      this.el.root.style.opacity = opacity;
      this.el.root.style.visibility = s.caption > 0 ? "visible" : "hidden";
    }
    /* 하늘은 다 돈 뒤에도 계속 돌지만 막대는 6시간 노출이 찬 데서 멈춘다 */
    const fill = `scaleX(${round3(Math.min(1, s.sweep))})`;
    if (fill !== this.fill) {
      this.fill = fill;
      this.el.fill.style.transform = fill;
    }
    const text = formatElapsed(this.template, exposureMinutes(s.sweep));
    if (text !== this.text) {
      this.text = text;
      this.el.time.textContent = text;
    }
  }

  hide(): void {
    this.el.root.style.removeProperty("opacity");
    this.el.root.style.removeProperty("visibility");
    this.el.fill.style.removeProperty("transform");
  }
}
