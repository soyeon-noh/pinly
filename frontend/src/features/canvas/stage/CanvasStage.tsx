import type Konva from 'konva'
import type { KonvaEventObject } from 'konva/lib/Node'
import { Profiler, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Layer, Rect, Stage } from 'react-konva'
import { countCommit, getCommitCount } from '../debug/commitCounter'
import { installDebugHook } from '../debug/installDebugHook'
import { documentBounds } from '../model/bounds'
import { useDocumentStore, useHasArtwork } from '../model/documentStore'
import { useSelectionStore } from '../model/selectionStore'
import type { CanvasDocument } from '../model/types'
import { selectEffectiveToolId, useToolStore } from '../tools/toolStore'
import type { Tool } from '../tools/types'
import { useToolDispatcher } from '../tools/useToolDispatcher'
import { useLocalImageStore } from '../upload/localImageStore'
import { interpretWheel } from '../viewport/navigation'
import { useViewportStore } from '../viewport/viewportStore'
import { ArtboardImages } from './ArtboardImages'
import { ContentElements } from './ContentElements'
import { HoverOutline } from './HoverOutline'
import { SelectionTransformer } from './SelectionTransformer'
import { syncHitTolerance } from './hitTolerance'
import styles from './CanvasStage.module.css'

interface CanvasStageProps {
  /** 서버에서 불러온 문서. 마운트 때 한 번 documentStore 에 넣고, 이후 편집은 스토어가 맡는다 */
  initialDocument: CanvasDocument
  /** 이미지 URL 을 받을 때 쓴다 */
  projectId: string
  /** 이 사람이 이 캔버스를 고칠 수 있는가 (남이 만든 로그면 false) */
  editable: boolean
  tools: Tool[]
}

/**
 * 캔버스 스테이지. 레이어 4단 구성 (계획 §3-1):
 * - artboard-layer  배경 + 이미지
 * - content-layer   텍스트·드로잉. 팬·줌 중에는 히트 판정을 끈다 (F-3)
 * - draft-layer     그리는 중인 선. 그리기 툴이 직접 다룬다 — React 가 렌더하지 않는다 (F-4)
 * - ui-layer        선택 테두리(Transformer)와 범위 선택 사각형
 */
