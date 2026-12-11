import { newId } from '../../../shared/api'
import type { AssetRepository } from './assetRepository'

const DB_NAME = 'pinly-mock-assets'
const STORE_NAME = 'files'
const URL_LIFETIME_MS = 60 * 60 * 1000

const EXTENSIONS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }

const request = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

/**
 * 파일을 IndexedDB 에 두는 목. 원고는 localStorage 에 넣기에 너무 크다.
 * 다운로드 URL 은 objectURL 이라 탭을 닫으면 사라지지만, 파일은 남아 다시 만든다.
 */
export function createMockAssetRepository(): AssetRepository {
  let database: Promise<IDBDatabase> | null = null
  const objectUrls = new Map<string, string>()

  const open = () => {
    database ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    return database
  }

  const store = async (mode: IDBTransactionMode) =>
    (await open()).transaction(STORE_NAME, mode).objectStore(STORE_NAME)

  return {
    async uploadImage(projectId, file, { onProgress } = {}) {
      onProgress?.(0)
      const s3Key = `projects/${projectId}/canvas/${newId()}.${EXTENSIONS[file.type] ?? 'bin'}`
      await request((await store('readwrite')).put(file, s3Key))
      onProgress?.(1)
      return { s3Key }
    },

    async getDownloadUrls(_projectId, s3Keys) {
      const urls: Record<string, string> = {}
      for (const key of s3Keys) {
        let url = objectUrls.get(key)
        if (!url) {
          const file = await request<Blob | undefined>((await store('readonly')).get(key))
          if (!file) continue
          url = URL.createObjectURL(file)
          objectUrls.set(key, url)
        }
        urls[key] = url
      }
      return { urls, expiresAt: new Date(Date.now() + URL_LIFETIME_MS).toISOString() }
    },
  }
}
