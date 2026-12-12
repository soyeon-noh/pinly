import { useRef, useState, type FormEvent } from 'react'
import closeIcon from '../../../assets/pin/close.svg'
import editIcon from '../../../assets/pin/edit.svg'
import moreIcon from '../../../assets/pin/more.svg'
import resolveIcon from '../../../assets/pin/resolve.svg'
import resolvedIcon from '../../../assets/pin/resolved.svg'
import sendActiveIcon from '../../../assets/pin/send-active.svg'
import sendIcon from '../../../assets/pin/send.svg'
import { Avatar } from '../../../shared/ui/Avatar'
import { canEditComment, canManagePin, type CommentViewer } from '../model/permissions'
import { relativeTime } from '../model/relativeTime'
import { PENDING_PIN_NUMBER, type Pin, type PinComment } from '../model/types'
import { PinMenu } from './PinMenu'
import styles from './PinThread.module.css'
import { useEnterToSend } from './useEnterToSend'

export interface PinThreadActions {
  onReply(body: string): void
  onEdit(commentId: string, body: string): void
  onToggleResolved(): void
  onToggleUnread(): void
  onRequestDelete(): void
  onClose(): void
}

interface PinThreadProps extends PinThreadActions {
  pin: Pin
  viewer: CommentViewer | null
  nameOf(userId: string): string
  /** 이전 라운드 — 읽기만 한다. 답글·수정·해결·삭제가 없다 */
  readOnly: boolean
}

/**
 * 핀 스레드 카드 (시안 `C · 정리본` 509:993, 1~7).
 * 머리줄(핀 #N · ⋯ · ✓ · ✕) → 핀 본문과 답글 → 답글 입력창.
 */
export function PinThread({ pin, viewer, nameOf, readOnly, ...actions }: PinThreadProps) {
  const moreRef = useRef<HTMLButtonElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const comments: PinComment[] = [pin, ...pin.replies]
  const pending = pin.number === PENDING_PIN_NUMBER

  return (
    <section className={styles.card} aria-label={pending ? '새 핀' : `핀 #${pin.number}`} data-pin-ui="">
      <header className={styles.header}>
        <h3 className={styles.title}>
          핀{!pending && <span className={styles.number}>#{pin.number}</span>}
        </h3>
        <div className={styles.actions}>
          {!readOnly && (
            <>
              <button
                ref={moreRef}
                type="button"
                className={styles.iconButton}
                aria-label="핀 메뉴"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
              >
                <img src={moreIcon} alt="" width={16} height={16} />
              </button>
              <button
                type="button"
                className={styles.iconButton}
                aria-label={pin.resolved ? '해결 취소' : '해결로 표시'}
                aria-pressed={pin.resolved}
                onClick={actions.onToggleResolved}
              >
                <img src={pin.resolved ? resolvedIcon : resolveIcon} alt="" width={16} height={16} />
              </button>
            </>
          )}
          <button type="button" className={styles.iconButton} aria-label="닫기" onClick={actions.onClose}>
            <img src={closeIcon} alt="" width={16} height={16} />
          </button>
        </div>
      </header>
      <div className={styles.divider} />
      <ol className={styles.comments}>
        {comments.map((comment) => (
          <li key={comment.id} className={styles.comment}>
            <div className={styles.meta}>
              <Avatar userId={comment.authorId} name={nameOf(comment.authorId)} size={20} />
              <span className={styles.author}>{nameOf(comment.authorId)}</span>
              <time className={styles.time} dateTime={comment.createdAt}>
                {relativeTime(comment.createdAt)}
              </time>
              {!readOnly && editingId !== comment.id && canEditComment(comment, viewer) && (
                <button
                  type="button"
                  className={styles.edit}
                  aria-label="수정"
                  onClick={() => setEditingId(comment.id)}
                >
                  <img src={editIcon} alt="" width={14} height={14} />
                </button>
              )}
            </div>
            {editingId === comment.id ? (
              <EditField
                initial={comment.body}
                onCancel={() => setEditingId(null)}
                onSave={(body) => {
                  setEditingId(null)
                  if (body !== comment.body) actions.onEdit(comment.id, body)
                }}
              />
            ) : (
              <p className={styles.body}>{comment.body}</p>
            )}
          </li>
        ))}
      </ol>
      {!readOnly && viewer && (
        <ReplyComposer key={pin.id} userId={viewer.userId} name={nameOf(viewer.userId)} onSend={actions.onReply} onEscape={actions.onClose} />
      )}
      {menuOpen && (
        <PinMenu
          anchorRef={moreRef}
          unread={pin.unread}
          canDelete={canManagePin(pin, viewer)}
          onToggleUnread={actions.onToggleUnread}
          onDelete={actions.onRequestDelete}
          onClose={() => setMenuOpen(false)}
        />
      )}
    </section>
  )
}

/** 내 글 고치기 (시안 C 6. 내 답글 수정 중 `edit-field` 512:1057) */
function EditField({ initial, onSave, onCancel }: { initial: string; onSave(body: string): void; onCancel(): void }) {
  const [body, setBody] = useState(initial)
  const text = body.trim()
  const save = () => {
    if (text) onSave(text)
  }
  const keys = useEnterToSend({ onSend: save, onEscape: onCancel })
  return (
    <div className={styles.editField}>
      <textarea
        className={styles.editInput}
        aria-label="내용 수정"
        autoFocus
        rows={1}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        onFocus={(event) => event.currentTarget.setSelectionRange(body.length, body.length)}
        {...keys}
      />
      <div className={styles.editActions}>
        <button type="button" className={styles.cancel} onClick={onCancel}>
          취소
        </button>
        <button type="button" className={styles.save} disabled={!text} onClick={save}>
          저장
        </button>
      </div>
    </div>
  )
}

/** 답글 입력창 (시안 `reply-input` 509:1026 기본 / 509:1059 선택 / 509:1094 입력 중) */
function ReplyComposer({ userId, name, onSend, onEscape }: { userId: string; name: string; onSend(body: string): void; onEscape(): void }) {
  const [body, setBody] = useState('')
  const text = body.trim()
  const send = (event?: FormEvent) => {
    event?.preventDefault()
    if (!text) return
    onSend(text)
    setBody('')
  }
  const keys = useEnterToSend({ onSend: send, onEscape })
  return (
    <form className={styles.reply} onSubmit={send}>
      <span className={styles.replyAvatar}>
        <Avatar userId={userId} name={name} size={20} />
      </span>
      <div className={styles.replyField}>
        <textarea
          className={styles.replyInput}
          rows={1}
          placeholder="답글달기"
          aria-label="답글"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          {...keys}
        />
        <button type="submit" className={styles.send} aria-label="답글 보내기" disabled={!text}>
          <img src={text ? sendActiveIcon : sendIcon} alt="" width={20} height={20} />
        </button>
      </div>
    </form>
  )
}
