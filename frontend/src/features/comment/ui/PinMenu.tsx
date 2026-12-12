import type { RefObject } from 'react'
import { MenuDivider, MenuItem, PopoverMenu } from '../../../shared/ui/PopoverMenu'

interface PinMenuProps {
  anchorRef: RefObject<HTMLElement | null>
  unread: boolean
  /** 작성자와 프로젝트 마스터만 스레드를 지운다 */
  canDelete: boolean
  onToggleUnread(): void
  onDelete(): void
  onClose(): void
}

/**
 * 핀의 ⋯ 메뉴 (Figma `item states` 11·12. 메뉴 546:1642 / 546:1665).
 * 스레드 머리줄과 패널 항목이 같이 쓴다.
 */
export function PinMenu({ anchorRef, unread, canDelete, onToggleUnread, onDelete, onClose }: PinMenuProps) {
  const run = (action: () => void) => () => {
    onClose()
    action()
  }
  return (
    <PopoverMenu anchorRef={anchorRef} label="핀 메뉴" align="right" onClose={onClose}>
      <MenuItem onSelect={run(onToggleUnread)}>{unread ? '읽음으로 표시' : '안 읽음으로 표시'}</MenuItem>
      {canDelete && (
        <>
          <MenuDivider />
          <MenuItem onSelect={run(onDelete)}>스레드 삭제</MenuItem>
        </>
      )}
    </PopoverMenu>
  )
}
