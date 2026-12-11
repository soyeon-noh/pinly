import { useAssetUrls } from '../api/assetQueries'
import { useCanvasQuery } from '../api/queries'
import { findArtwork } from '../model/images'
import styles from './ArtworkThumbnail.module.css'

/** 캔버스 원고의 축소판. 원고가 없거나 아직 못 불러왔으면 아무것도 그리지 않는다 */
export function ArtworkThumbnail({ projectId, canvasId }: { projectId: string; canvasId: string }) {
  const document = useCanvasQuery(canvasId).data?.document
  const artwork = document && findArtwork(document)
  const url = useAssetUrls(projectId, artwork ? [artwork.s3Key] : [])[artwork?.s3Key ?? '']
  if (!url) return null
  return <img src={url} alt="" className={styles.thumbnail} />
}
