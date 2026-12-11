import { createRepositoryContext } from '../../../shared/api'
import type { CurrentUser, Project } from '../model/types'

export interface ProjectRepository {
  /** 내 프로젝트 목록 */
  listProjects(): Promise<Project[]>
  /** 로그인한 사람. 인증이 붙으면 `/api/me` 가 된다 */
  getCurrentUser(): Promise<CurrentUser>
}

export const [ProjectRepositoryContext, useProjectRepository] =
  createRepositoryContext<ProjectRepository>('ProjectRepository')
