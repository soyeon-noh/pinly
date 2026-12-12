/**
 * 백엔드 `Comment` 엔티티를 따른다. 부모가 없으면 핀, 있으면 답글.
 * 상태는 핀이 아니라 라운드(`FeedbackLog.status`)에 있다. 핀을 할 일로 여는 기능은 MVP 제외다 (PRD 3장).
 */

/** 캔버스(stage) 좌표에 붙은 핀 */
export interface Pin {
  id: string
  canvasId: string
  /**
   * 캔버스 안에서 매긴 번호 (#1, #2…). 한 번 붙으면 바뀌지 않고, 지운 번호는 다시 쓰지 않는다.
   * 백엔드에는 아직 없는 칸이다 (docs/pin-backend-handoff.md)
   */
  number: number
  authorId: string
  body: string
  /** stage 좌표 = 원고 픽셀 좌표. 화면 좌표가 아니다 */
  posX: number
  posY: number
  /** 해결됨. 팀 전체가 같은 값을 본다 */
  resolved: boolean
  /**
   * 지금 보는 사람에게 안 읽은 핀인가. 사람마다 다르다 — API 가 요청한 사람 기준으로 계산해 준다.
   * 백엔드에는 아직 없는 값이다 (docs/pin-backend-handoff.md)
   */
  unread: boolean
  createdAt: string
  updatedAt: string
  /** 작성 순 */
  replies: Reply[]
}

/** 핀에 달린 답글. 좌표가 없다 */
export interface Reply {
  id: string
  parentId: string
  authorId: string
  body: string
  createdAt: string
  updatedAt: string
}

/** 핀 또는 답글. 본문 수정은 둘 다 한다 */
export type PinComment = Pin | Reply

/** 저장 중이라 아직 번호가 없는 핀 */
export const PENDING_PIN_NUMBER = 0
