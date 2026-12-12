import { describe, expect, it } from 'vitest'
import { cardPosition, toScreen } from './placement'

const container = { width: 800, height: 600 }
const card = { width: 300, height: 160 }

describe('toScreen', () => {
  it('뷰포트 이동과 배율을 반영한다', () => {
    expect(toScreen({ x: 100, y: 50 }, { x: 10, y: 20, scale: 2 })).toEqual({ x: 210, y: 120 })
  })
})

describe('cardPosition', () => {
  it('핀 오른쪽에 간격을 두고 핀 윗변에 맞춘다', () => {
    // 핀 끝 (100, 200) → 핀 상자 (80, 161.67)~(120, 201.67)
    const position = cardPosition({ x: 100, y: 200 }, card, 8, container)
    expect(position.x).toBe(128)
    expect(position.y).toBeCloseTo(161.67)
  })

  it('오른쪽에 자리가 없으면 왼쪽으로 뒤집는다', () => {
    expect(cardPosition({ x: 700, y: 200 }, card, 8, container).x).toBe(700 - 20 - 8 - 300)
  })

  it('양쪽 다 모자라면 오른쪽에 둔다', () => {
    expect(cardPosition({ x: 200, y: 200 }, card, 8, { width: 400, height: 600 }).x).toBe(228)
  })

  it('위아래는 캔버스 안으로 당긴다', () => {
    expect(cardPosition({ x: 100, y: 10 }, card, 8, container).y).toBe(8)
    expect(cardPosition({ x: 100, y: 590 }, card, 8, container).y).toBe(600 - 8 - 160)
  })
})
