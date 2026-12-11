import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import { screenToStage, type Point } from '../../../shared/lib/geometry'
import { dismissToast, showToast } from '../../../shared/ui/toastStore'
import { useAssetRepository } from '../api/assetRepository'
import { selectHasArtwork, useDocumentStore } from '../model/documentStore'
import { ACCEPTED_IMAGE_TYPES, checkImageFile, checkImageSize } from '../model/images'
import { useSelectionStore } from '../model/selectionStore'
import { useToolStore } from '../tools/toolStore'
import { useViewportStore } from '../viewport/viewportStore'
import { useLocalImageStore } from './localImageStore'
import { readLocalImage } from './readLocalImage'

/** 여러 장을 한 번에 올리면 겹치지 않게 조금씩 비켜 놓는다 (stage px) */
const CASCADE_PX = 24
/** 업로드 중·실패 토스트는 한 자리에서 바뀐다 */
const UPLOAD_TOAST_ID = 'image-upload'

const isFileDrag = (event: DragEvent) => event.dataTransfer.types.includes('Files')
/** 끌고 있는 파일 수. 끄는 동안엔 파일 내용은 못 읽고 개수·형식만 안다 (브라우저에 따라 0) */
const draggedFileCount = (event: DragEvent) =>
  [...event.dataTransfer.items].filter((item) => item.kind === 'file').length

/** 캔버스에 파일을 끌고 있는 상태 (Figma D3) */
export interface ImageDrag {
  /** 캔버스 컨테이너 기준 포인터 위치 */
  point: Point
  count: number
}

interface UseImageUploadOptions {
  projectId: string
  canvasId: string
  /** 문서를 불러오지 않았거나 읽기 전용이면 끈다 */
  enabled: boolean
}

/**
 * 이미지 업로드 — 파일 선택, 드래그 앤 드롭 (PRD 4.5·4.9).
 * 파일은 저장소에 올리고 문서에는 S3 키만 넣는다. 여러 장이면 순서대로 올리고, 원고가 없으면 첫 장이 원고가 된다.
 * 참고 이미지는 팝업으로 올리면 화면 가운데, 캔버스에 놓으면 놓은 지점에 두고, 올리자마자 선택한다.
 * 붙여넣기(⌘V)는 이미지 업로드가 아니라 복사한 요소를 붙여넣는 데 쓴다 (PRD 4.8).
 */
