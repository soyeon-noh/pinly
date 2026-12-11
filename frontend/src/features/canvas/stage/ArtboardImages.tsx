import { useMemo } from 'react'
import { useAssetUrls } from '../api/assetQueries'
import { useDocumentStore } from '../model/documentStore'
import type { CanvasElement, ImageElement } from '../model/types'
import { useLocalImageStore } from '../upload/localImageStore'
import { ImageNode } from './elements/ImageNode'

const NO_ELEMENTS: CanvasElement[] = []

/** artboard-layer 의 이미지들. 문서의 S3 키를 모아 URL 을 한 번에 받는다 */
export function ArtboardImages({ projectId }: { projectId: string }) {
  const elements = useDocumentStore((state) => state.document?.elements ?? NO_ELEMENTS)
  const images = useMemo(
    () => elements.filter((element): element is ImageElement => element.type === 'image'),
    [elements],
  )
  const urls = useAssetUrls(projectId, images.map((image) => image.s3Key))
  // 방금 올린 이미지는 다운로드 URL 을 받기 전까지 내 브라우저의 원본으로 그린다
  const localUrls = useLocalImageStore((state) => state.localUrls)
  return images.map((image) => (
    <ImageNode key={image.id} element={image} url={urls[image.s3Key] ?? localUrls[image.s3Key]} />
  ))
}
