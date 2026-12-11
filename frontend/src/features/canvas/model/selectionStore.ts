import { create } from 'zustand'

/** 선택한 요소들. 문서에는 저장하지 않는 편집 상태다 */
interface SelectionState {
  selectedIds: string[]
  select(ids: string[]): void
  clear(): void
}

const NONE: string[] = []

export const useSelectionStore = create<SelectionState>()((set) => ({
  selectedIds: NONE,
  select: (selectedIds) => set({ selectedIds }),
  clear: () => set({ selectedIds: NONE }),
}))
