import { useRef, useState } from 'react'
import moreIcon from '../../../assets/pin/more.svg'
import resolveIcon from '../../../assets/pin/resolve.svg'
import resolvedIcon from '../../../assets/pin/resolved.svg'
import { Avatar } from '../../../shared/ui/Avatar'
import { relativeTime } from '../model/relativeTime'
import type { Pin } from '../model/types'
import { PinMenu } from './PinMenu'
import styles from './CommentItem.module.css'

interface CommentItemProps {
  pin: Pin
  roundName: string
  authorName: string
  selected: boolean
  readOnly: boolean
  canDelete: boolean
  onSelect(): void
  onToggleResolved(): void
  onToggleUnread(): void
  onRequestDelete(): void
}

/**
 * 패널의 핀 한 줄 (Figma `item states` 529:1079).
 * 안 읽음이면 주황 점, 호버하면 ⋯ 이 뜬다. 해결됨이면 채운 ✓ 와 흐린 본문.
 */
export function CommentItem({
  pin,
  roundName,
  authorName,
  selected,
  readOnly,
  canDelete,
  onSelect,
  onToggleResolved,
  onToggleUnread,
  onRequestDelete,
}: CommentItemProps) {
  const moreRef = useRef<HTMLButtonElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <li
      className={styles.item}
      data-selected={selected || undefined}
      data-resolved={pin.resolved || undefined}
      data-readonly={readOnly || undefined}
      data-menu-open={menuOpen || undefined}
    >
      <button
        type="button"
        className={styles.main}
        aria-current={selected || undefined}
        aria-label={`핀 #${pin.number} · ${authorName} · ${pin.body}${pin.resolved ? ' · 해결됨' : ''}${pin.unread ? ' · 안 읽음' : ''}`}
        onClick={onSelect}
      >
        <Avatar userId={pin.authorId} name={authorName} size={28} />
        <span className={styles.meta}>
          #{pin.number} · {roundName}
        </span>
        <span className={styles.nameTime}>
          <span className={styles.name}>{authorName}</span>
          <time className={styles.time} dateTime={pin.createdAt}>
            {relativeTime(pin.createdAt)}
          </time>
        </span>
        <span className={styles.body}>{pin.body}</span>
        {pin.replies.length > 0 && <span className={styles.replies}>답글 {pin.replies.length}개</span>}
      </button>
      <span className={styles.actions}>
        {!readOnly && (
          <button
            ref={moreRef}
            type="button"
            className={`${styles.icon} ${styles.more}`}
            aria-label={`핀 #${pin.number} 메뉴`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <img src={moreIcon} alt="" width={16} height={16} />
          </button>
        )}
        <button
          type="button"
          className={styles.icon}
          aria-label={pin.resolved ? `핀 #${pin.number} 해결 취소` : `핀 #${pin.number} 해결로 표시`}
          aria-pressed={pin.resolved}
          disabled={readOnly}
          onClick={onToggleResolved}
        >
          <img src={pin.resolved ? resolvedIcon : resolveIcon} alt="" width={16} height={16} />
        </button>
        {pin.unread && <span className={styles.dot} aria-hidden="true" />}
      </span>
      {menuOpen && (
        <PinMenu
          anchorRef={moreRef}
          unread={pin.unread}
          canDelete={canDelete}
          onToggleUnread={onToggleUnread}
          onDelete={onRequestDelete}
          onClose={() => setMenuOpen(false)}
        />
      )}
    </li>
  )
}
