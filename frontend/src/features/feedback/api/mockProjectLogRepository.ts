import {
  createJsonStore,
  isoNow,
  MOCK_OWNER_ID,
  MOCK_USER_ID,
  newId,
  NotFoundError,
  type JsonStore,
  type MockRepositoryOptions,
} from '../../../shared/api'
import {
  CHARACTER_SHEET_CANVAS_ID,
  DEMO_CANVAS_ID,
  DEMO_PROJECT_ID,
  SAMPLE_CANVAS_ID,
  SAMPLE_ROUND_1_CANVAS_ID,
  SECOND_PROJECT_CANVAS_ID,
  SECOND_PROJECT_ID,
} from '../../canvas'
import type { FeedbackLog, FeedbackStatus, ProjectLog } from '../model/types'
import type { ProjectLogRepository } from './projectLogRepository'

const STORAGE_KEY = 'pinly:mock:project-logs'

type ProjectLogRow = Omit<ProjectLog, 'feedbackLogs'>

interface Tables {
  projectLogs: ProjectLogRow[]
  feedbackLogs: FeedbackLog[]
}

const newestFirst = (a: { createdAt: string }, b: { createdAt: string }) =>
  b.createdAt.localeCompare(a.createdAt)

const seed = (): Tables => {
  const at = (day: number) => `2026-01-${String(day).padStart(2, '0')}T00:00:00.000Z`
  const card = (id: string, projectId: string, name: string, day: number, createdBy = MOCK_USER_ID): ProjectLogRow => ({
    id, projectId, name, createdBy, createdAt: at(day), updatedAt: at(day),
  })
  const row = (
    id: string,
    projectLogId: string,
    canvasId: string,
    name: string,
    status: FeedbackLog['status'],
    day: number,
    createdBy = MOCK_USER_ID,
  ): FeedbackLog => ({
    id, projectLogId, canvasId, name, createdBy, status, createdAt: at(day), updatedAt: at(day),
  })

  return {
    projectLogs: [
      card('card-empty', DEMO_PROJECT_ID, '피드백 로그 1', 3),
      // 프로젝트 마스터가 만든 카드 — 기본 사용자에게는 읽기 전용이다
      card('card-character', DEMO_PROJECT_ID, 'Character sheet', 2, MOCK_OWNER_ID),
      card('card-scene-3', DEMO_PROJECT_ID, 'Scene 3 background', 1),
      card('card-second', SECOND_PROJECT_ID, '피드백 로그 1', 1),
    ],
    feedbackLogs: [
      row('row-empty', 'card-empty', DEMO_CANVAS_ID, '260916 라운드 1', null, 3),
      row('row-character', 'card-character', CHARACTER_SHEET_CANVAS_ID, '260720 라운드 1', null, 2, MOCK_OWNER_ID),
      row('row-round-2', 'card-scene-3', SAMPLE_CANVAS_ID, '260722 라운드 2', 'PENDING_REVIEW', 2),
      row('row-round-1', 'card-scene-3', SAMPLE_ROUND_1_CANVAS_ID, '260721 라운드 1', 'APPROVED', 1),
      row('row-second', 'card-second', SECOND_PROJECT_CANVAS_ID, '260916 라운드 1', null, 1),
    ],
  }
}

/** localStorage 에 카드와 행을 저장하는 목. 처음에는 데모 데이터가 있다 */
/** 작성자를 기록하기 전에 저장된 목 데이터는 기본 사용자가 만든 것으로 본다 */
const withAuthor = <T extends { createdBy?: string | null }>(log: T) => ({
  ...log,
  // null 은 만든 사람이 탈퇴한 경우라 그대로 둔다
  createdBy: log.createdBy === undefined ? MOCK_USER_ID : log.createdBy,
})

/** 백엔드가 PRD 영문 라벨로 이름을 맞추기 전(V3) 저장된 상태 값 */
const LEGACY_STATUS: Record<string, FeedbackStatus> = {
  PENDING_CONFIRM: 'PENDING_REVIEW',
  CONFIRMED: 'APPROVED',
}

