import { describe, expect, it } from 'vitest'
import { drawingsInRect, drawingTouchesRect, rectFromPoints } from './marquee'
import { finalizeStroke } from './stroke'
import type { CanvasElement, DrawingElement } from './types'

const line = (points: number[], id = 'l', strokeWidth = 2) =>
  finalizeStroke(points, { stroke: '#000', strokeWidth }, id)!

describe('rectFromPoints', () => {
  it('어느 방향으로 끌어도 같은 사각형이다', () => {
    expect(rectFromPoints({ x: 10, y: 50 }, { x: 0, y: 20 })).toEqual({ x: 0, y: 20, width: 10, height: 30 })
  })
})

describe('drawingTouchesRect', () => {
  const rect = { x: 100, y: 100, width: 50, height: 50 }

  it('선이 사각형을 가로지르면 끝점이 밖에 있어도 걸친다', () => {
    expect(drawingTouchesRect(line([0, 125, 300, 125]), rect)).toBe(true)
  })

  it('선의 바운딩 박스만 겹치고 선 자체는 비켜 가면 걸치지 않는다', () => {
    // ㄱ 자 선: 사각형의 왼쪽 위를 돌아간다
    expect(drawingTouchesRect(line([0, 90, 160, 90, 160, 300]), rect)).toBe(false)
  })

  it('선 굵기만큼은 걸친 것으로 본다', () => {
    expect(drawingTouchesRect(line([0, 96, 300, 96], 'l', 10), rect)).toBe(true)
    expect(drawingTouchesRect(line([0, 96, 300, 96], 'l', 2), rect)).toBe(false)
  })

  it('점 하나짜리 선은 안에 있을 때만 걸친다', () => {
    expect(drawingTouchesRect(line([120, 120, 120, 120]), rect)).toBe(true)
    expect(drawingTouchesRect(line([10, 10, 10, 10]), rect)).toBe(false)
  })

  it('회전·배율을 반영한다', () => {
    // 원점에서 오른쪽으로 뻗은 선을 90도 돌리면 아래로 뻗는다
    const rotated: DrawingElement = { ...line([0, 0, 200, 0]), x: 125, y: 0, rotation: 90 }
    expect(drawingTouchesRect(rotated, rect)).toBe(true)
    const shrunk: DrawingElement = { ...line([0, 0, 200, 0]), x: 0, y: 125, scaleX: 0.25 }
    expect(drawingTouchesRect(shrunk, rect)).toBe(false)
  })
})

describe('drawingsInRect', () => {
  it('선만 고르고 이미지는 범위에 있어도 고르지 않는다', () => {
    // given
    const image = {
      type: 'image', id: 'img', x: 0, y: 0, width: 500, height: 500, s3Key: 'k', naturalWidth: 500,
      naturalHeight: 500, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, locked: false,
    } as CanvasElement
    const elements = [image, line([0, 10, 50, 10], 'a'), line([400, 400, 450, 450], 'b')]

    // then
    expect(drawingsInRect(elements, { x: 0, y: 0, width: 100, height: 100 })).toEqual(['a'])
  })
})
