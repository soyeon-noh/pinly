import type { FeedbackLog, ProjectLog } from './types'

/** 지금 보는 사람. 권한 판단에 쓴다 */
export interface LogViewer {
  userId: string
  /** 프로젝트 마스터는 누가 만든 로그든 고칠 수 있다 */
  isProjectOwner: boolean
}

/**
 * 카드·행을 고칠 수 있는가 (계획 §8-1).
 * 만든 사람과 프로젝트 마스터만 이름·행 추가·캔버스를 고친다. 행의 주인은 카드 주인과 무관하다.
 * 만든 사람이 탈퇴해 `null` 이면 마스터만 고친다.
 * 상태 변경과 코멘트는 누구나 할 수 있어 여기서 묻지 않는다.
 * 지금은 화면에서만 막는다 — 백엔드가 생기면 서버도 같은 규칙으로 막아야 한다.
 */
export const canEditLog = (log: { createdBy: string | null }, viewer: LogViewer | null) =>
  viewer !== null && (viewer.isProjectOwner || log.createdBy === viewer.userId)

export const DELETE_BLOCKED = {
  lastRow: '마지막 피드백은 지울 수 없어요 · 로그를 지워 주세요',
  lastCard: '마지막 로그는 지울 수 없어요',
  othersRows: '다른 사람이 만든 피드백이 있어 프로젝트 마스터만 지울 수 있어요',
} as const

/**
 * 행을 지울 수 없는 이유. 지울 수 있으면 null.
 * 고칠 수 있는 사람(canEditLog)만 묻는다 — 고칠 수 없는 사람에게는 메뉴 자체를 보여주지 않는다.
 * 카드는 항상 행을 하나 이상 가지므로 마지막 행은 지울 수 없다.
 */
export const rowDeleteBlock = (card: ProjectLog) => (card.feedbackLogs.length <= 1 ? DELETE_BLOCKED.lastRow : null)

/**
 * 카드를 지울 수 없는 이유. 지울 수 있으면 null.
 * - 프로젝트에는 항상 카드가 하나 이상 있다
 * - 카드 주인이라도 남이 만든 행이 들어 있으면 지울 수 없다. 행은 행 주인의 것이라 카드째 지우면 권한을 우회한다
 */
export function cardDeleteBlock(card: ProjectLog, cardCount: number, viewer: LogViewer | null) {
  if (cardCount <= 1) return DELETE_BLOCKED.lastCard
  if (viewer?.isProjectOwner) return null
  const othersRow = (row: FeedbackLog) => row.createdBy !== viewer?.userId
  return card.feedbackLogs.some(othersRow) ? DELETE_BLOCKED.othersRows : null
}
