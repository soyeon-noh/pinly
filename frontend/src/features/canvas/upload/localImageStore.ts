import { create } from 'zustand'
import type { LocalImage } from './readLocalImage'

interface LocalImageState {
  /**
   * 방금 올린 이미지의 S3 키 → 내 브라우저에 있는 원본 objectURL.
   * 다운로드 URL 을 받기 전에도 바로 그려서 올린 뒤 이미지가 늦게 뜨는 공백을 없앤다
   */
  localUrls: Record<string, string>
  /** 다 올렸다. 문서에 넣는 것과 같은 틱에 불러야 한다 */
  remember(local: LocalImage, s3Key: string): void
  /** 캔버스를 떠난다. 원본 URL 을 모두 놓아준다 */
  clear(): void
}

/** 이미 디코딩한 원본 이미지. 같은 URL 을 다시 디코딩하지 않고 바로 쓴다 */
const decodedImages = new Map<string, HTMLImageElement>()
export const decodedLocalImage = (url: string | undefined) => (url ? decodedImages.get(url) : undefined)

export const useLocalImageStore = create<LocalImageState>()((set, get) => ({
  localUrls: {},
  remember: (local, s3Key) => {
    decodedImages.set(local.url, local.image)
    set(({ localUrls }) => ({ localUrls: { ...localUrls, [s3Key]: local.url } }))
  },
  clear: () => {
    for (const url of Object.values(get().localUrls)) {
      URL.revokeObjectURL(url)
      decodedImages.delete(url)
    }
    set({ localUrls: {} })
  },
}))
