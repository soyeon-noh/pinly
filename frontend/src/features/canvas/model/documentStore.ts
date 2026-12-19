import { create } from 'zustand'
import type { Point } from '../../../shared/lib/geometry'
import { newElementId } from './elementFactory'
import { addImageToDocument, isRemovable, type UploadedImage } from './images'
import { isEditableDocument } from './serialize'
import type { CanvasDocument, CanvasElement } from './types'

/**
 * 되돌리기 칸 수. PRD CV-04 는 "최대 10번 (개발자와 상의)" 이었는데, 웹툰 교정은 선이 많아 10번이
 * 모자라 50번으로 늘렸다 (12/20 사용자 결정, Photoshop 기본값과 같다). 스냅샷은 바뀌지 않은 요소를
 * 공유해서 선 3000개·300칸이어도 몇 MB 수준이고, 기록은 브라우저 메모리에만 있어 저장·서버 부하가 없다
 */
export const MAX_HISTORY = 50

/**
 * 편집 중인 캔버스 문서와 되돌리기 기록.
 * 모든 요소 변경은 이 액션을 거친다 — 액션 1회 = 히스토리 1칸 = 자동저장 1회 (계획 §3-3).
 * 드래그처럼 이어지는 동작은 끝날 때 한 번만 부른다.
 */
export type ReadOnlyReason = 'version' | 'permission' | 'round'

interface DocumentState {
  document: CanvasDocument | null
  /** 고칠 수 없다. 변경 액션이 모두 무시된다 */
  readOnly: boolean
  /** 왜 고칠 수 없는가 — 모르는 스키마 버전, 남이 만든 로그, 또는 최신이 아닌 라운드 */
  readOnlyReason: ReadOnlyReason | null
  past: CanvasDocument[]
  future: CanvasDocument[]
  /** 내용이 바뀔 때마다 오른다. 불러오면 0. 자동저장이 이 값으로 변경을 알아챈다 */
  revision: number
  load(document: CanvasDocument): void
  /**
   * 이 사람이 이 캔버스를 고칠 수 있는가. 문서를 불러온 뒤에 알려 준다.
   * 막을 때 reason 은 'permission'(남이 만든 로그) 또는 'round'(이전 라운드)
   */
  setEditPermission(allowed: boolean, reason?: 'permission' | 'round'): void
  /** 맨 앞(배열 끝)에 추가한다. 배열 순서 = z-order */
  addElement(element: CanvasElement): void
  /**
   * 원고 또는 참고 이미지를 넣는다. 첫 이미지면 아트보드 크기도 바뀐다 (계획 §3-7).
   * 넣은 요소의 id 를 돌려준다. 고칠 수 없는 문서라 넣지 못했으면 null
   */
  addImage(image: UploadedImage, center: Point): string | null
  updateElement(id: string, patch: Partial<CanvasElement>): void
  /** 여러 요소를 한 번에 고친다. 드래그·변형 한 번 = 한 칸 */
  updateElements(patches: { id: string; patch: Partial<CanvasElement> }[]): void
  removeElement(id: string): void
  /** 여러 요소를 한 번에 지운다. 선택 삭제 한 번 = 한 칸 */
  removeElements(ids: string[]): void
  /** 맨 앞 또는 맨 뒤로 보낸다 */
  reorder(id: string, position: 'front' | 'back'): void
  undo(): void
  redo(): void
  reset(): void
}

const EMPTY = {
  document: null,
  readOnly: false,
  readOnlyReason: null,
  past: [],
  future: [],
  revision: 0,
} satisfies Partial<DocumentState>

