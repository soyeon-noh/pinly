import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import logo from '../assets/icons/logo.svg'
import panelToggleIcon from '../assets/icons/panel-toggle.svg'
import {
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
import { CommentPanel } from '../features/comment'
import { canEditLog, FeedbackLogPanel, useProjectLogsQuery, type LogViewer } from '../features/feedback'
import { ProjectTitle, ShareButton, useCurrentUserQuery, useProjectsQuery } from '../features/project'
import { NotFoundError } from '../shared/api'
import { IconButton } from '../shared/ui/IconButton'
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
  const row = logs.data?.flatMap((card) => card.feedbackLogs).find((log) => log.canvasId === canvasId)
  const editable = row !== undefined && canEditLog(row, viewer)
  // 권한을 모르는 채 캔버스를 열면 잠깐 읽기 전용이 되어 그 사이의 편집이 사라진다. 다 알고 나서 연다
  const permissionKnown = viewer !== null && !logs.isPending
  const creatorName = project?.members.find(({ id }) => id === row?.createdBy)?.name ?? '다른 사람'
  const permissionNotice = `${creatorName}님이 만든 피드백이라 만든 사람과 프로젝트 마스터만 고칠 수 있어요. 상태는 바꿀 수 있어요.`
  // 다른 기능의 툴(댓글 등)은 Phase 6 부터 이 목록에 붙인다
  const [allTools] = useState(createBuiltInTools)
  const readOnly = useDocumentReadOnly()
  const hasArtwork = useHasArtwork()
  // 원고가 없거나 고칠 수 없으면 선택·손만 쓴다. 나머지 자리는 툴바에 비활성으로 남는다 (PRD 4.8)
  const canEditArtwork = hasArtwork && !readOnly
  const tools = useMemo(
    () => (canEditArtwork ? allTools : allTools.filter((tool) => !tool.editsDocument)),
    [allTools, canEditArtwork],
  )
  const [panelCollapsed, setPanelCollapsed] = useState(false)
  const upload = useImageUpload({ projectId, canvasId, enabled: canvas.isSuccess && !readOnly })
  // 참고 이미지 팝업은 원고가 있을 때만 연다. 원고는 빈 캔버스의 드롭존으로 올린다
  const toggleImagePopup = canEditArtwork ? upload.popup.toggle : undefined
  useCanvasShortcuts(tools, canvas.isSuccess && permissionKnown, { onImage: toggleImagePopup })

  // 쓸 수 없게 된 툴에 머물지 않는다
  useEffect(() => {
    if (!canEditArtwork) useToolStore.getState().setActiveTool('select')
  }, [canEditArtwork])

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
      <main className={styles.workspace} data-dragging={upload.drag ? (hasArtwork ? 'reference' : 'artwork') : undefined} {...upload.dropTargetProps}>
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
              tools={tools}
            />
            {!hasArtwork && <CanvasDropzone onPick={upload.openFilePicker} uploading={upload.uploading} />}
            {upload.drag && hasArtwork && <DropHint drag={upload.drag} />}
            {/* 툴바 위에 뜨는 것들: 토스트, 업로드 팝업, 펜 설정 (아래에서 위로) */}
            <div className={styles.aboveToolbar}>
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
          </>
        )}
      </main>
      <CommentPanel />
    </div>
  )
}
