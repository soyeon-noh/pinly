import { create } from 'zustand'

/** 토스트가 저절로 사라지기까지 (PRD 4.8: 5초) */
export const TOAST_DURATION_MS = 5000

export type ToastKind = 'info' | 'loading' | 'error'

export interface Toast {
  id: string
  kind: ToastKind
  message: string
  /** 메시지 뒤에 붙는 버튼 (예: "핀을 숨겼어요 · 보이기") */
  action?: { label: string; onSelect(): void }
}

interface ToastState {
  toasts: Toast[]
  /**
   * 토스트를 띄운다. 같은 id 가 있으면 바꿔 끼운다 — 업로드 중 → 실패처럼 한 자리에서 이어지는 안내에 쓴다.
   * loading 은 dismiss 할 때까지 남고, 나머지는 TOAST_DURATION_MS 뒤에 사라진다.
   */
  show(toast: Omit<Toast, 'id'> & { id?: string }): string
  dismiss(id: string): void
}

let nextId = 0
const timers = new Map<string, number>()

export const useToastStore = create<ToastState>()((set, get) => ({
  toasts: [],
  show: ({ id = `toast-${++nextId}`, ...rest }) => {
    window.clearTimeout(timers.get(id))
    timers.delete(id)
    const toast: Toast = { id, ...rest }
    set(({ toasts }) => ({
      toasts: toasts.some((other) => other.id === id)
        ? toasts.map((other) => (other.id === id ? toast : other))
        : [...toasts, toast],
    }))
    if (toast.kind !== 'loading') {
      timers.set(
        id,
        window.setTimeout(() => get().dismiss(id), TOAST_DURATION_MS),
      )
    }
    return id
  },
  dismiss: (id) => {
    window.clearTimeout(timers.get(id))
    timers.delete(id)
    set(({ toasts }) => ({ toasts: toasts.filter((toast) => toast.id !== id) }))
  },
}))

export const showToast = (toast: Omit<Toast, 'id'> & { id?: string }) => useToastStore.getState().show(toast)
export const dismissToast = (id: string) => useToastStore.getState().dismiss(id)
