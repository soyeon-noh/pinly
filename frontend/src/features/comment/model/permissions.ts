/** 지금 보는 사람. feedback 의 LogViewer 와 같은 모양이다 */
export interface CommentViewer {
  userId: string
  /** 프로젝트 마스터는 남의 핀도 옮기고 지운다 */
  isProjectOwner: boolean
}

/**
 * 핀을 옮기거나 스레드를 지울 수 있는가 — 작성자와 프로젝트 마스터만.
 * 남의 핀을 옮기면 그 핀이 가리키는 내용이 달라지기 때문이다.
 * 핀 남기기·답글·해결·읽음 표시는 누구나 한다 (계획 §8-1).
 * 지금은 화면에서만 막는다 — 백엔드가 생기면 서버도 같은 규칙으로 막아야 한다.
 */
export const canManagePin = (pin: { authorId: string }, viewer: CommentViewer | null) =>
  viewer !== null && (viewer.isProjectOwner || pin.authorId === viewer.userId)

/** 본문을 고칠 수 있는가 — 쓴 사람만 (시안 C 6. 내 답글 수정 중) */
export const canEditComment = (comment: { authorId: string }, viewer: CommentViewer | null) =>
  viewer !== null && comment.authorId === viewer.userId
