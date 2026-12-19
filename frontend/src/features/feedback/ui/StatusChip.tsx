import { useRef, useState } from 'react'
import { MenuDivider, MenuItem, PopoverMenu, type MenuPoint } from '../../../shared/ui/PopoverMenu'
import { FEEDBACK_STATUS_LABEL, FEEDBACK_STATUSES, type FeedbackStatus } from '../model/types'
import styles from './StatusChip.module.css'

const CHIP_CLASS: Record<FeedbackStatus, string> = {
  PENDING_REVISION: styles.pendingRevision,
  PENDING_REVIEW: styles.pendingReview,
  APPROVED: styles.approved,
}

interface StatusChipProps {
  status: FeedbackStatus | null
  onChange(status: FeedbackStatus | null): void
}

/** 메뉴를 띄울 패널(이 요소의 오른쪽 바깥에 띄운다)에 붙이는 표시 */
export const STATUS_MENU_EDGE_ATTR = 'data-status-menu-edge'
/** 패널 오른쪽 끝과 메뉴 사이 (Figma `status-menu (round row)` 566:1755 는 x 246, 패널 폭 240) */
const MENU_GAP_PX = 6
/** 행 위쪽과 메뉴 위쪽 차이 (같은 시안: 행 y 282, 메뉴 y 283) */
const MENU_OFFSET_Y_PX = 1

/**
 * 상태 메뉴 자리. 시안처럼 칩 아래가 아니라 왼쪽 패널 바로 바깥, 그 행과 같은 높이에 띄운다.
 * 패널을 못 찾으면(패널 밖에서 쓰일 때) 칩 오른쪽에 띄운다.
 */
function menuPointFor(chip: HTMLElement): MenuPoint {
  const chipRect = chip.getBoundingClientRect()
  const row = chip.closest('li')?.getBoundingClientRect() ?? chipRect
  const edge = chip.closest(`[${STATUS_MENU_EDGE_ATTR}]`)?.getBoundingClientRect() ?? chipRect
  return { x: edge.right + MENU_GAP_PX, y: row.top + MENU_OFFSET_Y_PX }
}

/** 행 오른쪽의 상태 칩. 누르면 상태 메뉴가 뜬다 */
export function StatusChip({ status, onChange }: StatusChipProps) {
  const [menuPoint, setMenuPoint] = useState<MenuPoint | null>(null)
  const anchorRef = useRef<HTMLButtonElement>(null)
  const open = menuPoint !== null
  const setOpen = (value: boolean) => setMenuPoint(value && anchorRef.current ? menuPointFor(anchorRef.current) : null)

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
        onClick={() => setOpen(!open)}
      >
        {status ? FEEDBACK_STATUS_LABEL[status] : '상태 추가'}
      </button>
      {menuPoint && (
        <PopoverMenu anchorRef={anchorRef} point={menuPoint} title="상태 변경하기" onClose={() => setOpen(false)}>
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
