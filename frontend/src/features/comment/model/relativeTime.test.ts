import { describe, expect, it } from 'vitest'
import { relativeTime } from './relativeTime'

const now = new Date('2026-12-12T12:00:00')
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString()

describe('relativeTime', () => {
  it('1분이 안 됐으면 "방금"', () => {
    expect(relativeTime(ago(30_000), now)).toBe('방금')
  })

  it('분·시간·일 단위로 내림한다', () => {
    expect(relativeTime(ago(5 * 60_000 + 59_000), now)).toBe('5분 전')
    expect(relativeTime(ago(3 * 3_600_000), now)).toBe('3시간 전')
    expect(relativeTime(ago(3 * 86_400_000), now)).toBe('3일 전')
  })

  it('1주가 지나면 날짜, 해가 다르면 연도까지 보여준다', () => {
    expect(relativeTime(new Date('2026-12-03T09:00:00').toISOString(), now)).toBe('12월 3일')
    expect(relativeTime(new Date('2025-11-20T09:00:00').toISOString(), now)).toBe('2025년 11월 20일')
  })
})
