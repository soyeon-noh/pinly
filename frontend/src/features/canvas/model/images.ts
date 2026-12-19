import type { Point, Size } from '../../../shared/lib/geometry'
import { elementBase, newElementId } from './elementFactory'
import type { CanvasDocument, CanvasElement, ImageElement } from './types'

/** 브라우저 캔버스가 그릴 수 있는 한 변의 한계. 넘으면 원고가 그려지지 않는다 */
export const MAX_IMAGE_SIDE = 16384

/** 받는 형식과 용량. 시안 기준 PNG, JPG · 최대 20MB (PRD 4.9, `[TO CONFIRM]`) */
export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg'] as const
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024

/** 참고 이미지는 원고 너비의 이 비율을 넘지 않게 줄여 놓는다 (PRD 4.9) */
export const REFERENCE_MAX_WIDTH_RATIO = 0.3

/** 형식·용량이 맞지 않을 때의 안내. 시안의 업로드 실패 토스트 문구다 */
export const UNSUPPORTED_IMAGE_MESSAGE = '올리지 못했어요 · PNG, JPG만 최대 20MB까지 가능해요'

/** 업로드를 마친 이미지 */
export interface UploadedImage {
  s3Key: string
  naturalWidth: number
  naturalHeight: number
}

/** 형식·용량이 맞지 않으면 안내 문구, 올릴 수 있으면 null */
export function checkImageFile({ type, size }: Pick<File, 'type' | 'size'>): string | null {
  const typeOk = (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(type)
  return typeOk && size <= MAX_IMAGE_BYTES ? null : UNSUPPORTED_IMAGE_MESSAGE
}

/** 브라우저가 그릴 수 없을 만큼 크면 안내 문구 */
export function checkImageSize({ width, height }: Size): string | null {
  return width > MAX_IMAGE_SIDE || height > MAX_IMAGE_SIDE
    ? `올리지 못했어요 · 가로세로 ${MAX_IMAGE_SIDE.toLocaleString('ko-KR')}px 이하만 가능해요 (지금 ${width}×${height}px)`
    : null
}

/** 문서의 원고. 가장 먼저 올린 이미지다 */
export const findArtwork = (document: CanvasDocument) =>
  document.elements.find((element): element is ImageElement => element.type === 'image')

/**
 * 옮기거나 크기를 바꿀 수 있는 요소인지.
 * 원고는 (0, 0)·배율 1 에 고정한다 — 핀 좌표가 원고 픽셀 좌표라서 원고가 움직이면 핀이 엉뚱한 곳을 가리킨다.
 * 원고는 지울 수도 없다 (`isRemovable`)
 */
export const isTransformable = (document: CanvasDocument, element: CanvasElement) =>
  !element.locked && element.id !== findArtwork(document)?.id

/**
 * 지울 수 있는 요소인지. 원고(아트워크)는 지우지 않는다 (PRD: "아트워크 삭제는 없다. 라운드 전체 삭제는
 * 좌측 패널의 피드백 삭제로 한다", 12/20 사용자 결정). 원고를 지우면 그 위의 핀이 가리킬 곳이 사라진다
 */
export const isRemovable = (document: CanvasDocument, element: CanvasElement) =>
  element.id !== findArtwork(document)?.id

/**
 * 이미지를 문서에 넣는다 (계획 §3-7).
 * - 원고가 없으면 이 이미지가 원고다. 아트보드를 원고 원본 크기로 맞추고 (0, 0)·배율 1 에 둔다
 * - 원고가 있으면 참고 이미지다. center 에 두고, 원고 너비의 30% 보다 넓으면 줄여서 보여준다. 판 크기는 그대로
 * 이미지는 마지막 이미지 바로 뒤에 넣어 배열 순서가 보이는 순서(이미지 → 선)와 맞게 한다.
 */
export function addImageToDocument(
  document: CanvasDocument,
  image: UploadedImage,
  center: Point,
  id = newElementId(),
): CanvasDocument {
  const { s3Key, naturalWidth, naturalHeight } = image
  const source = { s3Key, naturalWidth, naturalHeight }

  const artwork = findArtwork(document)
  if (!artwork) {
    const first: ImageElement = {
      ...elementBase(0, 0, id),
      type: 'image',
      ...source,
      width: naturalWidth,
      height: naturalHeight,
    }
    return {
      ...document,
      stage: { ...document.stage, width: naturalWidth, height: naturalHeight },
      elements: [first, ...document.elements],
    }
  }

  const scale = Math.min(1, (artwork.width * REFERENCE_MAX_WIDTH_RATIO) / naturalWidth)
  const width = Math.max(1, Math.round(naturalWidth * scale))
  const height = Math.max(1, Math.round(naturalHeight * scale))
  const reference: ImageElement = {
    ...elementBase(Math.round(center.x - width / 2), Math.round(center.y - height / 2), id),
    type: 'image',
    ...source,
    width,
    height,
  }
  const lastImage = document.elements.findLastIndex((element) => element.type === 'image')
  const elements = [...document.elements]
  elements.splice(lastImage + 1, 0, reference)
  return { ...document, elements }
}