export const useDocumentStore = create<DocumentState>()((set, get) => {
  /** 문서를 바꿔 한 칸 기록한다. 같은 문서를 돌려주면 아무 일도 없었던 것으로 친다 */
  const commitDocument = (change: (document: CanvasDocument) => CanvasDocument) =>
    set(({ document, readOnly, past, revision }) => {
      if (!document || readOnly) return {}
      const next = change(document)
      if (next === document) return {}
      return {
        document: next,
        past: [...past, document].slice(-MAX_HISTORY),
        future: [],
        revision: revision + 1,
      }
    })

  /** 요소 배열만 바꾼다. 같은 배열을 돌려주면 기록하지 않는다 */
  const commit = (change: (elements: CanvasElement[]) => CanvasElement[]) =>
    commitDocument((document) => {
      const elements = change(document.elements)
      return elements === document.elements ? document : { ...document, elements }
    })

  return {
    ...EMPTY,

    load: (document) => {
      const editable = isEditableDocument(document)
      set({ ...EMPTY, document, readOnly: !editable, readOnlyReason: editable ? null : 'version' })
    },

    setEditPermission: (allowed, reason = 'permission') =>
      set(({ readOnlyReason }) => {
        // 버전 문제는 권한과 무관하게 남는다
        if (readOnlyReason === 'version') return {}
        return { readOnly: !allowed, readOnlyReason: allowed ? null : reason }
      }),

    addElement: (element) => commit((elements) => [...elements, element]),

    addImage: (image, center) => {
      const id = newElementId()
      const before = get().document
      const isManuscript = before !== null && !selectHasArtwork({ document: before })
      commitDocument((document) => addImageToDocument(document, image, center, id))
      const added = get().document !== before
      // 원고(첫 이미지)는 되돌리기 기록을 새로 시작한다 — 파일을 연 것처럼. 핀은 되돌리기 기록에 없어
      // 원고를 올리고 핀만 찍은 뒤 ⌘Z 를 누르면 원고가 빠지고 아트보드가 빈 캔버스 크기로 돌아가
      // 핀까지 모두 사라진 것처럼 보였다(12/20 피드백). 원고는 지울 수도 없다 (isRemovable)
      if (added && isManuscript) set({ past: [], future: [] })
      return added ? id : null
    },

    updateElement: (id, patch) =>
      commit((elements) =>
        elements.some((element) => element.id === id)
          ? elements.map((element) =>
              element.id === id ? ({ ...element, ...patch } as CanvasElement) : element,
            )
          : elements,
      ),

    updateElements: (patches) =>
      commit((elements) => {
        const byId = new Map(patches.map(({ id, patch }) => [id, patch]))
        if (!elements.some((element) => byId.has(element.id))) return elements
        return elements.map((element) =>
          byId.has(element.id) ? ({ ...element, ...byId.get(element.id) } as CanvasElement) : element,
        )
      }),

    // 원고는 지우지 않는다 (isRemovable). 원고만 고르면 아무 일도 없다
    removeElements: (ids) =>
      commitDocument((document) => {
        const removed = new Set(ids)
        const doomed = (element: CanvasElement) => removed.has(element.id) && isRemovable(document, element)
        return document.elements.some(doomed)
          ? { ...document, elements: document.elements.filter((element) => !doomed(element)) }
          : document
      }),

    removeElement: (id) => get().removeElements([id]),

    reorder: (id, position) =>
      commit((elements) => {
        const element = elements.find((candidate) => candidate.id === id)
        const edge = position === 'front' ? elements.at(-1) : elements[0]
        if (!element || element === edge) return elements
        const others = elements.filter((candidate) => candidate !== element)
        return position === 'front' ? [...others, element] : [element, ...others]
      }),

    undo: () =>
      set(({ document, readOnly, past, future, revision }) => {
        const previous = past.at(-1)
        if (!document || readOnly || !previous) return {}
        return {
          document: previous,
          past: past.slice(0, -1),
          future: [document, ...future],
          revision: revision + 1,
        }
      }),

    redo: () =>
      set(({ document, readOnly, past, future, revision }) => {
        const [next, ...rest] = future
        if (!document || readOnly || !next) return {}
        return { document: next, past: [...past, document], future: rest, revision: revision + 1 }
      }),

    reset: () => set(EMPTY),
  }
})

/** 원고(이미지)가 하나라도 있는가. 없으면 드롭존만 보여준다 */
export const selectHasArtwork = (state: Pick<DocumentState, 'document'>) =>
  state.document?.elements.some((element) => element.type === 'image') ?? false

export const useHasArtwork = () => useDocumentStore(selectHasArtwork)

export const useDocumentReadOnly = () => useDocumentStore((state) => state.readOnly)

export const useReadOnlyReason = () => useDocumentStore((state) => state.readOnlyReason)

/** 되돌리기·다시 실행을 지금 할 수 있는가 (캔버스 우클릭 메뉴) */
export const useHistoryAvailability = () => {
  const canUndo = useDocumentStore((state) => !state.readOnly && state.past.length > 0)
  const canRedo = useDocumentStore((state) => !state.readOnly && state.future.length > 0)
  return { canUndo, canRedo }
}
