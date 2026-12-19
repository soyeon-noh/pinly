import { useEffect, useRef, useState, type ReactNode } from 'react'
import filterActiveIcon from '../../../assets/icons/filter-active-12.svg'
import filterIcon from '../../../assets/icons/filter-12.svg'
import searchSmallIcon from '../../../assets/icons/search-12.svg'
import { useViewportStore } from '../../canvas'
import { Avatar } from '../../../shared/ui/Avatar'
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog'
import { IconButton } from '../../../shared/ui/IconButton'
import { MenuDivider, MenuItem, PopoverMenu } from '../../../shared/ui/PopoverMenu'
import { useRemovePin, useSetResolved, useSetUnread } from '../api/queries'
import { canManagePin, type CommentViewer } from '../model/permissions'
import { PIN_FILTER_LABEL, visiblePins, type PinFilter } from '../model/pinList'
import { usePinUiStore } from '../model/pinUiStore'
import type { Pin } from '../model/types'
import { CommentItem } from './CommentItem'
import styles from './CommentPanel.module.css'

const FILTERS: PinFilter[] = ['unread', 'unresolved', 'resolved']

interface CommentPanelProps {
  canvasId: string
  /** 불러오는 중이면 undefined */
  pins: Pin[] | undefined
  hasArtwork: boolean
  /** 항목에 붙는 라운드 이름 (시안: `#2 · 260722 라운드 2`) */
  roundName: string
  /** 이전 라운드 — 보기만 한다 (시안 우측 패널 9) */
  readOnly: boolean
  viewer: CommentViewer | null
  nameOf(userId: string): string
}

/**
 * 오른쪽 핀 패널 (PRD 4.6, 시안 `우측 패널` 1~9). 캔버스를 바꾸면 검색·필터가 비도록 canvasId 를 key 로 다시 만든다.
 * 지금 라운드의 핀을 최신순으로 보여주고, 누르면 캔버스가 그 핀으로 옮겨 가며 스레드가 열린다.
 * 읽음 처리는 누를 때만 한다. 헤더에 + 는 없다 — 핀은 캔버스를 눌러 만든다.
 */
