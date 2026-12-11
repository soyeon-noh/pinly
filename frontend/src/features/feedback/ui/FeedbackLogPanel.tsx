import { useState, type KeyboardEvent } from 'react'
import plusIcon from '../../../assets/icons/plus-muted-16.svg'
import searchSmallIcon from '../../../assets/icons/search-12.svg'
import searchIcon from '../../../assets/icons/search-muted-16.svg'
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog'
import { IconButton } from '../../../shared/ui/IconButton'
import { showToast } from '../../../shared/ui/toastStore'
import {
  useChangeFeedbackLogStatus,
  useCreateFeedbackLog,
  useCreateProjectLog,
  useDeleteFeedbackLog,
  useDeleteProjectLog,
  useProjectLogsQuery,
  useRenameFeedbackLog,
  useRenameProjectLog,
} from '../api/queries'
import type { LogViewer } from '../model/permissions'
import { filterProjectLogs } from '../model/projectLogs'
import type { FeedbackLog, ProjectLog } from '../model/types'
import { ProjectLogCard } from './ProjectLogCard'
import styles from './FeedbackLogPanel.module.css'

interface FeedbackLogPanelProps {
  projectId: string
  currentCanvasId: string
  /** 지금 보는 사람. 모르면(불러오는 중) 아무것도 고칠 수 없다 */
  viewer: LogViewer | null
  /**
   * 행을 고르면 불린다. 주소를 아는 쪽(페이지)이 이동을 맡는다.
   * replace 면 지금 주소를 바꿔치기한다 — 지운 캔버스로 뒤로 가지 않게
   */
  onSelectCanvas(canvasId: string, options?: { replace?: boolean }): void
}

type PendingDelete = { kind: 'card'; card: ProjectLog } | { kind: 'row'; card: ProjectLog; row: FeedbackLog }

