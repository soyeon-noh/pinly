import {
  ConflictError,
  createJsonStore,
  isoNow,
  newId,
  NotFoundError,
  type MockRepositoryOptions,
} from '../../../shared/api'
import { createEmptyDocument, DEFAULT_STAGE, type CanvasDocument } from '../model/types'
import type { CanvasRecord, CanvasRepository } from './canvasRepository'

export const DEMO_PROJECT_ID = 'demo'
export const SECOND_PROJECT_ID = 'second'
export const DEMO_CANVAS_ID = 'demo'
/** 원고가 있는 캔버스. 업로드(Phase 5) 전에는 이미지가 그려지지 않고 흰 아트보드만 보인다 */
export const SAMPLE_CANVAS_ID = 'sample'
export const SAMPLE_ROUND_1_CANVAS_ID = 'sample-round-1'
export const SECOND_PROJECT_CANVAS_ID = 'second-log-1'
/** 프로젝트 마스터(다른 사람)가 만든 로그의 캔버스 */
export const CHARACTER_SHEET_CANVAS_ID = 'character-sheet'

const STORAGE_KEY = 'pinly:mock:canvases'
const SEED_UPDATED_AT = '2026-01-01T00:00:00.000Z'

type CanvasTable = Record<string, CanvasRecord>

const documentWithArtwork = (): CanvasDocument => ({
  ...createEmptyDocument(),
  elements: [
    {
      type: 'image',
      id: 'sample-artwork',
      s3Key: 'demo/sample-artwork.png',
      naturalWidth: DEFAULT_STAGE.width,
      naturalHeight: DEFAULT_STAGE.height,
      width: DEFAULT_STAGE.width,
      height: DEFAULT_STAGE.height,
      x: 0,
      y: 0,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      locked: false,
    },
  ],
})

const seedCanvas = (id: string, projectId: string, name: string, document: CanvasDocument): CanvasRecord => ({
  id,
  projectId,
  name,
  document,
  updatedAt: SEED_UPDATED_AT,
})

const seed = (): CanvasTable => ({
  [DEMO_CANVAS_ID]: seedCanvas(DEMO_CANVAS_ID, DEMO_PROJECT_ID, '데모 캔버스', createEmptyDocument()),
  [SAMPLE_CANVAS_ID]: seedCanvas(SAMPLE_CANVAS_ID, DEMO_PROJECT_ID, '샘플 캔버스', documentWithArtwork()),
  [SAMPLE_ROUND_1_CANVAS_ID]: seedCanvas(
    SAMPLE_ROUND_1_CANVAS_ID,
    DEMO_PROJECT_ID,
    '샘플 캔버스 1차',
    documentWithArtwork(),
  ),
  [CHARACTER_SHEET_CANVAS_ID]: seedCanvas(
    CHARACTER_SHEET_CANVAS_ID,
    DEMO_PROJECT_ID,
    '캐릭터 시트',
    documentWithArtwork(),
  ),
  [SECOND_PROJECT_CANVAS_ID]: seedCanvas(
    SECOND_PROJECT_CANVAS_ID,
    SECOND_PROJECT_ID,
    '두 번째 프로젝트 캔버스',
    createEmptyDocument(),
  ),
})

/** localStorage 에 캔버스를 저장하는 목. 처음에는 데모 프로젝트의 캔버스들이 있다 */
export function createMockCanvasRepository({
  storage,
  now = isoNow,
}: MockRepositoryOptions): CanvasRepository {
  const table = createJsonStore<CanvasTable>(storage, STORAGE_KEY, seed)

  const find = (canvasId: string) => {
    const record = table.read()[canvasId]
    if (!record) throw new NotFoundError('canvas', canvasId)
    return record
  }

  return {
    async getCanvas(canvasId) {
      return find(canvasId)
    },

    async createCanvas(projectId, name) {
      const record: CanvasRecord = {
        id: newId(),
        projectId,
        name,
        document: createEmptyDocument(),
        updatedAt: now(),
      }
      table.write({ ...table.read(), [record.id]: record })
      return record
    },

    async saveDocument(canvasId, document, baseUpdatedAt) {
      const record = find(canvasId)
      if (record.updatedAt !== baseUpdatedAt) throw new ConflictError(record.updatedAt)

      const updatedAt = now()
      table.write({ ...table.read(), [canvasId]: { ...record, document, updatedAt } })
      return { updatedAt }
    },

    // 원고 파일(IndexedDB)은 남긴다. 실제 서비스에서도 S3 파일은 따로 정리한다 (계획 §8)
    async deleteCanvas(canvasId) {
      const { [canvasId]: _removed, ...rest } = table.read()
      table.write(rest)
    },
  }
}