export function CommentPanel({ canvasId, pins, hasArtwork, roundName, readOnly, viewer, nameOf }: CommentPanelProps) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<PinFilter | null>(null)
  const [filterMenuOpen, setFilterMenuOpen] = useState(false)
  const filterRef = useRef<HTMLButtonElement>(null)
  const openPinId = usePinUiStore((state) => state.openPinId)
  const pendingDeleteId = usePinUiStore((state) => state.pendingDeleteId)
  const setResolved = useSetResolved(canvasId)
  const setUnread = useSetUnread(canvasId)
  const removePin = useRemovePin(canvasId)

  // 스레드를 열면 읽은 것이다 (시안 주석: 읽음 처리는 클릭했을 때만)
  const openPin = pins?.find((pin) => pin.id === openPinId)
  const openPinUnread = openPin?.unread ?? false
  const markUnread = setUnread.mutate
  useEffect(() => {
    if (openPinId && openPinUnread) markUnread({ pinId: openPinId, unread: false })
  }, [openPinId, openPinUnread, markUnread])

  const list = pins ? visiblePins(pins, { query, filter }) : []
  const pendingDelete = pins?.find((pin) => pin.id === pendingDeleteId)

  const select = (pin: Pin) => {
    usePinUiStore.getState().open(pin.id)
    useViewportStore.getState().centerOn({ x: pin.posX, y: pin.posY })
  }

  return (
    <aside className={styles.panel} aria-label="핀 패널" data-pin-ui="">
      <div className={styles.account}>
        {viewer && <Avatar userId={viewer.userId} name={nameOf(viewer.userId)} size={32} />}
      </div>
      <div className={styles.header}>
        <h2 className={styles.title}>핀</h2>
      </div>
      <div className={styles.searchRow}>
        <label className={styles.search}>
          <img src={searchSmallIcon} alt="" />
          <input
            className={styles.searchInput}
            type="search"
            placeholder="검색"
            aria-label="핀 검색"
            value={query}
            // 핀이 없어도 막지 않는다. 막힌 입력창은 평소와 똑같이 보여 눌러도 반응 없는 고장처럼 느껴졌다
            // (12/19 피드백). 핀이 없으면 무엇을 쳐도 "아직 핀이 없어요" 빈 상태가 그대로 보인다
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setQuery('')
            }}
          />
        </label>
        <IconButton
          ref={filterRef}
          label="핀 필터"
          icon={filterMenuOpen || filter ? filterActiveIcon : filterIcon}
          aria-haspopup="menu"
          aria-expanded={filterMenuOpen}
          // 검색창과 같은 이유로 막지 않는다. 핀이 없으면 어떤 필터든 "아직 핀이 없어요"가 보인다
          onClick={() => setFilterMenuOpen((open) => !open)}
        />
      </div>
      {readOnly && <p className={styles.banner}>이전 라운드예요 · 보기만 가능해요</p>}
      {filter && (
        <div className={styles.activeFilter}>
          <button type="button" className={styles.chip} aria-label={`${PIN_FILTER_LABEL[filter]} 필터 해제`} onClick={() => setFilter(null)}>
            {PIN_FILTER_LABEL[filter]}
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      )}
      <div className={styles.list}>
        {pins && list.length > 0 && (
          <ul className={styles.items}>
            {list.map((pin) => (
              <CommentItem
                key={pin.id}
                pin={pin}
                roundName={roundName}
                authorName={nameOf(pin.authorId)}
                selected={pin.id === openPinId}
                readOnly={readOnly}
                canDelete={canManagePin(pin, viewer)}
                onSelect={() => select(pin)}
                onToggleResolved={() => setResolved.mutate({ pinId: pin.id, resolved: !pin.resolved })}
                onToggleUnread={() => {
                  setUnread.mutate({ pinId: pin.id, unread: !pin.unread })
                  if (!pin.unread) usePinUiStore.getState().closeIf(pin.id)
                }}
                onRequestDelete={() => usePinUiStore.getState().requestDelete(pin.id)}
              />
            ))}
          </ul>
        )}
        {pins && list.length === 0 && (
          <EmptyState
            hasArtwork={hasArtwork}
            hasPins={pins.length > 0}
            query={query}
            filter={filter}
            onShowResolved={() => setFilter('resolved')}
            onResetFilter={() => setFilter(null)}
          />
        )}
      </div>
      {filterMenuOpen && (
        <PopoverMenu anchorRef={filterRef} title="필터" align="right" onClose={() => setFilterMenuOpen(false)}>
          {FILTERS.map((value) => (
            <MenuItem
              key={value}
              selected={filter === value}
              onSelect={() => {
                setFilter(filter === value ? null : value)
                setFilterMenuOpen(false)
              }}
            >
              {PIN_FILTER_LABEL[value]}
            </MenuItem>
          ))}
          <MenuDivider />
          <MenuItem
            onSelect={() => {
              setFilter(null)
              setFilterMenuOpen(false)
            }}
          >
            필터 초기화
          </MenuItem>
        </PopoverMenu>
      )}
      {pendingDelete && (
        <ConfirmDialog
          title="스레드를 삭제할까요?"
          message={
            pendingDelete.replies.length > 0
              ? `핀 #${pendingDelete.number}의 스레드(답글 ${pendingDelete.replies.length}개 포함)가 삭제되고 되돌릴 수 없어요.`
              : `핀 #${pendingDelete.number}의 스레드가 삭제되고 되돌릴 수 없어요.`
          }
          confirmLabel="삭제"
          onConfirm={() => {
            removePin.mutate(pendingDelete.id)
            const ui = usePinUiStore.getState()
            ui.closeIf(pendingDelete.id)
            ui.requestDelete(null)
          }}
          onCancel={() => usePinUiStore.getState().requestDelete(null)}
        />
      )}
    </aside>
  )
}

interface EmptyStateProps {
  hasArtwork: boolean
  hasPins: boolean
  query: string
  filter: PinFilter | null
  onShowResolved(): void
  onResetFilter(): void
}

/** 빈 상태 (시안 우측 패널 2·3·4·6·8) */
function EmptyState({ hasArtwork, hasPins, query, filter, onShowResolved, onResetFilter }: EmptyStateProps) {
  if (!hasPins) {
    return (
      <Empty
        title="아직 핀이 없어요"
        text={hasArtwork ? '이미지 위 원하는 곳을 클릭해 첫 핀을 남겨 보세요' : '피드백 받을 이미지를 먼저 올려 주세요'}
      />
    )
  }
  if (query.trim()) {
    return <Empty title={`‘${query.trim()}’ 검색 결과가 없어요`} text="다른 단어로 검색해 보세요" />
  }
  if (filter === 'unresolved') {
    return (
      <Empty title="모든 핀을 해결했어요" text="이 라운드에 남은 피드백이 없어요">
        <button type="button" className={styles.emptyAction} onClick={onShowResolved}>
          해결된 핀 보기
        </button>
      </Empty>
    )
  }
  return (
    <Empty title={filter === 'resolved' ? '해결된 핀이 없어요' : '안 읽은 핀이 없어요'} text="필터를 바꾸거나 초기화해 보세요">
      <button type="button" className={styles.emptyAction} onClick={onResetFilter}>
        필터 초기화
      </button>
    </Empty>
  )
}

function Empty({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className={styles.empty}>
      <p className={styles.emptyTitle}>{title}</p>
      <p className={styles.emptyText}>{text}</p>
      {children}
    </div>
  )
}
