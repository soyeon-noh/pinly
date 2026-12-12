import { create } from 'zustand'
import type { Point } from '../../../shared/lib/geometry'

/** 핀 툴로 누른 자리에 뜬, 아직 저장하지 않은 핀 */
export interface PinDraft {
  /** stage 좌표 */
  point: Point
  body: string
}

interface PinUiState {
  /** 스레드가 열린 핀. 패널에서도 선택된 항목이 된다 */
  openPinId: string | null
  draft: PinDraft | null
  /** 캔버스의 핀을 숨겼다 (⇧C, 시안 E1). 패널 목록은 그대로 */
  hidden: boolean
  /** 지울지 묻는 중인 핀 */
  pendingDeleteId: string | null
  open(pinId: string): void
  close(): void
  /** 저장 실패 등으로 사라진 핀이 열려 있으면 닫는다 */
  closeIf(pinId: string): void
  /** 낙관적으로 만든 핀이 저장되어 id 가 바뀌었다 */
  replaceId(from: string, to: string): void
  startDraft(point: Point): void
  setDraftBody(body: string): void
  cancelDraft(): void
  setHidden(hidden: boolean): void
  requestDelete(pinId: string | null): void
  reset(): void
}

const INITIAL = { openPinId: null, draft: null, hidden: false, pendingDeleteId: null }

/** 캔버스는 한 번에 하나만 열리므로 전역 스토어 하나를 쓰고, 캔버스를 바꿀 때 reset 한다 */
export const usePinUiStore = create<PinUiState>()((set) => ({
  ...INITIAL,
  open: (openPinId) => set({ openPinId, draft: null, hidden: false }),
  close: () => set({ openPinId: null }),
  closeIf: (pinId) => set(({ openPinId }) => (openPinId === pinId ? { openPinId: null } : {})),
  replaceId: (from, to) => set(({ openPinId }) => (openPinId === from ? { openPinId: to } : {})),
  startDraft: (point) => set({ draft: { point, body: '' }, openPinId: null, hidden: false }),
  setDraftBody: (body) => set(({ draft }) => (draft ? { draft: { ...draft, body } } : {})),
  cancelDraft: () => set({ draft: null }),
  setHidden: (hidden) => set(hidden ? { hidden, openPinId: null, draft: null } : { hidden }),
  requestDelete: (pendingDeleteId) => set({ pendingDeleteId }),
  reset: () => set(INITIAL),
}))
