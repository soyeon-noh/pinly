import { useState, type KeyboardEvent, type MouseEvent } from 'react'
import chevronDownIcon from '../../../assets/icons/chevron-down-12.svg'
import chevronRightIcon from '../../../assets/icons/chevron-right-12.svg'
import plusIcon from '../../../assets/icons/plus-12.svg'
import { IconButton } from '../../../shared/ui/IconButton'
import { MenuDivider, MenuItem, PopoverMenu, type MenuPoint } from '../../../shared/ui/PopoverMenu'
import { ArtworkThumbnail } from '../../canvas'
import { canEditLog, cardDeleteBlock, rowDeleteBlock, type LogViewer } from '../model/permissions'
import type { FeedbackLog, FeedbackStatus, ProjectLog } from '../model/types'
import { InlineNameEditor } from './InlineNameEditor'
import { StatusChip } from './StatusChip'
import styles from './ProjectLogCard.module.css'

interface ProjectLogCardProps {
  projectId: string
  card: ProjectLog
  viewer: LogViewer | null
  currentCanvasId: string
  /** 프로젝트의 카드 수. 마지막 카드는 지울 수 없다 (검색으로 걸러지기 전 기준) */
  cardCount: number
  collapsed: boolean
  /** 이름을 고치는 중인 카드 또는 행의 id */
  editingId: string | null
  onToggle(): void
  onSelectCanvas(canvasId: string): void
  onAddRow(): void
  onStartEditing(id: string): void
  onStopEditing(): void
  onRenameCard(name: string): void
  onRenameRow(id: string, name: string): void
  onChangeStatus(id: string, status: FeedbackStatus | null): void
  /** 삭제를 골랐다. 확인 모달은 패널이 띄운다 */
  onDeleteCard(): void
  onDeleteRow(row: FeedbackLog): void
}

const onF2 = (start: () => void) => (event: KeyboardEvent) => {
  if (event.key !== 'F2') return
  event.preventDefault()
  start()
}

/** 우클릭(또는 Shift+F10·메뉴 키) 자리. 키보드로 열면 좌표가 없을 수 있어 요소 아래에 띄운다 */
function contextMenuPoint(event: MouseEvent): MenuPoint {
  if (event.clientX !== 0 || event.clientY !== 0) return { x: event.clientX, y: event.clientY }
  const rect = (event.target as HTMLElement).getBoundingClientRect()
  return { x: rect.left, y: rect.bottom }
}

