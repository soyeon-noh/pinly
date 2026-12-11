import { useQuery } from '@tanstack/react-query'
import { useAssetRepository } from './assetRepository'

/** URL 이 만료되기 이만큼 전에 다시 받는다 */
const REFRESH_MARGIN_MS = 60 * 1000
const NO_URLS: Record<string, string> = {}

/**
 * S3 키들의 다운로드 URL. 키 묶음 하나를 한 번에 요청하고, 만료 전에 다시 받는다.
 * 키가 바뀌는 동안에는 이전 URL 을 그대로 써서 이미지가 깜빡이지 않게 한다.
 */
export function useAssetUrls(projectId: string, s3Keys: string[]) {
  const repository = useAssetRepository()
  const keys = [...new Set(s3Keys)].sort()
  const query = useQuery({
    queryKey: ['asset-urls', projectId, keys],
    queryFn: () => repository.getDownloadUrls(projectId, keys),
    enabled: keys.length > 0,
    placeholderData: (previous) => previous,
    staleTime: (query) => {
      const expiresAt = query.state.data?.expiresAt
      return expiresAt ? Math.max(Date.parse(expiresAt) - Date.now() - REFRESH_MARGIN_MS, 0) : 0
    },
    refetchInterval: (query) => {
      const expiresAt = query.state.data?.expiresAt
      return expiresAt ? Math.max(Date.parse(expiresAt) - Date.now() - REFRESH_MARGIN_MS, 1000) : false
    },
  })
  return query.data?.urls ?? NO_URLS
}
