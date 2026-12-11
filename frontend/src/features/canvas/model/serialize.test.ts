import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  InvalidDocumentError,
  isEditableDocument,
  MAX_DOCUMENT_BYTES,
  parseDocument,
  serializeDocument,
} from './serialize'
import { finalizeStroke } from './stroke'
import { createEmptyDocument } from './types'

describe('serializeDocument / parseDocument', () => {
  afterEach(() => vi.restoreAllMocks())

  it('직렬화했다가 다시 읽으면 같은 문서다', () => {
    // given
    const document = createEmptyDocument()
    document.elements.push(finalizeStroke([0, 0, 10, 10], { stroke: '#000', strokeWidth: 4 }, 'a')!)

    // when
    const restored = parseDocument(JSON.parse(serializeDocument(document)))

    // then
    expect(restored).toEqual(document)
  })

  it('1 MB 를 넘으면 경고하고, 넘지 않으면 조용하다', () => {
    // given
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const document = createEmptyDocument()

    // when / then
    serializeDocument(document)
    expect(warn).not.toHaveBeenCalled()

    document.stage.background = 'x'.repeat(MAX_DOCUMENT_BYTES)
    serializeDocument(document)
    expect(warn).toHaveBeenCalledOnce()
  })

  it.each([
    ['객체가 아닌 값', 'nope'],
    ['버전 없음', { stage: { width: 1, height: 1 }, elements: [] }],
    ['stage 없음', { schemaVersion: 1, elements: [] }],
    ['elements 가 배열이 아님', { schemaVersion: 1, stage: { width: 1, height: 1 }, elements: {} }],
  ])('%s 은 InvalidDocumentError', (_name, value) => {
    expect(() => parseDocument(value)).toThrow(InvalidDocumentError)
  })

  it('모르는 버전도 읽을 수는 있지만 편집할 수는 없다', () => {
    // given
    const document = parseDocument({ ...createEmptyDocument(), schemaVersion: 99 })

    // then
    expect(isEditableDocument(document)).toBe(false)
    expect(isEditableDocument(createEmptyDocument())).toBe(true)
  })
})
