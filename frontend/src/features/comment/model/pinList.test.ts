import { describe, expect, it } from 'vitest'
import { visiblePins } from './pinList'
import type { Pin } from './types'

const pin = (number: number, patch: Partial<Pin> = {}): Pin => ({
  id: `pin-${number}`,
  canvasId: 'canvas',
  number,
  authorId: 'user',
  body: `핀 ${number}`,
  posX: 0,
  posY: 0,
  resolved: false,
  unread: false,
  createdAt: `2026-12-0${number}T00:00:00.000Z`,
  updatedAt: `2026-12-0${number}T00:00:00.000Z`,
  replies: [],
  ...patch,
})

const numbers = (pins: Pin[]) => pins.map(({ number }) => number)

describe('visiblePins', () => {
  const pins = [
    pin(1, { resolved: true }),
    pin(2, { unread: true, body: '나무 톤 다운' }),
    pin(3, {
      replies: [
        { id: 'r', parentId: 'pin-3', authorId: 'user', body: '채색 수정할게요', createdAt: '', updatedAt: '' },
      ],
    }),
  ]

  it('필터가 없으면 전부 최신순으로', () => {
    expect(numbers(visiblePins(pins, { query: '', filter: null }))).toEqual([3, 2, 1])
  })

  it('안 읽음·미해결·해결됨으로 거른다', () => {
    expect(numbers(visiblePins(pins, { query: '', filter: 'unread' }))).toEqual([2])
    expect(numbers(visiblePins(pins, { query: '', filter: 'unresolved' }))).toEqual([3, 2])
    expect(numbers(visiblePins(pins, { query: '', filter: 'resolved' }))).toEqual([1])
  })

  it('검색어는 핀 본문과 답글에서 찾는다', () => {
    expect(numbers(visiblePins(pins, { query: '톤', filter: null }))).toEqual([2])
    expect(numbers(visiblePins(pins, { query: ' 채색 ', filter: null }))).toEqual([3])
    expect(visiblePins(pins, { query: '없는 말', filter: null })).toEqual([])
  })

  it('검색과 필터를 함께 건다', () => {
    expect(visiblePins(pins, { query: '톤', filter: 'resolved' })).toEqual([])
  })
})
