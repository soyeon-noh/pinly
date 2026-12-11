/** 브라우저에서 읽은, 아직 올리지 않은 이미지 파일 */
export interface LocalImage {
  /** objectURL. 다 쓰면 revoke 해야 한다 */
  url: string
  image: HTMLImageElement
  width: number
  height: number
}

/** 파일을 이미지로 읽는다. 디코딩에 실패하면 null — 손상된 파일이다 */
export function readLocalImage(file: Blob): Promise<LocalImage | null> {
  const url = URL.createObjectURL(file)
  const image = new Image()
  return new Promise((resolve) => {
    image.onload = () => resolve({ url, image, width: image.naturalWidth, height: image.naturalHeight })
    image.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(null)
    }
    image.src = url
  })
}
