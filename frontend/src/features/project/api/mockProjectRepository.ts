import { MOCK_OWNER_ID, MOCK_USER_ID, type MockRepositoryOptions } from '../../../shared/api'
import { DEMO_PROJECT_ID, SECOND_PROJECT_ID } from '../../canvas'
import type { ProjectRepository } from './projectRepository'

/** 프로젝트 생성 화면이 생기기 전까지 고정된 목록을 돌려주는 목 */
export function createMockProjectRepository({
  currentUserId = MOCK_USER_ID,
}: Pick<MockRepositoryOptions, 'currentUserId'> = {}): ProjectRepository {
  const members = [
    { id: MOCK_OWNER_ID, name: '호떡' },
    { id: MOCK_USER_ID, name: '찹쌀' },
  ]
  return {
    async listProjects() {
      return [
        { id: DEMO_PROJECT_ID, name: '괜멋꿈', ownerId: MOCK_OWNER_ID, members },
        { id: SECOND_PROJECT_ID, name: '두 번째 프로젝트', ownerId: MOCK_USER_ID, members },
      ]
    },
    async getCurrentUser() {
      return { id: currentUserId }
    },
  }
}
