/**
 * 백엔드 `Feedback` / `FeedbackLog` / `FeedbackStatus` 를 따른다.
 * 상태값은 DB CHECK 제약(`ck_feedback_status`) 과 같아야 한다.
 */

/** 메뉴 순서: 검토 대기 → 수정 대기 → 컨펌 완료 (PRD 5.2, Figma 상태 메뉴 KR) */
export const FEEDBACK_STATUSES = ['PENDING_CONFIRM', 'PENDING_REVISION', 'CONFIRMED'] as const

export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number]

/** 칩·메뉴 문구 (PRD 5.2). 상태가 없으면 `상태 추가` */
export const FEEDBACK_STATUS_LABEL: Record<FeedbackStatus, string> = {
  PENDING_CONFIRM: '검토 대기',
  PENDING_REVISION: '수정 대기',
  CONFIRMED: '컨펌 완료',
}

export interface Feedback {
  id: string
  logId: string
  /** "할 일로 열기"로 만들었으면 연결된 핀. 핀이 지워지면 null (ON DELETE SET NULL) */
  commentId: string | null
  content: string
  status: FeedbackStatus
  createdAt: string
  updatedAt: string
}

/**
 * 핀 단위 할 일을 묶던 기존 로그. 3 depth 구조에서 유지할지는 핀 구현 후 결정한다 (계획 §8-1).
 * 화면은 아래 `ProjectLog` / `FeedbackLog` 를 쓴다.
 */
export interface LegacyFeedbackLog {
  id: string
  projectId: string
  /** 수정 가능 */
  name: string
  createdAt: string
  updatedAt: string
  /** 작성 순 */
  feedbacks: Feedback[]
}

/**
 * 패널의 행 = 라운드 하나. 상태와 캔버스가 여기에 있다.
 * 프론트 목이 먼저 간다 — 2 depth 안도 검토 중이라 백엔드는 구조 확정 후 바꾼다 (계획 §8-1).
 */
export interface FeedbackLog {
  id: string
  projectLogId: string
  canvasId: string
  name: string
  /** 만든 사람. 이 사람과 프로젝트 마스터만 이름과 캔버스를 고칠 수 있다 */
  createdBy: string
  /** null = 상태 없음 (Add status) */
  status: FeedbackStatus | null
  createdAt: string
  updatedAt: string
}

/** 패널의 카드 = 장면 묶음. 항상 FeedbackLog 를 하나 이상 가진다 */
export interface ProjectLog {
  id: string
  projectId: string
  name: string
  /** 만든 사람. 이 사람과 프로젝트 마스터만 이름을 고치고 행을 더할 수 있다 */
  createdBy: string
  createdAt: string
  updatedAt: string
  /** 최신순 */
  feedbackLogs: FeedbackLog[]
}