export function CanvasStage({ initialDocument, projectId, editable, tools }: CanvasStageProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<Konva.Stage>(null)
  const contentLayerRef = useRef<Konva.Layer>(null)
  /** 마지막으로 화면에 맞춘 아트보드 크기 */
  const fittedSizeRef = useRef<string | null>(null)

  const document = useDocumentStore((state) => state.document)
  const hasArtwork = useHasArtwork()
  const containerSize = useViewportStore((state) => state.containerSize)
  const viewport = useViewportStore((state) => state.viewport)
  const isNavigating = useViewportStore((state) => state.isNavigating)
  const effectiveToolId = useToolStore(selectEffectiveToolId)
  const activeToolId = useToolStore((state) => state.activeToolId)
  const { handlers, activeTool } = useToolDispatcher(stageRef, tools)

  // 저장하면 쿼리 캐시의 문서가 바뀐다. 그때 다시 불러오면 되돌리기 기록과 줌이 사라지므로 처음 값만 쓴다
  const [firstDocument] = useState(initialDocument)

  // 마운트마다 문서와 뷰포트를 새로 시작한다. 아래 effect 들보다 먼저 선언해야 순서가 맞다
  useLayoutEffect(() => {
    fittedSizeRef.current = null
    useViewportStore.getState().reset()
    useDocumentStore.getState().load(firstDocument)
    useSelectionStore.getState().clear()
    return () => {
      useViewportStore.getState().reset()
      useDocumentStore.getState().reset()
      useSelectionStore.getState().clear()
      useLocalImageStore.getState().clear()
    }
  }, [firstDocument])

  // 문서를 불러온 다음에 권한을 알린다 (load 가 읽기 전용 상태를 새로 정하므로 순서가 중요하다)
  useLayoutEffect(() => {
    useDocumentStore.getState().setEditPermission(editable)
  }, [editable, firstDocument])

  const artboardWidth = document?.stage.width
  const artboardHeight = document?.stage.height
  useLayoutEffect(() => {
    if (artboardWidth === undefined || artboardHeight === undefined) return
    useViewportStore.getState().setArtboardSize({ width: artboardWidth, height: artboardHeight })
  }, [artboardWidth, artboardHeight])

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container) return
    const { setContainerSize } = useViewportStore.getState()
    // 첫 크기는 바로 잰다. ResizeObserver 는 다음 그리기 때 불려 첫 화면이 한 프레임 비고,
    // 화면에 안 보이는 탭에서는 그리기 자체가 미뤄진다
    const { width, height } = container.getBoundingClientRect()
    setContainerSize({ width, height })

    const observer = new ResizeObserver(([entry]) => {
      setContainerSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  // 처음 열 때, 그리고 아트보드 크기가 바뀔 때(첫 원고 업로드·되돌리기) 화면에 맞춘다.
  // 창 크기만 바뀌면 사용자가 정한 줌·위치를 유지한다
  useLayoutEffect(() => {
    if (!containerSize || artboardWidth === undefined) return
    const size = `${artboardWidth}x${artboardHeight}`
    if (fittedSizeRef.current === size) return
    fittedSizeRef.current = size
    useViewportStore.getState().fit()
  }, [containerSize, artboardWidth, artboardHeight])

  // 이동 한계: 아트보드와 요소 전체 (판 밖의 참고 이미지·선 포함)
  useLayoutEffect(() => {
    if (document) useViewportStore.getState().setContentBounds(documentBounds(document))
  }, [document])

  // 다른 툴을 고르면 선택을 푼다 (Space 로 잠깐 손 툴이 될 때는 유지)
  useEffect(() => {
    if (activeToolId !== 'select') useSelectionStore.getState().clear()
  }, [activeToolId])

  // 되돌리기 등으로 사라진 요소는 선택에서 뺀다
  const elementList = document?.elements
  useEffect(() => {
    const selection = useSelectionStore.getState()
    if (!elementList || selection.selectedIds.length === 0) return
    const remaining = selection.selectedIds.filter((id) => elementList.some((element) => element.id === id))
    if (remaining.length !== selection.selectedIds.length) selection.select(remaining)
  }, [elementList])

  // 줌이 끝나면(그리고 요소가 바뀌면) 선의 히트 폭을 화면 기준으로 맞춘다
  const elements = document?.elements
  useEffect(() => {
    const layer = contentLayerRef.current
    if (!layer || isNavigating) return
    syncHitTolerance(layer, viewport.scale)
  }, [viewport.scale, isNavigating, elements])

  useEffect(
    () =>
      installDebugHook({
        getStage: () => stageRef.current,
        getDocument: () => useDocumentStore.getState().document,
        getViewport: () => useViewportStore.getState().viewport,
        getCommitCount,
      }),
    [],
  )

  const handleWheel = (event: KonvaEventObject<WheelEvent>) => {
    // 막지 않으면 ⌘/Ctrl + 휠·핀치가 캔버스 대신 브라우저 페이지를 확대한다
    event.evt.preventDefault()
    const pointer = stageRef.current?.getPointerPosition()
    if (!pointer) return

    const store = useViewportStore.getState()
    const action = interpretWheel(event.evt)
    if (action.kind === 'zoom') store.zoomAt(pointer, action.factor)
    else store.panBy(action.dx, action.dy)
    store.pulseNavigating()
  }

  const effectiveTool = tools.find((tool) => tool.id === effectiveToolId)
  const cursor = activeTool
    ? (activeTool.activeCursor ?? activeTool.cursor)
    : (effectiveTool?.cursor ?? 'default')

  const content = (
    <div ref={containerRef} className={styles.container} style={{ cursor }} data-testid="canvas-stage">
      {containerSize && document && (
        <Stage
          ref={stageRef}
          width={containerSize.width}
          height={containerSize.height}
          x={viewport.x}
          y={viewport.y}
          scaleX={viewport.scale}
          scaleY={viewport.scale}
          onWheel={handleWheel}
          {...handlers}
        >
          {/* 이미지는 선택 툴일 때만 집을 수 있다. 그리기 중에는 히트 판정을 아낀다 */}
          <Layer name="artboard-layer" listening={effectiveToolId === 'select' && !isNavigating}>
            <Rect
              name="artboard"
              listening={false}
              visible={hasArtwork}
              width={document.stage.width}
              height={document.stage.height}
              fill={document.stage.background}
            />
            <ArtboardImages projectId={projectId} />
          </Layer>
          <Layer ref={contentLayerRef} name="content-layer" listening={!isNavigating}>
            <ContentElements />
          </Layer>
          <Layer name="draft-layer" listening={false} />
          <Layer name="ui-layer">
            <HoverOutline />
            <SelectionTransformer />
          </Layer>
        </Stage>
      )}
    </div>
  )

  // 개발 빌드에서만 커밋 횟수를 센다 — 완료 기준 "그리는 중 React 커밋 0회" 확인용
  return import.meta.env.DEV ? (
    <Profiler id="canvas-stage" onRender={countCommit}>
      {content}
    </Profiler>
  ) : (
    content
  )
}
