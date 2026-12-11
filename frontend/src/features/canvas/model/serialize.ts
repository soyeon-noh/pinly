import { CURRENT_SCHEMA_VERSION, type CanvasDocument } from './types'

/** 계획 §3-6: 넘는 사례가 실제로 나오면 그때 변경분 전송을 설계한다 */
export const MAX_DOCUMENT_BYTES = 1024 * 1024

/** 저장된 값이 캔버스 문서 모양이 아니다 */
export class InvalidDocumentError extends Error {
  constructor(reason: string) {
    super(`캔버스 문서가 올바르지 않습니다: ${reason}`)
    this.name = 'InvalidDocumentError'
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * 서버에서 받은 값의 뼈대를 확인한다. 요소 내부 필드는 버전마다 다를 수 있어 보지 않는다 —
 * 모르는 버전도 읽기 전용으로는 열어야 하기 때문이다.
 */
export function parseDocument(value: unknown): CanvasDocument {
  if (!isRecord(value)) throw new InvalidDocumentError('객체가 아닙니다')
  if (!Number.isInteger(value.schemaVersion)) throw new InvalidDocumentError('schemaVersion 이 없습니다')
  const { stage, elements } = value
  if (!isRecord(stage) || typeof stage.width !== 'number' || typeof stage.height !== 'number') {
    throw new InvalidDocumentError('stage 크기가 없습니다')
  }
  if (!Array.isArray(elements)) throw new InvalidDocumentError('elements 가 배열이 아닙니다')
  return value as unknown as CanvasDocument
}

/** 이 앱이 고칠 수 있는 버전인가. 아니면 저장하면 모르는 필드를 망가뜨릴 수 있어 읽기 전용으로 연다 */
export const isEditableDocument = (document: CanvasDocument) =>
  document.schemaVersion === CURRENT_SCHEMA_VERSION

/** 저장용 JSON. 1 MB 를 넘으면 경고한다 */
export function serializeDocument(document: CanvasDocument) {
  const json = JSON.stringify(document)
  const bytes = new TextEncoder().encode(json).length
  if (bytes > MAX_DOCUMENT_BYTES) {
    console.warn(`[pinly] 캔버스 문서가 1 MB 를 넘었습니다: ${bytes} bytes, 요소 ${document.elements.length}개`)
  }
  return json
}