/** 저장된 목 데이터에 옛 상태 값이 있으면 새 이름으로 바꿔 다시 저장한다 */
function upgradeLegacyStatuses(store: JsonStore<Tables>) {
  const tables = store.read()
  if (!tables.feedbackLogs.some((log) => log.status !== null && log.status in LEGACY_STATUS)) return
  store.write({
    ...tables,
    feedbackLogs: tables.feedbackLogs.map((log) =>
      log.status !== null && log.status in LEGACY_STATUS ? { ...log, status: LEGACY_STATUS[log.status] } : log,
    ),
  })
}

export function createMockProjectLogRepository({
  storage,
  now = isoNow,
  currentUserId = MOCK_USER_ID,
}: MockRepositoryOptions): ProjectLogRepository {
  const store = createJsonStore<Tables>(storage, STORAGE_KEY, seed)
  upgradeLegacyStatuses(store)

  const updateProjectLog = (id: string, patch: Partial<ProjectLogRow>) => {
    const tables = store.read()
    if (!tables.projectLogs.some((log) => log.id === id)) throw new NotFoundError('project_log', id)
    store.write({
      ...tables,
      projectLogs: tables.projectLogs.map((log) =>
        log.id === id ? { ...log, ...patch, updatedAt: now() } : log,
      ),
    })
  }

  const updateFeedbackLog = (id: string, patch: Partial<FeedbackLog>) => {
    const tables = store.read()
    if (!tables.feedbackLogs.some((log) => log.id === id)) throw new NotFoundError('feedback_log', id)
    store.write({
      ...tables,
      feedbackLogs: tables.feedbackLogs.map((log) =>
        log.id === id ? { ...log, ...patch, updatedAt: now() } : log,
      ),
    })
  }

  const newFeedbackLog = (projectLogId: string, name: string, canvasId: string): FeedbackLog => {
    const at = now()
    return {
      id: newId(), projectLogId, canvasId, name, createdBy: currentUserId, status: null, createdAt: at, updatedAt: at,
    }
  }

  return {
    async listProjectLogs(projectId) {
      const { projectLogs, feedbackLogs } = store.read()
      return projectLogs
        .filter((log) => log.projectId === projectId)
        .sort(newestFirst)
        .map((log) => ({
          ...withAuthor(log),
          feedbackLogs: feedbackLogs
            .filter((row) => row.projectLogId === log.id)
            .sort(newestFirst)
            .map(withAuthor),
        }))
    },

    async createProjectLog(projectId, { name, firstLog }) {
      const at = now()
      const projectLog: ProjectLogRow = {
        id: newId(), projectId, name, createdBy: currentUserId, createdAt: at, updatedAt: at,
      }
      const row = newFeedbackLog(projectLog.id, firstLog.name, firstLog.canvasId)
      const tables = store.read()
      store.write({
        projectLogs: [...tables.projectLogs, projectLog],
        feedbackLogs: [...tables.feedbackLogs, row],
      })
      return { ...projectLog, feedbackLogs: [row] }
    },

    async renameProjectLog(projectLogId, name) {
      updateProjectLog(projectLogId, { name })
    },

    async createFeedbackLog(projectLogId, { name, canvasId }) {
      const tables = store.read()
      if (!tables.projectLogs.some((log) => log.id === projectLogId)) {
        throw new NotFoundError('project_log', projectLogId)
      }
      const row = newFeedbackLog(projectLogId, name, canvasId)
      store.write({ ...tables, feedbackLogs: [...tables.feedbackLogs, row] })
      return row
    },

    async renameFeedbackLog(feedbackLogId, name) {
      updateFeedbackLog(feedbackLogId, { name })
    },

    async changeFeedbackLogStatus(feedbackLogId, status) {
      updateFeedbackLog(feedbackLogId, { status })
    },

    async deleteProjectLog(projectLogId) {
      const tables = store.read()
      if (!tables.projectLogs.some((log) => log.id === projectLogId)) {
        throw new NotFoundError('project_log', projectLogId)
      }
      store.write({
        projectLogs: tables.projectLogs.filter((log) => log.id !== projectLogId),
        feedbackLogs: tables.feedbackLogs.filter((row) => row.projectLogId !== projectLogId),
      })
    },

    async deleteFeedbackLog(feedbackLogId) {
      const tables = store.read()
      if (!tables.feedbackLogs.some((row) => row.id === feedbackLogId)) {
        throw new NotFoundError('feedback_log', feedbackLogId)
      }
      store.write({ ...tables, feedbackLogs: tables.feedbackLogs.filter((row) => row.id !== feedbackLogId) })
    },
  }
}
