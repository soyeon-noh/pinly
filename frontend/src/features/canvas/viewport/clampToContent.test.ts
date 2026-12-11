import { describe, expect, it } from 'vitest'
import { clampToContent } from './clampToContent'

const container = { width: 800, height: 600 }
const content = { x: 0, y: 0, width: 1000, height: 500 }

describe('clampToContent', () => {
  it('화면 가운데가 그림 위에 있으면 그대로 둔다', () => {
    const viewport = { x: -100, y: 50, scale: 1 }
    expect(clampToContent(viewport, container, content)).toEqual(viewport)
  })

  it('오른쪽으로 너무 밀면 그림 왼쪽 끝이 가운데에서 멈춘다', () => {
    expect(clampToContent({ x: 5000, y: 0, scale: 1 }, container, content)).toEqual({ x: 400, y: 0, scale: 1 })
  })

  it('왼쪽·위로 너무 밀면 그림 오른쪽·아래 끝이 가운데에서 멈춘다', () => {
    // 가운데(400, 300) = 그림 끝(1000×0.5, 500×0.5) + offset
    expect(clampToContent({ x: -5000, y: -5000, scale: 0.5 }, container, content)).toEqual({
      x: 400 - 500,
      y: 300 - 250,
      scale: 0.5,
    })
  })

  it('그림이 판 밖(음수 좌표)까지 있으면 그만큼 더 갈 수 있다', () => {
    const wide = { x: -400, y: 0, width: 1400, height: 500 }
    expect(clampToContent({ x: 5000, y: 0, scale: 1 }, container, wide).x).toBe(800)
  })
})
