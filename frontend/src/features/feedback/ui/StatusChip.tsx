import { useRef, useState } from 'react'
import { MenuDivider, MenuItem, PopoverMenu } from '../../../shared/ui/PopoverMenu'
import { FEEDBACK_STATUS_LABEL, FEEDBACK_STATUSES, type FeedbackStatus } from '../model/types'
import styles from './StatusChip.module.css'

const CHIP_CLASS: Record<FeedbackStatus, string> = {
  PENDING_REVISION: styles.pendingRevision,
  PENDING_CONFIRM: styles.pendingConfirm,
  CONFIRMED: styles.confirmed,
}

interface StatusChipProps {
  status: FeedbackStatus | null
  onChange(status: FeedbackStatus | null): void
}

/** 행 오른쪽의 상태 칩. 누르면 상태 메뉴가 뜬다 */
export function StatusChip({ status, onChange }: StatusChipProps) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef<HTMLButtonElement>(null)

  const select = (next: FeedbackStatus | null) => {
    setOpen(false)
    anchorRef.current?.focus()
    if (next !== status) onChange(next)
  }

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className={`${styles.chip} ${status ? CHIP_CLASS[status] : styles.none}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {status ? FEEDBACK_STATUS_LABEL[status] : '상태 추가'}
      </button>
      {open && (
        <PopoverMenu anchorRef={anchorRef} title="상태 변경하기" align="right" onClose={() => setOpen(false)}>
          {FEEDBACK_STATUSES.map((value) => (
            <MenuItem key={value} selected={value === status} onSelect={() => select(value)}>
              {FEEDBACK_STATUS_LABEL[value]}
            </MenuItem>
          ))}
          {status && (
            <>
              <MenuDivider />
              <MenuItem onSelect={() => select(null)}>상태 지우기</MenuItem>
            </>
          )}
        </PopoverMenu>
      )}
    </>
  )
}