/** 패널의 카드. 썸네일(최신 행의 원고), 이름, 라운드 행들 */
export function ProjectLogCard({
  projectId,
  card,
  viewer,
  currentCanvasId,
  cardCount,
  collapsed,
  editingId,
  onToggle,
  onSelectCanvas,
  onAddRow,
  onStartEditing,
  onStopEditing,
  onRenameCard,
  onRenameRow,
  onChangeStatus,
  onDeleteCard,
  onDeleteRow,
}: ProjectLogCardProps) {
  // 우클릭 메뉴가 열린 카드 또는 행. 시안이 산만하지 않도록 ⋯ 버튼 없이 우클릭으로만 연다 (Figma 주석: 우클릭 메뉴)
  const [menu, setMenu] = useState<{ id: string; point: MenuPoint } | null>(null)
  const closeMenu = () => setMenu(null)
  const openMenu = (id: string, editable: boolean) => (event: MouseEvent) => {
    // 고칠 수 없거나 이름 입력 중이면 브라우저 메뉴(복사·붙여넣기)를 그대로 둔다
    if (!editable || (event.target as HTMLElement).closest('input')) return
    event.preventDefault()
    setMenu({ id, point: contextMenuPoint(event) })
  }
  const [latest] = card.feedbackLogs
  const isCurrent = card.feedbackLogs.some((row) => row.canvasId === currentCanvasId)
  // 남이 만든 카드는 이름을 고치거나 행을 더할 수 없다. 행은 행을 만든 사람 기준이다
  const canEditCard = canEditLog(card, viewer)
  const cardBlocked = cardDeleteBlock(card, cardCount, viewer)
  const rowBlocked = rowDeleteBlock(card)
  const renameProps = (id: string, editable: boolean) =>
    editable
      ? { title: '더블클릭해 이름 바꾸기 · 우클릭해 메뉴 열기', onDoubleClick: () => onStartEditing(id), onKeyDown: onF2(() => onStartEditing(id)) }
      : {}

  return (
    <li className={styles.card} data-current={isCurrent || undefined}>
      <button
        type="button"
        className={styles.thumbnail}
        aria-label={`${card.name} 열기`}
        onClick={() => onSelectCanvas(latest.canvasId)}
      >
        <ArtworkThumbnail projectId={projectId} canvasId={latest.canvasId} />
      </button>
      <div className={styles.body}>
        <div className={styles.header} onContextMenu={openMenu(card.id, canEditCard)}>
          <div className={styles.titleGroup}>
            <IconButton
              label={collapsed ? `${card.name} 펼치기` : `${card.name} 접기`}
              icon={collapsed ? chevronRightIcon : chevronDownIcon}
              aria-expanded={!collapsed}
              onClick={onToggle}
            />
            {editingId === card.id ? (
              <InlineNameEditor
                value={card.name}
                label="로그 이름"
                onCommit={(name) => {
                  onRenameCard(name)
                  onStopEditing()
                }}
                onCancel={onStopEditing}
              />
            ) : (
              <button type="button" className={styles.cardName} {...renameProps(card.id, canEditCard)}>
                {card.name}
              </button>
            )}
          </div>
          {canEditCard && (
            <span className={styles.addRow}>
              <IconButton label={`${card.name}에 새 피드백 추가`} icon={plusIcon} onClick={onAddRow} />
            </span>
          )}
          {menu?.id === card.id && (
            <PopoverMenu point={menu.point} label={`${card.name} 메뉴`} onClose={closeMenu}>
              <MenuItem onSelect={() => { closeMenu(); onStartEditing(card.id) }}>이름 바꾸기</MenuItem>
              <MenuItem onSelect={() => { closeMenu(); onAddRow() }}>새 피드백 추가</MenuItem>
              <MenuDivider />
              <MenuItem
                danger
                disabled={cardBlocked !== null}
                hint={cardBlocked ?? undefined}
                onSelect={() => { closeMenu(); onDeleteCard() }}
              >
                로그 삭제
              </MenuItem>
            </PopoverMenu>
          )}
        </div>
        {!collapsed && (
          <ul className={styles.rows}>
            {card.feedbackLogs.map((row) => {
              const canEditRow = canEditLog(row, viewer)
              return (
              <li
                key={row.id}
                className={styles.row}
                data-current={row.canvasId === currentCanvasId || undefined}
                data-menu-open={menu?.id === row.id || undefined}
                onContextMenu={openMenu(row.id, canEditRow)}
              >
                {editingId === row.id ? (
                  <InlineNameEditor
                    value={row.name}
                    label="피드백 이름"
                    onCommit={(name) => {
                      onRenameRow(row.id, name)
                      onStopEditing()
                    }}
                    onCancel={onStopEditing}
                  />
                ) : (
                  <button
                    type="button"
                    className={styles.rowName}
                    aria-current={row.canvasId === currentCanvasId ? 'page' : undefined}
                    onClick={() => onSelectCanvas(row.canvasId)}
                    {...renameProps(row.id, canEditRow)}
                  >
                    {row.name}
                  </button>
                )}
                {menu?.id === row.id && (
                  <PopoverMenu point={menu.point} label={`${row.name} 메뉴`} onClose={closeMenu}>
                    <MenuItem onSelect={() => { closeMenu(); onStartEditing(row.id) }}>이름 바꾸기</MenuItem>
                    <MenuDivider />
                    <MenuItem
                      danger
                      disabled={rowBlocked !== null}
                      hint={rowBlocked ?? undefined}
                      onSelect={() => { closeMenu(); onDeleteRow(row) }}
                    >
                      피드백 삭제
                    </MenuItem>
                  </PopoverMenu>
                )}
                <StatusChip status={row.status} onChange={(status) => onChangeStatus(row.id, status)} />
              </li>
              )
            })}
          </ul>
        )}
      </div>
    </li>
  )
}
