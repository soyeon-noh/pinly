import { createRepositoryContext } from '../../../shared/api'
import type { FeedbackLog, FeedbackStatus, ProjectLog } from '../model/types'

/** 패널의 카드(ProjectLog)와 행(FeedbackLog) 저장소. HTTP 계약은 구조가 확정된 뒤에 정한다 */
export interface ProjectLogRepository {
  /** 프로젝트의 카드 목록. 카드와 행 모두 최신순 */
  listProjectLogs(projectId: string): Promise<ProjectLog[]>
  /** 카드는 항상 행을 하나 이상 가지므로 첫 행과 함께 만든다 */
  createProjectLog(
    projectId: string,
    input: { name: string; firstLog: { name: string; canvasId: string } },
  ): Promise<ProjectLog>
  renameProjectLog(projectLogId: string, name: string): Promise<void>
  /** 새 행은 상태 없음으로 시작한다 */
  createFeedbackLog(projectLogId: string, input: { name: string; canvasId: string }): Promise<FeedbackLog>
  renameFeedbackLog(feedbackLogId: string, name: string): Promise<void>
  changeFeedbackLogStatus(feedbackLogId: string, status: FeedbackStatus | null): Promise<void>
  /**
   * 카드와 그 행들을 지운다. 행의 캔버스는 지우지 않는다 — 호출하는 쪽이 캔버스 저장소에서 지운다.
   * 백엔드에서는 한 요청으로 행·캔버스·핀까지 지운다 (ON DELETE CASCADE)
   */
  deleteProjectLog(projectLogId: string): Promise<void>
  /** 행 하나를 지운다. 캔버스는 위와 같다 */
  deleteFeedbackLog(feedbackLogId: string): Promise<void>
}

export const [ProjectLogRepositoryContext, useProjectLogRepository] =
  createRepositoryContext<ProjectLogRepository>('ProjectLogRepository')
