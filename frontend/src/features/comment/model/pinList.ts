import type { Pin } from './types'

/** 패널 필터 (시안 우측 패널 7. 필터 열림). 한 번에 하나만 고른다 */
export type PinFilter = 'unread' | 'unresolved' | 'resolved'

export const PIN_FILTER_LABEL: Record<PinFilter, string> = {
  unread: '안 읽음',
  unresolved: '미해결',
  resolved: '해결됨',
}

const matchesFilter = (pin: Pin, filter: PinFilter | null) => {
  if (filter === 'unread') return pin.unread
  if (filter === 'unresolved') return !pin.resolved
  if (filter === 'resolved') return pin.resolved
  return true
}

/** 핀 본문이나 답글에 검색어가 들어 있는가. 대소문자는 가리지 않는다 */
const matchesQuery = (pin: Pin, query: string) => {
  const needle = query.trim().toLocaleLowerCase()
  if (!needle) return true
  return [pin.body, ...pin.replies.map((reply) => reply.body)].some((text) =>
    text.toLocaleLowerCase().includes(needle),
  )
}

/** 패널에 보일 핀. 최신순 (시안 우측 패널 1. 기본 · 최신순) */
export function visiblePins(pins: Pin[], { query, filter }: { query: string; filter: PinFilter | null }) {
  return pins
    .filter((pin) => matchesFilter(pin, filter) && matchesQuery(pin, query))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.number - a.number)
}
