import { describe, expect, it } from 'vitest'
import {
  addImageToDocument,
  checkImageFile,
  checkImageSize,
  findArtwork,
  isTransformable,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_SIDE,
  UNSUPPORTED_IMAGE_MESSAGE,
} from './images'
import { finalizeStroke } from './stroke'
import { createEmptyDocument } from './types'

const image = (naturalWidth: number, naturalHeight: number, s3Key = 'k') => ({
  s3Key,
  naturalWidth,
  naturalHeight,
})
const center = { x: 0, y: 0 }

describe('checkImageFile / checkImageSize', () => {
  it('PNG·JPG 만 받는다', () => {
    expect(checkImageFile({ type: 'image/png', size: 1 })).toBeNull()
    expect(checkImageFile({ type: 'image/jpeg', size: 1 })).toBeNull()
    expect(checkImageFile({ type: 'image/webp', size: 1 })).toBe(UNSUPPORTED_IMAGE_MESSAGE)
    expect(checkImageFile({ type: 'application/pdf', size: 1 })).toBe(UNSUPPORTED_IMAGE_MESSAGE)
  })

  it('20MB 까지 받는다', () => {
    expect(checkImageFile({ type: 'image/png', size: MAX_IMAGE_BYTES })).toBeNull()
    expect(checkImageFile({ type: 'image/png', size: MAX_IMAGE_BYTES + 1 })).toBe(UNSUPPORTED_IMAGE_MESSAGE)
  })

  it(`한 변이 ${MAX_IMAGE_SIDE}px 를 넘으면 거부한다`, () => {
    expect(checkImageSize({ width: MAX_IMAGE_SIDE, height: 800 })).toBeNull()
    expect(checkImageSize({ width: 800, height: MAX_IMAGE_SIDE + 1 })).toMatch(/800×16385px/)
  })
})

describe('addImageToDocument', () => {
  it('첫 이미지는 원고다 — 아트보드를 원고 크기로 맞추고 (0, 0)·배율 1 에 둔다', () => {
    // when
    const document = addImageToDocument(createEmptyDocument(), image(1200, 3400), { x: 500, y: 500 }, 'a')

    // then
    expect(document.stage).toMatchObject({ width: 1200, height: 3400 })
    expect(document.elements).toEqual([
      expect.objectContaining({ id: 'a', type: 'image', x: 0, y: 0, width: 1200, height: 3400, scaleX: 1 }),
    ])
  })

  it('원고 전에 그린 선이 있어도 원고는 맨 뒤(배열 처음)에 들어간다', () => {
    // given
    const document = createEmptyDocument()
    document.elements.push(finalizeStroke([0, 0, 10, 10], { stroke: '#000', strokeWidth: 4 }, 'line')!)

    // when
    const next = addImageToDocument(document, image(100, 100), center, 'a')

    // then
    expect(next.elements.map((element) => element.id)).toEqual(['a', 'line'])
  })

  it('두 번째 이미지는 참고 자료 — 판 크기는 그대로, 가운데에 두고 원고 너비의 30% 이내로 줄인다', () => {
    // given
    const withArtwork = addImageToDocument(createEmptyDocument(), image(1000, 2000), center, 'a')

    // when
    const next = addImageToDocument(withArtwork, image(2000, 1000), { x: 300, y: 700 }, 'b')

    // then — 원고 너비 1000 의 30% = 300, 배율 300/2000 = 0.15
    expect(next.stage).toMatchObject({ width: 1000, height: 2000 })
    expect(next.elements[1]).toMatchObject({
      id: 'b',
      naturalWidth: 2000,
      width: 300,
      height: 150,
      x: 150,
      y: 625,
    })
    expect(findArtwork(next)?.id).toBe('a')
  })

  it('작은 참고 이미지는 키우지 않고, 선보다 앞(배열 뒤)이 아니라 마지막 이미지 뒤에 들어간다', () => {
    // given
    const document = addImageToDocument(createEmptyDocument(), image(1000, 1000), center, 'a')
    document.elements.push(finalizeStroke([0, 0, 10, 10], { stroke: '#000', strokeWidth: 4 }, 'line')!)

    // when
    const next = addImageToDocument(document, image(100, 50), center, 'b')

    // then
    expect(next.elements.map((element) => element.id)).toEqual(['a', 'b', 'line'])
    expect(next.elements[1]).toMatchObject({ width: 100, height: 50 })
  })
})

describe('isTransformable', () => {
  it('원고는 옮기거나 크기를 바꿀 수 없고, 참고 이미지·선은 바꿀 수 있다', () => {
    // given
    let document = addImageToDocument(createEmptyDocument(), image(1000, 1000), center, 'artwork')
    document = addImageToDocument(document, image(100, 50), center, 'reference')
    const line = finalizeStroke([0, 0, 10, 10], { stroke: '#000', strokeWidth: 4 }, 'line')!
    document = { ...document, elements: [...document.elements, line] }
    const [artwork, reference] = document.elements

    // then
    expect(isTransformable(document, artwork)).toBe(false)
    expect(isTransformable(document, reference)).toBe(true)
    expect(isTransformable(document, line)).toBe(true)
    expect(isTransformable(document, { ...line, locked: true })).toBe(false)
  })
})