export function useImageUpload({ projectId, canvasId, enabled }: UseImageUploadOptions) {
  const repository = useAssetRepository()
  const inputRef = useRef<HTMLInputElement>(null)
  const canvasIdRef = useRef(canvasId)
  const [uploading, setUploading] = useState(false)
  const [drag, setDrag] = useState<ImageDrag | null>(null)
  // 팝업을 연 캔버스. 다른 행으로 옮기면 저절로 닫힌 것으로 본다
  const [popupCanvasId, setPopupCanvasId] = useState<string | null>(null)
  const popupOpen = enabled && popupCanvasId === canvasId
  const closePopup = useCallback(() => setPopupCanvasId(null), [])

  useEffect(() => {
    canvasIdRef.current = canvasId
  }, [canvasId])

  // 화면을 떠나면 남은 업로드 토스트를 치운다
  useEffect(() => () => dismissToast(UPLOAD_TOAST_ID), [])

  /** @param dropPoint 캔버스 컨테이너 기준 화면 좌표. 없으면 화면 가운데에 둔다 */
  const uploadFiles = async (files: File[], dropPoint?: Point) => {
    if (!enabled || files.length === 0 || uploading) return
    const startedOn = canvasId
    closePopup()
    setUploading(true)
    showToast({ id: UPLOAD_TOAST_ID, kind: 'loading', message: '이미지를 올리는 중이에요' })
    let error: string | null = null
    const referenceIds: string[] = []
    try {
      for (const [index, file] of files.entries()) {
        const fileError = checkImageFile(file)
        if (fileError) {
          error = fileError
          continue
        }
        const local = await readLocalImage(file)
        const sizeError = local ? checkImageSize(local) : '올리지 못했어요 · 이미지를 읽을 수 없어요'
        if (!local || sizeError) {
          if (local) URL.revokeObjectURL(local.url)
          error = sizeError
          continue
        }
        let s3Key: string
        try {
          ;({ s3Key } = await repository.uploadImage(projectId, file))
        } catch (uploadError) {
          URL.revokeObjectURL(local.url)
          throw uploadError
        }
        // 올리는 동안 다른 행으로 옮겼다면 그 행의 문서에 넣지 않는다
        if (canvasIdRef.current !== startedOn) {
          URL.revokeObjectURL(local.url)
          return
        }

        const { containerSize, viewport } = useViewportStore.getState()
        const anchor = dropPoint ?? { x: (containerSize?.width ?? 0) / 2, y: (containerSize?.height ?? 0) / 2 }
        const center = screenToStage(anchor, viewport)
        const offset = index * CASCADE_PX
        const documentStore = useDocumentStore.getState()
        const isReference = selectHasArtwork(documentStore)
        const id = documentStore.addImage(
          { s3Key, naturalWidth: local.width, naturalHeight: local.height },
          { x: center.x + offset, y: center.y + offset },
        )
        // 다운로드 URL 을 받기 전에도 내 브라우저의 원본으로 바로 그린다
        useLocalImageStore.getState().remember(local, s3Key)
        if (id && isReference) referenceIds.push(id)
      }
    } catch {
      error = '올리지 못했어요 · 잠시 후 다시 시도해 주세요'
    } finally {
      setUploading(false)
    }

    if (error) showToast({ id: UPLOAD_TOAST_ID, kind: 'error', message: error })
    else dismissToast(UPLOAD_TOAST_ID)

    // 참고 이미지는 올리자마자 선택해 바로 옮기거나 크기를 바꿀 수 있게 한다 (원고는 선택하지 않는다)
    if (referenceIds.length > 0) {
      useToolStore.getState().setActiveTool('select')
      useSelectionStore.getState().select(referenceIds)
    }
  }

  const dropTargetProps = enabled
    ? {
        onDragEnter: (event: DragEvent) => {
          // 업로드 팝업의 드롭존은 따로 받는다 (Figma D2: 캔버스 테두리 없이 드롭존만 강조)
          if ((event.target as Element).closest?.('[data-upload-dropzone]')) setDrag(null)
        },
        onDragOver: (event: DragEvent) => {
          if (!isFileDrag(event)) return
          event.preventDefault()
          event.dataTransfer.dropEffect = 'copy'
          const bounds = event.currentTarget.getBoundingClientRect()
          const next = {
            point: { x: Math.round(event.clientX - bounds.left), y: Math.round(event.clientY - bounds.top) },
            count: draggedFileCount(event),
          }
          // dragover 는 가만히 있어도 계속 오므로 바뀔 때만 다시 그린다
          setDrag((current) =>
            current?.point.x === next.point.x && current.point.y === next.point.y && current.count === next.count
              ? current
              : next,
          )
        },
        onDragLeave: (event: DragEvent) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDrag(null)
        },
        onDrop: (event: DragEvent) => {
          if (!isFileDrag(event)) return
          event.preventDefault()
          setDrag(null)
          const bounds = event.currentTarget.getBoundingClientRect()
          void uploadFiles([...event.dataTransfer.files], {
            x: event.clientX - bounds.left,
            y: event.clientY - bounds.top,
          })
        },
      }
    : {}

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept={ACCEPTED_IMAGE_TYPES.join(',')}
      multiple
      hidden
      data-testid="image-file-input"
      onChange={(event) => {
        void uploadFiles([...(event.target.files ?? [])])
        // 같은 파일을 다시 골라도 change 가 오도록 비운다
        event.target.value = ''
      }}
    />
  )

  const openFilePicker = enabled ? () => inputRef.current?.click() : undefined

  return {
    fileInput,
    /** 파일 선택 창을 연다 (빈 캔버스의 드롭존, 팝업의 "파일에서 선택") */
    openFilePicker,
    dropTargetProps,
    /** 캔버스에 파일을 끌고 있으면 포인터 위치와 파일 수 */
    drag,
    uploading,
    popup: {
      open: popupOpen,
      toggle: enabled ? () => setPopupCanvasId((open) => (open === canvasId ? null : canvasId)) : undefined,
      close: closePopup,
      /** 팝업 안에 놓은 파일은 화면 가운데에 둔다 */
      uploadFiles: (files: File[]) => void uploadFiles(files),
      openFilePicker,
    },
  }
}
