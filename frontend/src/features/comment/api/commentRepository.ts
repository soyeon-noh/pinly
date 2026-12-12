import { createRepositoryContext } from '../../../shared/api'
import type { Pin, Reply } from '../model/types'

/**
 * 코멘트 저장소. 메서드는 백엔드 `Comment` 의 의도 메서드
 * (`pin`, `reply`, `editBody`, `moveTo`, `resolve`, `reopen`) 와 맞춘다.
 * 읽음 표시(markRead / markUnread)는 사람마다 따로 갖는 값이라 백엔드에 새 테이블이 필요하다
 * (docs/pin-backend-handoff.md).
 */
export interface CommentRepository {
  /** 캔버스의 핀 목록. 작성 순, 답글 포함. unread 는 지금 사용자 기준 */
  listPins(canvasId: string): Promise<Pin[]>
  /** 번호는 서버가 매긴다 */
  createPin(canvasId: string, input: { body: string; posX: number; posY: number }): Promise<Pin>
  addReply(pinId: string, input: { body: string }): Promise<Reply>
  /** 핀·답글 공통 */
  editBody(commentId: string, body: string): Promise<void>
  movePin(pinId: string, posX: number, posY: number): Promise<void>
  resolve(pinId: string): Promise<void>
  reopen(pinId: string): Promise<void>
  /** 지금 사용자에게 읽은 핀으로 표시한다 */
  markRead(pinId: string): Promise<void>
  /** 지금 사용자에게 안 읽은 핀으로 표시한다. 다시 열기 전까지 안 읽음으로 남는다 */
  markUnread(pinId: string): Promise<void>
  /** 핀을 지우면 답글도 함께 지워진다 (ON DELETE CASCADE) */
  remove(commentId: string): Promise<void>
}

export const [CommentRepositoryContext, useCommentRepository] =
  createRepositoryContext<CommentRepository>('CommentRepository')
