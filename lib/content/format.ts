/** "2026-12-02" → "2026.12.02" */
export function formatDate(date: string): string {
  return date.replaceAll("-", ".");
}

/** "2026-12-02" → "12.02" (연도 묶음 안에서 쓴다) */
export function formatMonthDay(date: string): string {
  return date.slice(5).replace("-", ".");
}
