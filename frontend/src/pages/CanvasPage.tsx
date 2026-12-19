import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import logo from '../assets/icons/logo.svg'
import panelToggleIcon from '../assets/icons/panel-toggle.svg'
import {
  CanvasContextMenu,
  CanvasDropzone,
  CanvasSaveStatus,
  CanvasStage,
  createBuiltInTools,
  DrawStylePicker,
  ImageUploadPopover,
  Toolbar,
  useCanvasQuery,
  useCanvasShortcuts,
  useDocumentReadOnly,
  useHasArtwork,
  DropHint,
  useImageUpload,
  useToolStore,
} from '../features/canvas'
import {
  CommentPanel,
  createPinTool,
  PinGuide,
  PinLayer,
  setPinsHidden,
  usePinShortcuts,
  usePinsQuery,
  usePinUiStore,
} from '../features/comment'
import { canEditLog, FeedbackLogPanel, STATUS_MENU_EDGE_ATTR, useProjectLogsQuery, type LogViewer } from '../features/feedback'
import { ProjectTitle, ShareButton, useCurrentUserQuery, useProjectsQuery } from '../features/project'
import { NotFoundError } from '../shared/api'
import { IconButton } from '../shared/ui/IconButton'
import { MenuItem, type MenuPoint } from '../shared/ui/PopoverMenu'
import { Toasts } from '../shared/ui/Toasts'
import styles from './CanvasPage.module.css'

