const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/**
 * 핀·답글 시각 표시 (시안: "방금", "3시간 전", "3일 전").
 * 1주가 지나면 날짜로 보여준다. 올해면 "12월 3일", 아니면 "2025년 12월 3일".
 */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const at = new Date(iso)
  const diff = now.getTime() - at.getTime()
  if (diff < MINUTE) return '방금'
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}분 전`
  if (diff < DAY) return `${Math.floor(diff / HOUR)}시간 전`
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)}일 전`
  const date = `${at.getMonth() + 1}월 ${at.getDate()}일`
  return at.getFullYear() === now.getFullYear() ? date : `${at.getFullYear()}년 ${date}`
}
