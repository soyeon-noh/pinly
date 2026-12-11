import { createRepositoryContext } from '../../../shared/api'

export interface UploadOptions {
  /** 0~1 */
  onProgress?(ratio: number): void
}

export interface DownloadUrls {
  /** 없는 키는 빠진다 */
  urls: Record<string, string>
  /** ISO-8601. 이 시각 전에 다시 받아야 한다 */
  expiresAt: string
}

/**
 * 이미지 파일 저장소 (백엔드 `Asset`). 계약은 `docs/canvas-frontend-plan.md` §5.
 * HTTP 구현은 업로드 URL 요청 → S3 PUT(진행률) → asset 등록 순서로 이 메서드 하나를 채운다.
 */
export interface AssetRepository {
  /** 올린 파일의 S3 키. 문서에는 URL 이 아니라 이 키를 저장한다 (스키마 원칙 3) */
  uploadImage(projectId: string, file: File, options?: UploadOptions): Promise<{ s3Key: string }>
  /** 여러 키의 다운로드 URL 을 한 번에 받는다 */
  getDownloadUrls(projectId: string, s3Keys: string[]): Promise<DownloadUrls>
}

export const [AssetRepositoryContext, useAssetRepository] =
  createRepositoryContext<AssetRepository>('AssetRepository')
