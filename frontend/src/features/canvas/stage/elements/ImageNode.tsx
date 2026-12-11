import { memo, useEffect, useState } from 'react'
import { Image } from 'react-konva'
import type { ImageElement } from '../../model/types'
import { decodedLocalImage } from '../../upload/localImageStore'

function useLoadedImage(url: string | undefined) {
  const [loaded, setLoaded] = useState<{ url: string; image: HTMLImageElement } | null>(null)

  useEffect(() => {
    if (!url) return
    const image = new window.Image()
    image.decoding = 'async'
    image.onload = () => setLoaded({ url, image })
    image.src = url
    return () => {
      image.onload = null
    }
  }, [url])

  // URL 이 바뀌어도(만료 후 재발급) 새 이미지가 뜰 때까지 이전 이미지를 보여준다.
  // 방금 올린 이미지는 이미 디코딩한 원본을 바로 써서 올린 뒤 빈 프레임이 없게 한다
  return loaded?.image ?? decodedLocalImage(url)
}

/** 이미지 요소 하나. URL 을 받지 못했거나 불러오는 중이면 그리지 않는다 */
export const ImageNode = memo(function ImageNode({ element, url }: { element: ImageElement; url?: string }) {
  const image = useLoadedImage(url)
  if (!image) return null
  return (
    <Image
      id={element.id}
      name="element image"
      image={image}
      x={element.x}
      y={element.y}
      width={element.width}
      height={element.height}
      rotation={element.rotation}
      scaleX={element.scaleX}
      scaleY={element.scaleY}
      opacity={element.opacity}
      perfectDrawEnabled={false}
    />
  )
})