/** 왼쪽 패널의 피드백 로그 영역 */
export function FeedbackLogPanel({ projectId, currentCanvasId, viewer, onSelectCanvas }: FeedbackLogPanelProps) {
  const logs = useProjectLogsQuery(projectId)
  const createCard = useCreateProjectLog(projectId)
  const createRow = useCreateFeedbackLog(projectId)
  const renameCard = useRenameProjectLog(projectId)
  const renameRow = useRenameFeedbackLog(projectId)
  const changeStatus = useChangeFeedbackLogStatus(projectId)
  const deleteCard = useDeleteProjectLog(projectId)
  const deleteRow = useDeleteFeedbackLog(projectId)
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null)

  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [collapsedIds, setCollapsedIds] = useState<ReadonlySet<string>>(new Set())
  const [editingId, setEditingId] = useState<string | null>(null)

  const closeSearch = () => {
    setSearchOpen(false)
    setQuery('')
  }

  const setCollapsed = (id: string, collapsed: boolean) =>
    setCollapsedIds((ids) => {
      const next = new Set(ids)
      if (collapsed) next.add(id)
      else next.delete(id)
      return next
    })

  // 만든 줄이 검색에 걸러지면 이름을 고칠 수 없으므로 검색을 닫는다
  const addCard = async () => {
    closeSearch()
    const card = await createCard.mutateAsync((logs.data ?? []).map(({ name }) => name))
    onSelectCanvas(card.feedbackLogs[0].canvasId)
    setEditingId(card.id)
  }

  const addRow = async (card: ProjectLog) => {
    closeSearch()
    setCollapsed(card.id, false)
    const row = await createRow.mutateAsync(card)
    onSelectCanvas(row.canvasId)
    setEditingId(row.id)
  }

  /**
   * 확인 모달에서 삭제를 눌렀다. 보고 있던 캔버스가 사라지면 먼저 다른 행으로 옮긴다.
   * 옮기면서 남은 변경이 저장되고, 지운 뒤에 늦게 도착한 저장은 실패로 끝나 캔버스가 되살아나지 않는다
   */
  const confirmDelete = async () => {
    if (!pendingDelete) return
    const all = logs.data ?? []
    const target = pendingDelete
    setPendingDelete(null)
    if (target.kind === 'row') {
      if (target.row.canvasId === currentCanvasId) {
        const next = target.card.feedbackLogs.find(({ id }) => id !== target.row.id)
        if (next) onSelectCanvas(next.canvasId, { replace: true })
      }
      try {
        await deleteRow.mutateAsync(target.row)
        showToast({ id: 'log-delete', kind: 'info', message: `‘${target.row.name}’ 피드백을 삭제했어요` })
      } catch {
        showToast({ id: 'log-delete', kind: 'error', message: '피드백을 삭제하지 못했어요' })
      }
      return
    }
    if (target.card.feedbackLogs.some(({ canvasId }) => canvasId === currentCanvasId)) {
      const next = all.find(({ id }) => id !== target.card.id)?.feedbackLogs[0]
      if (next) onSelectCanvas(next.canvasId, { replace: true })
    }
    try {
      await deleteCard.mutateAsync(target.card)
      showToast({ id: 'log-delete', kind: 'info', message: `‘${target.card.name}’ 로그를 삭제했어요` })
    } catch {
      showToast({ id: 'log-delete', kind: 'error', message: '로그를 삭제하지 못했어요' })
    }
  }

  const onSearchKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') closeSearch()
  }

  const searching = query.trim() !== ''
  const cards = filterProjectLogs(logs.data ?? [], query)

  return (
    <section className={styles.panel} aria-labelledby="feedback-logs-title">
      <div className={styles.header}>
        <h2 id="feedback-logs-title" className={styles.title}>
          피드백 로그
        </h2>
        <div className={styles.actions}>
          <IconButton
            label="로그 검색"
            icon={searchIcon}
            aria-expanded={searchOpen}
            onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
          />
          <IconButton label="로그 추가" icon={plusIcon} onClick={addCard} />
        </div>
      </div>
      {searchOpen && (
        <label className={styles.search}>
          <img src={searchSmallIcon} alt="" />
          <input
            className={styles.searchInput}
            type="search"
            placeholder="검색"
            aria-label="로그 이름으로 검색"
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onSearchKeyDown}
          />
        </label>
      )}
      {logs.isError && (
        <p className={styles.message} role="alert">
          로그를 불러오지 못했어요.
        </p>
      )}
      {searching && cards.length === 0 && <p className={styles.message}>검색 결과가 없어요.</p>}
      <ul className={styles.cards}>
        {cards.map((card) => (
          <ProjectLogCard
            key={card.id}
            projectId={projectId}
            card={card}
            viewer={viewer}
            currentCanvasId={currentCanvasId}
            cardCount={logs.data?.length ?? 0}
            collapsed={!searching && collapsedIds.has(card.id)}
            editingId={editingId}
            onToggle={() => setCollapsed(card.id, !collapsedIds.has(card.id))}
            onSelectCanvas={onSelectCanvas}
            onAddRow={() => addRow(card)}
            onStartEditing={setEditingId}
            onStopEditing={() => setEditingId(null)}
            onRenameCard={(name) => renameCard.mutate({ id: card.id, name })}
            onRenameRow={(id, name) => renameRow.mutate({ id, name })}
            onChangeStatus={(id, status) => changeStatus.mutate({ id, status })}
            onDeleteCard={() => setPendingDelete({ kind: 'card', card })}
            onDeleteRow={(row) => setPendingDelete({ kind: 'row', card, row })}
          />
        ))}
      </ul>
      {pendingDelete?.kind === 'card' && (
        <ConfirmDialog
          title="로그를 삭제할까요?"
          message={`‘${pendingDelete.card.name}’와 안의 피드백 ${pendingDelete.card.feedbackLogs.length}개, 각 피드백의 이미지·그림·핀이 모두 삭제되고 되돌릴 수 없어요.`}
          confirmLabel="삭제"
          onConfirm={confirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
      {pendingDelete?.kind === 'row' && (
        <ConfirmDialog
          title="피드백을 삭제할까요?"
          message={`‘${pendingDelete.row.name}’의 이미지·그림·핀이 모두 삭제되고 되돌릴 수 없어요.`}
          confirmLabel="삭제"
          onConfirm={confirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </section>
  )
}
