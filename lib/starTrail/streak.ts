/** 별 궤적 연출을 여는 빈 공간 탭 수 */
export const TRIGGER_CLICKS = 10;
/** 이 시간 안에 TRIGGER_CLICKS번을 눌러야 열린다 — 읽다가 띄엄띄엄 누른 탭이 쌓여 열리지 않게 한다 */
export const TRIGGER_WINDOW_MS = 30_000;

/** 최근 TRIGGER_WINDOW_MS 안의 빈 공간 탭 시각(오래된 것부터, 많아야 TRIGGER_CLICKS개) */
export type Streak = readonly number[];

export const NO_STREAK: Streak = [];

/** 탭 하나가 누른 것. sky: 유성이 떨어지는 빈 공간 · interactive: 링크·버튼 · other: 글자·그림·코드 */
export type TapKind = "sky" | "interactive" | "other";

/** 누른 자리에 대해 화면에서 알아낸 것 */
export type TapFacts = {
  /** 링크·버튼처럼 눌러서 쓰는 것 안인지 */
  readonly interactive: boolean;
  /** 그림·코드·표 안인지 */
  readonly occupied: boolean;
  readonly selectionCollapsed: boolean;
  /** 같은 자리를 빠르게 다시 누른 탭인지 — 그때 브라우저가 고른 단어는 누른 사람이 고른 것이 아니다 */
  readonly repeat: boolean;
  readonly onScrollbar: boolean;
  readonly overText: boolean;
};

/** 탭이 무엇을 눌렀는지. 글을 끌어서 골랐거나 길게 눌러 고른 직후는 빈 공간으로 보지 않는다 */
export function classifyTap(f: TapFacts): TapKind {
  if (f.interactive) return "interactive";
  if (f.occupied || (!f.selectionCollapsed && !f.repeat) || f.onScrollbar || f.overText) return "other";
  return "sky";
}

/** 탭 하나를 더한다. 창 밖으로 밀려난 탭은 빠진다 */
export function countClick(streak: Streak, now: number): Streak {
  return [...streak.filter((t) => now - t <= TRIGGER_WINDOW_MS), now].slice(-TRIGGER_CLICKS);
}

/** 창 안에 TRIGGER_CLICKS번이 모였는지 */
export function streakReady(streak: Streak): boolean {
  return streak.length >= TRIGGER_CLICKS;
}

/** 탭 하나를 반영한 최근 탭. 빈 공간만 세고, 링크·버튼을 누르면 처음부터 다시 센다 — 링크가 시작한
    부드러운 스크롤 중에 마지막 탭이 들어오면 연출이 그 스크롤을 나가기로 읽는다 */
export function nextStreak(streak: Streak, kind: TapKind, now: number): Streak {
  if (kind === "interactive") return NO_STREAK;
  return kind === "sky" ? countClick(streak, now) : streak;
}
