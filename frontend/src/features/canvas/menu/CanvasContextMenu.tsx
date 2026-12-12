import type { ReactNode } from 'react'
import { MenuDivider, MenuItem, PopoverMenu, type MenuPoint } from '../../../shared/ui/PopoverMenu'
import { useDocumentStore, useHistoryAvailability } from '../model/documentStore'

interface CanvasContextMenuProps {
  point: MenuPoint
  onClose(): void
  /** 다른 기능이 덧붙이는 항목 (예: 핀 숨기기). 구분선 아래에 붙는다 */
  children?: ReactNode
}

/**
 * 캔버스 빈 곳 우클릭 메뉴 (Figma B7 `context-menu` 546:1732).
 * 붙여넣기는 복사 기능이 생기기 전까지 비활성이다.
 */
export function CanvasContextMenu({ point, onClose, children }: CanvasContextMenuProps) {
  const { canUndo, canRedo } = useHistoryAvailability()
  const run = (action: () => void) => () => {
    action()
    onClose()
  }

  return (
    <PopoverMenu point={point} label="캔버스 메뉴" onClose={onClose}>
      <MenuItem shortcut="⌘V" disabled onSelect={onClose}>
        붙여넣기
      </MenuItem>
      <MenuDivider />
      <MenuItem shortcut="⌘Z" disabled={!canUndo} onSelect={run(() => useDocumentStore.getState().undo())}>
        실행 취소
      </MenuItem>
      <MenuItem shortcut="⇧⌘Z" disabled={!canRedo} onSelect={run(() => useDocumentStore.getState().redo())}>
        다시 실행
      </MenuItem>
      {children && (
        <>
          <MenuDivider />
          {children}
        </>
      )}
    </PopoverMenu>
  )
}
