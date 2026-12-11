import { describe, expect, it } from 'vitest'
import { documentBounds, elementBounds } from './bounds'
import { addImageToDocument } from './images'
import { finalizeStroke } from './stroke'
import { createEmptyDocument, type ImageElement } from './types'

describe('elementBounds', () => {
  it('이미지는 위치와 표시 크기', () => {
    // given
    const [image] = addImageToDocument(createEmptyDocument(), { s3Key: 'k', naturalWidth: 300, naturalHeight: 200 }, { x: 0, y: 0 }).elements

    // then
    expect(elementBounds(image)).toEqual({ x: 0, y: 0, width: 300, height: 200 })
  })

  it('회전한 이미지는 돌아간 모서리를 감싼다', () => {
    // given
    const [image] = addImageToDocument(createEmptyDocument(), { s3Key: 'k', naturalWidth: 300, naturalHeight: 200 }, { x: 0, y: 0 }).elements
    const rotated: ImageElement = { ...(image as ImageElement), rotation: 90 }

    // then — 원점을 기준으로 시계 방향 90도: x 는 -200~0, y 는 0~300
    const bounds = elementBounds(rotated)!
    expect(bounds.x).toBeCloseTo(-200)
    expect(bounds.y).toBeCloseTo(0)
    expect(bounds.width).toBeCloseTo(200)
    expect(bounds.height).toBeCloseTo(300)
  })

  it('선은 점들과 선 굵기의 절반까지', () => {
    // given
    const line = finalizeStroke([10, 20, 110, 70], { stroke: '#000', strokeWidth: 4 }, 'l')!

    // then
    expect(elementBounds(line)).toEqual({ x: 8, y: 18, width: 104, height: 54 })
  })
})

describe('documentBounds', () => {
  it('요소가 판 안에만 있으면 아트보드와 같다', () => {
    expect(documentBounds(createEmptyDocument())).toEqual({ x: 0, y: 0, width: 1920, height: 1080 })
  })

  it('판 밖의 선·이미지까지 넓힌다', () => {
    // given
    const document = createEmptyDocument()
    document.elements.push(finalizeStroke([-500, -100, -400, -50], { stroke: '#000', strokeWidth: 2 }, 'l')!)

    // then
    expect(documentBounds(document)).toEqual({ x: -501, y: -101, width: 2421, height: 1181 })
  })
})
