import { createMockAssetRepository, createMockCanvasRepository } from '../features/canvas'
import { createMockCommentRepository } from '../features/comment'
import { createMockFeedbackRepository, createMockProjectLogRepository } from '../features/feedback'
import { createMockProjectRepository } from '../features/project'
import { readMockCurrentUserId } from '../shared/api'

/**
 * 앱이 쓰는 저장소 묶음. 백엔드 API 가 생기기 전까지 전부 목이다 (이미지는 IndexedDB, 나머지는 localStorage).
 * HTTP 구현이 생기면 여기서만 바꾼다.
 */
export function createRepositories() {
  const storage = window.localStorage
  const options = { storage, currentUserId: readMockCurrentUserId(storage) }
  return {
    canvas: createMockCanvasRepository(options),
    asset: createMockAssetRepository(),
    comment: createMockCommentRepository(options),
    feedback: createMockFeedbackRepository(options),
    projectLog: createMockProjectLogRepository(options),
    project: createMockProjectRepository(options),
  }
}
