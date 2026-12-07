// 한국어 묵독은 공백 제외 분당 약 500자, 영어는 분당 약 230단어로 잡는다.
const CJK_PER_MINUTE = 500;
const WORDS_PER_MINUTE = 230;

const CJK = /[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu;
const WORD = /[A-Za-z0-9]+(?:['’_.-][A-Za-z0-9]+)*/g;

export function readingMinutes(text: string): number {
  const cjk = text.match(CJK)?.length ?? 0;
  const words = text.match(WORD)?.length ?? 0;
  const minutes = cjk / CJK_PER_MINUTE + words / WORDS_PER_MINUTE;
  return Math.max(1, Math.ceil(minutes));
}
