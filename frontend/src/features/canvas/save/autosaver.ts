import { ConflictError } from '../../../shared/api'
import type { CanvasDocument } from '../model/types'

/** 계획 §3-6 */
export const AUTOSAVE_DELAY_MS = 1500

/**
 * - `saved` 마지막 변경까지 저장됨
 * - `pending` 저장을 기다리거나 저장하는 중
 * - `failed` 저장 실패. 변경은 남아 있어 다시 시도할 수 있다
 * - `conflict` 다른 곳에서 먼저 저장했다. 덮어쓰지 않도록 더 저장하지 않는다
 */
export type SaveStatus = 'saved' | 'pending' | 'failed' | 'conflict'

export interface Autosaver {
  /** 문서가 바뀌었다. 잠시 뒤 저장한다 */
  change(document: CanvasDocument): void
  /** 기다리지 않고 바로 저장한다 */
  flush(): void
  /** 남은 변경을 저장하고, 이후로는 상태를 알리지 않는다 */
  dispose(): void
}

interface AutosaverOptions {
  save(document: CanvasDocument): Promise<void>
  onStatus(status: SaveStatus): void
  delayMs?: number
}

/**
 * 디바운스 자동저장. 저장은 한 번에 하나만 나가고, 그동안 생긴 변경은 끝난 뒤 최신 것만 저장한다.
 */
export function createAutosaver({ save, onStatus, delayMs = AUTOSAVE_DELAY_MS }: AutosaverOptions): Autosaver {
  let pending: CanvasDocument | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let saving = false
  let conflicted = false
  let disposed = false

  const report = (status: SaveStatus) => {
    if (!disposed) onStatus(status)
  }

  const clearTimer = () => {
    clearTimeout(timer)
    timer = undefined
  }

  const run = async () => {
    if (saving || conflicted || !pending) return
    const document = pending
    pending = null
    saving = true
    report('pending')
    try {
      await save(document)
      saving = false
      if (pending) {
        // 저장 중에 또 바뀌었다. 타이머가 없으면 flush 된 변경이다
        if (timer === undefined) void run()
      } else {
        report('saved')
      }
    } catch (error) {
      saving = false
      if (error instanceof ConflictError) {
        conflicted = true
        pending = null
        clearTimer()
        report('conflict')
      } else {
        pending ??= document
        report('failed')
      }
    }
  }

  const flush = () => {
    clearTimer()
    void run()
  }

  return {
    change(document) {
      if (conflicted) return
      pending = document
      report('pending')
      clearTimer()
      timer = setTimeout(() => {
        timer = undefined
        void run()
      }, delayMs)
    },
    flush,
    dispose() {
      flush()
      disposed = true
    },
  }
}
