import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useCanvasRepository, type CanvasRecord } from '../api/canvasRepository'
import { canvasKeys } from '../api/queries'
import { useDocumentStore } from '../model/documentStore'
import { serializeDocument } from '../model/serialize'
import type { CanvasDocument } from '../model/types'
import { createAutosaver, type Autosaver, type SaveStatus } from './autosaver'

/**
 * 캔버스별 마지막 저장 요청. 행을 바꿨다가 금방 돌아오면 앞선 저장이 끝나기 전에 새 저장이 나갈 수 있다.
 * 순서를 지켜야 기준 updatedAt 이 맞는다.
 */
const lastSaves = new Map<string, Promise<unknown>>()

/**
 * documentStore 의 변경을 저장소에 저장한다.
 * 탭을 숨기거나 떠날 때, 행을 바꿀 때(언마운트)는 기다리지 않고 바로 저장한다.
 */
export function useAutosave(canvasId: string) {
  const repository = useCanvasRepository()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<SaveStatus>('saved')
  const autosaverRef = useRef<Autosaver | null>(null)

  useEffect(() => {
    const queryKey = canvasKeys.detail(canvasId)

    const save = async (document: CanvasDocument) => {
      // 돌아왔을 때 저장 전 문서를 보지 않도록 캐시는 먼저 고친다
      queryClient.setQueryData<CanvasRecord>(queryKey, (record) => record && { ...record, document })
      serializeDocument(document)

      const previous = lastSaves.get(canvasId)
      const request = (async () => {
        await previous?.catch(() => {})
        const base = queryClient.getQueryData<CanvasRecord>(queryKey)?.updatedAt ?? ''
        const { updatedAt } = await repository.saveDocument(canvasId, document, base)
        queryClient.setQueryData<CanvasRecord>(queryKey, (record) => record && { ...record, updatedAt })
      })()
      lastSaves.set(canvasId, request)
      await request
    }

    const autosaver = createAutosaver({ save, onStatus: setStatus })
    autosaverRef.current = autosaver

    const unsubscribe = useDocumentStore.subscribe((state, previous) => {
      if (state.document && state.revision > 0 && state.revision !== previous.revision) {
        autosaver.change(state.document)
      }
    })

    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') autosaver.flush()
    }
    const flush = () => autosaver.flush()
    document.addEventListener('visibilitychange', flushWhenHidden)
    window.addEventListener('pagehide', flush)

    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', flushWhenHidden)
      window.removeEventListener('pagehide', flush)
      autosaver.dispose()
    }
  }, [canvasId, queryClient, repository])

  return { status, retry: () => autosaverRef.current?.flush() }
}