/** 캔버스 작업 공간. 기능(canvas·comment·feedback·project)을 끼워 맞추는 곳 */
export function CanvasPage() {
  const { projectId = '', canvasId = '' } = useParams()
  const navigate = useNavigate()
  const canvas = useCanvasQuery(canvasId)

  // 권한: 행을 만든 사람과 프로젝트 마스터만 이 캔버스를 고친다 (계획 §8-1)
  const project = useProjectsQuery().data?.find(({ id }) => id === projectId)
  const userId = useCurrentUserQuery().data?.id
  const viewer: LogViewer | null =
    project && userId ? { userId, isProjectOwner: project.ownerId === userId } : null
  const logs = useProjectLogsQuery(projectId)
  const card = logs.data?.find((log) => log.feedbackLogs.some((row) => row.canvasId === canvasId))
  const row = card?.feedbackLogs.find((log) => log.canvasId === canvasId)
  // 카드의 맨 위(최신) 행이 아니면 이전 라운드다. 보기만 한다 (시안 우측 패널 9, 529:3008)
  const isPreviousRound = card !== undefined && row !== undefined && card.feedbackLogs[0].id !== row.id
  const editable = row !== undefined && !isPreviousRound && canEditLog(row, viewer)
  // 권한을 모르는 채 캔버스를 열면 잠깐 읽기 전용이 되어 그 사이의 편집이 사라진다. 다 알고 나서 연다
  const permissionKnown = viewer !== null && !logs.isPending
  const nameOf = (id: string) => project?.members.find((member) => member.id === id)?.name ?? '알 수 없음'
  const creatorName = row?.createdBy ? nameOf(row.createdBy) : '다른 사람'
  const permissionNotice = `${creatorName}님이 만든 피드백이라 만든 사람과 프로젝트 마스터만 고칠 수 있어요. 상태는 바꿀 수 있어요.`
  const [allTools] = useState(() => [createPinTool(), ...createBuiltInTools()])
  const readOnly = useDocumentReadOnly()
  const hasArtwork = useHasArtwork()
  // 원고가 없거나 고칠 수 없으면 선택·손만 쓴다. 나머지 자리는 툴바에 비활성으로 남는다 (PRD 4.8)
  const canEditArtwork = hasArtwork && !readOnly
  // 핀은 원고가 있으면 누구나 남긴다. 이전 라운드에서는 남기지 않는다
  const canPin = hasArtwork && !isPreviousRound
  const tools = useMemo(
    () =>
      allTools.filter((tool) => {
        if (tool.id === 'comment') return canPin
        return canEditArtwork || !tool.editsDocument
      }),
    [allTools, canEditArtwork, canPin],
  )
  const [panelCollapsed, setPanelCollapsed] = useState(false)
  const upload = useImageUpload({ projectId, canvasId, enabled: canvas.isSuccess && !readOnly })
  // 참고 이미지 팝업은 원고가 있을 때만 연다. 원고는 빈 캔버스의 드롭존으로 올린다
  const toggleImagePopup = canEditArtwork ? upload.popup.toggle : undefined
  const workspaceReady = canvas.isSuccess && permissionKnown
  useCanvasShortcuts(tools, workspaceReady, { onImage: toggleImagePopup })
  usePinShortcuts(workspaceReady)

  const pins = usePinsQuery(canvasId)
  const pinsHidden = usePinUiStore((state) => state.hidden)
  const activeToolId = useToolStore((state) => state.activeToolId)
  const spaceHeld = useToolStore((state) => state.spaceHeld)
  const [contextMenu, setContextMenu] = useState<{ canvasId: string; point: MenuPoint } | null>(null)

  // 캔버스를 바꾸면 열린 스레드·쓰던 핀·숨김을 비운다
  useEffect(() => {
    usePinUiStore.getState().reset()
  }, [canvasId])

  // 원고가 있는 캔버스를 열면 핀 툴로 시작한다 (시안: 툴바의 핀이 선택된 상태). 캔버스마다 한 번
  const pinDefaultedFor = useRef<string | null>(null)
  useEffect(() => {
    if (!canPin || pinDefaultedFor.current === canvasId) return
    pinDefaultedFor.current = canvasId
    useToolStore.getState().setActiveTool('comment')
  }, [canPin, canvasId])

  // 쓸 수 없게 된 툴에 머물지 않는다
  useEffect(() => {
    const { activeToolId: current, setActiveTool } = useToolStore.getState()
    if (!tools.some((tool) => tool.id === current)) setActiveTool('select')
  }, [tools])

  // 캔버스 빈 곳 우클릭 (시안 B7). 요소 우클릭 메뉴(B6)는 아직 없어 같은 메뉴를 띄운다
  const openContextMenu = (event: MouseEvent) => {
    if (!(event.target instanceof Element) || !event.target.closest('[data-testid="canvas-stage"]')) return
    event.preventDefault()
    setContextMenu({ canvasId, point: { x: event.clientX, y: event.clientY } })
  }

  const errorMessage =
    canvas.error instanceof NotFoundError
      ? '캔버스를 찾을 수 없어요. 주소를 확인해 주세요.'
      : '캔버스를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'

  return (
    <div className={styles.page}>
      {/* 접어도 카드 접힘·검색 상태가 남도록 내용을 지우지 않고 숨긴다 */}
      <aside
        className={panelCollapsed ? `${styles.leftPanel} ${styles.collapsed}` : styles.leftPanel}
        aria-label="프로젝트 패널"
        // 라운드 상태 메뉴를 이 패널 바로 바깥에 띄운다 (Figma 566:1755)
        {...{ [STATUS_MENU_EDGE_ATTR]: '' }}
      >
        <div className={styles.row}>
          {!panelCollapsed && (
            // 다른 프로젝트로 옮길 때는 로고를 눌러 홈으로 돌아간다
            <Link to="/" className={styles.logoLink} aria-label="pinly 홈">
              <img src={logo} alt="" className={styles.logo} />
            </Link>
          )}
          <IconButton
            label={panelCollapsed ? '패널 펼치기' : '패널 접기'}
            icon={panelToggleIcon}
            aria-expanded={!panelCollapsed}
            onClick={() => setPanelCollapsed((value) => !value)}
          />
        </div>
        <div className={styles.panelContent} hidden={panelCollapsed}>
          <div className={styles.row}>
            <ProjectTitle projectId={projectId} />
            <ShareButton />
          </div>
          <FeedbackLogPanel
            key={projectId}
            projectId={projectId}
            currentCanvasId={canvasId}
            viewer={viewer}
            onSelectCanvas={(id, options) => navigate(`/projects/${projectId}/canvases/${id}`, options)}
          />
        </div>
      </aside>
      <main
        className={styles.workspace}
        data-dragging={upload.drag ? (hasArtwork ? 'reference' : 'artwork') : undefined}
        onContextMenu={openContextMenu}
        {...upload.dropTargetProps}
      >
        {upload.fileInput}
        {(canvas.isPending || (canvas.isSuccess && !permissionKnown)) && (
          <p className={styles.status}>캔버스를 불러오는 중…</p>
        )}
        {canvas.isError && (
          <p className={styles.status} role="alert">
            {errorMessage}
          </p>
        )}
        {canvas.isSuccess && permissionKnown && (
          <>
            {/* 행을 바꾸면 줌·위치까지 새로 시작한다 */}
            <CanvasSaveStatus key={`save-${canvasId}`} canvasId={canvasId} permissionNotice={permissionNotice} />
            <CanvasStage
              key={canvasId}
              initialDocument={canvas.data.document}
              projectId={projectId}
              editable={editable}
              readOnlyReason={isPreviousRound ? 'round' : 'permission'}
              tools={tools}
            />
            {hasArtwork && pins.data && (
              <PinLayer
                key={`pins-${canvasId}`}
                canvasId={canvasId}
                pins={pins.data}
                viewer={viewer}
                nameOf={nameOf}
                readOnly={isPreviousRound}
                interactive={!spaceHeld && activeToolId !== 'draw'}
              />
            )}
            {!hasArtwork && <CanvasDropzone onPick={upload.openFilePicker} uploading={upload.uploading} />}
            {upload.drag && hasArtwork && <DropHint drag={upload.drag} />}
            {/* 툴바 위에 뜨는 것들: 토스트, 업로드 팝업, 펜 설정 (아래에서 위로) */}
            <div className={styles.aboveToolbar}>
              {/* 핀 툴일 때만 — 선택·손·그리기 툴에서 "클릭해 핀을 남겨 보세요"는 맞지 않는다 (12/20 사용자 결정) */}
              {canPin && activeToolId === 'comment' && !spaceHeld && pins.data?.length === 0 && !upload.drag && (
                <PinGuide />
              )}
              {upload.popup.open && canEditArtwork && (
                <ImageUploadPopover
                  onFiles={upload.popup.uploadFiles}
                  onPickFile={upload.popup.openFilePicker}
                  onClose={upload.popup.close}
                />
              )}
              <DrawStylePicker />
              <Toasts />
            </div>
            <Toolbar tools={tools} onImageClick={toggleImagePopup} imageOpen={(upload.popup.open || upload.drag !== null) && canEditArtwork} />
            {contextMenu?.canvasId === canvasId && (
              <CanvasContextMenu point={contextMenu.point} onClose={() => setContextMenu(null)}>
                <MenuItem
                  shortcut="⇧C"
                  disabled={!hasArtwork}
                  onSelect={() => {
                    setPinsHidden(!pinsHidden)
                    setContextMenu(null)
                  }}
                >
                  {pinsHidden ? '핀 보이게 하기' : '핀 숨기기'}
                </MenuItem>
              </CanvasContextMenu>
            )}
          </>
        )}
      </main>
      <CommentPanel
        key={canvasId}
        canvasId={canvasId}
        pins={canvas.isSuccess ? pins.data : undefined}
        hasArtwork={hasArtwork}
        roundName={row?.name ?? ''}
        readOnly={isPreviousRound}
        viewer={viewer}
        nameOf={nameOf}
      />
    </div>
  )
}
