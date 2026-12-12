/**
 * 백엔드 `ProjectLog` / `FeedbackLog` / `FeedbackStatus` 를 따른다 (PRD A안, 마이그레이션 V3).
 * 상태값은 DB CHECK 제약(`ck_feedback_log_status`) 과 같아야 한다.
 */

/** 메뉴 순서: 검토 대기 → 수정 대기 → 컨펌 완료 (PRD 5.2, Figma 상태 메뉴 KR). 값은 PRD 영문 라벨을 따른다 */
export const FEEDBACK_STATUSES = ['PENDING_REVIEW', 'PENDING_REVISION', 'APPROVED'] as const

export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number]

/** 칩·메뉴 문구 (PRD 5.2). 상태가 없으면 `상태 추가` */
export const FEEDBACK_STATUS_LABEL: Record<FeedbackStatus, string> = {
  PENDING_REVIEW: '검토 대기',
  PENDING_REVISION: '수정 대기',
  APPROVED: '컨펌 완료',
}

/**
 * 패널의 행 = 라운드 하나 (백엔드 `feedback_log`). 상태와 캔버스가 여기에 있다.
 * 캔버스는 라운드에 1:1 로 붙는다 (백엔드는 `canvas.feedback_log_id`).
 */
export interface FeedbackLog {
  id: string
  projectLogId: string
  canvasId: string
  name: string
  /** 만든 사람. 이 사람과 프로젝트 마스터만 이름과 캔버스를 고칠 수 있다. 탈퇴하면 null */
  createdBy: string | null
  /** null = 상태 없음 (Add status) */
  status: FeedbackStatus | null
  createdAt: string
  updatedAt: string
}

/** 패널의 카드 = 로그 (백엔드 `project_log`). 항상 FeedbackLog 를 하나 이상 가진다 */
export interface ProjectLog {
  id: string
  projectId: string
  name: string
  /** 만든 사람. 이 사람과 프로젝트 마스터만 이름을 고치고 행을 더할 수 있다. 탈퇴하면 null */
  createdBy: string | null
  createdAt: string
  updatedAt: string
  /** 최신순 */
  feedbackLogs: FeedbackLog[]
}
