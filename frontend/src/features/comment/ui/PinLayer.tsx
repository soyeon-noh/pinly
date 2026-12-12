import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { applyWheel, useViewportStore } from '../../canvas'
import type { Point } from '../../../shared/lib/geometry'
import {
  useAddReply,
  useCreatePin,
  useEditBody,
  useMovePin,
  useSetResolved,
  useSetUnread,
} from '../api/queries'
import { canManagePin, type CommentViewer } from '../model/permissions'
import { usePinUiStore } from '../model/pinUiStore'
import { cardPosition, PIN_TIP, toScreen } from '../model/placement'
import { PENDING_PIN_NUMBER, type Pin } from '../model/types'
import { PinDraftInput } from './PinDraftInput'
import { PinMarker, type PinMarkerState } from './PinMarker'
import { PinThread } from './PinThread'
import styles from './PinLayer.module.css'

/** 이만큼 움직이면 클릭이 아니라 끌어 옮기기로 본다 (화면 px) */
const DRAG_SLOP_PX = 4
/** 시안 `pin+card`: 핀과 스레드 사이 8, 핀과 새 핀 입력창 사이 12 */
const THREAD_GAP = 8
const DRAFT_GAP = 12
const THREAD_WIDTH = 300
const DRAFT_WIDTH = 200
const TEMP_ID_PREFIX = 'temp-'

/** 바깥을 눌러도 스레드를 닫지 않는 곳: 핀·카드, 핀 패널, 떠 있는 메뉴, 확인 모달 */
const KEEP_OPEN_SELECTOR = '[data-pin-ui], [role="menu"], dialog'

interface PinLayerProps {
  canvasId: string
  pins: Pin[]
  viewer: CommentViewer | null
  nameOf(userId: string): string
  /** 이전 라운드 — 핀이 회색이고 스레드는 읽기만 한다 */
  readOnly: boolean
  /** 지금 툴에서 핀을 누를 수 있는가. 그리기 툴·Space 손 툴에서는 핀이 포인터를 막지 않는다 */
  interactive: boolean
}

interface DragState {
  pinId: string
  pointerId: number
  start: Point
  origin: Point
  /** 움직인 뒤의 stage 좌표. 아직 클릭이면 null */
  current: Point | null
}

const pinLabel = (pin: Pin) => (pin.number === PENDING_PIN_NUMBER ? '새 핀' : `핀 #${pin.number}`)

const markerState = (pin: Pin, open: boolean, readOnly: boolean): PinMarkerState => {
  if (readOnly) return 'disabled'
  if (open) return 'unread'
  if (pin.resolved) return 'resolved'
  return pin.unread ? 'unread' : 'read'
}

/**
 * 캔버스 위에 뜨는 핀·새 핀 입력창·스레드 (계획 §3-1: DOM 오버레이, Figma 코멘트 방식).
 * Konva 와 따로 그리고 위치만 뷰포트에 맞춘다. 화면에서 핀 크기는 줌과 무관하게 40px 이다.
 */
export function PinLayer({ canvasId, pins, viewer, nameOf, readOnly, interactive }: PinLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null)
  const viewport = useViewportStore((state) => state.viewport)
  const container = useViewportStore((state) => state.containerSize)
  const openPinId = usePinUiStore((state) => state.openPinId)
  const draft = usePinUiStore((state) => state.draft)
  const hidden = usePinUiStore((state) => state.hidden)
  const [drag, setDrag] = useState<DragState | null>(null)

  const authorId = viewer?.userId ?? ''
  const createPin = useCreatePin(canvasId, authorId)
  const addReply = useAddReply(canvasId, authorId)
  const editBody = useEditBody(canvasId)
  const movePin = useMovePin(canvasId)
  const setResolved = useSetResolved(canvasId)
  const setUnread = useSetUnread(canvasId)

  // 바깥을 누르면 스레드를 닫는다. 쓰던 글이 있는 새 핀은 잃지 않게 남긴다
  const somethingOpen = openPinId !== null || draft !== null
  useEffect(() => {
    if (!somethingOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return
      if (event.target instanceof Element && event.target.closest(KEEP_OPEN_SELECTOR)) return
      const ui = usePinUiStore.getState()
      ui.close()
      if (ui.draft && !ui.draft.body.trim()) ui.cancelDraft()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [somethingOpen])

  // 핀 위에서 굴린 휠도 캔버스를 움직인다. 카드 안에서는 카드를 스크롤하되, ⌘/Ctrl 확대는 캔버스로 보낸다
  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return
    const onWheel = (event: WheelEvent) => {
      const target = event.target instanceof Element ? event.target : null
      const onCard = target?.closest('[data-pin-card]')
      if (onCard && !event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const rect = layer.getBoundingClientRect()
      applyWheel(event, { x: event.clientX - rect.left, y: event.clientY - rect.top })
    }
    layer.addEventListener('wheel', onWheel, { passive: false })
    return () => layer.removeEventListener('wheel', onWheel)
  }, [])

  const openPin = pins.find((pin) => pin.id === openPinId) ?? null
  // 보이던 핀이 목록에서 사라지면(다른 사람이 지움) 스레드를 닫는다.
  // 저장 직후에는 스토어의 id 가 쿼리 캐시보다 먼저 바뀌므로, 한 번도 보지 못한 id 로는 닫지 않는다
  const seenOpenIdRef = useRef<string | null>(null)
  useEffect(() => {
    if (openPin) seenOpenIdRef.current = openPin.id
    else if (openPinId && seenOpenIdRef.current === openPinId) usePinUiStore.getState().close()
  }, [openPinId, openPin])

  if (hidden || !container) return <div ref={layerRef} className={styles.layer} />

  const positionOf = (pin: Pin): Point =>
    drag?.pinId === pin.id && drag.current ? drag.current : { x: pin.posX, y: pin.posY }

  const onPinPointerDown = (pin: Pin) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    setDrag({
      pinId: pin.id,
      pointerId: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      origin: { x: pin.posX, y: pin.posY },
      current: null,
    })
  }

  const onPinPointerMove = (pin: Pin) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag || drag.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.start.x
    const dy = event.clientY - drag.start.y
    if (!drag.current && Math.hypot(dx, dy) <= DRAG_SLOP_PX) return
    // 작성자와 프로젝트 마스터만 옮긴다. 저장 중인 새 핀은 아직 옮길 수 없다
    if (readOnly || !canManagePin(pin, viewer) || pin.id.startsWith(TEMP_ID_PREFIX)) return
    setDrag({
      ...drag,
      current: {
        x: Math.round(drag.origin.x + dx / viewport.scale),
        y: Math.round(drag.origin.y + dy / viewport.scale),
      },
    })
  }

  const onPinPointerUp = (pin: Pin) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag || drag.pointerId !== event.pointerId) return
    setDrag(null)
    if (drag.current) {
      movePin.mutate({ pinId: pin.id, posX: drag.current.x, posY: drag.current.y })
      return
    }
    const ui = usePinUiStore.getState()
    if (ui.openPinId === pin.id) ui.close()
    else ui.open(pin.id)
  }

  const draftTip = draft ? toScreen(draft.point, viewport) : null
  const openTip = openPin ? toScreen(positionOf(openPin), viewport) : null
  // 열린 핀을 맨 위에 그린다
  const ordered = [...pins].sort((a, b) => Number(a.id === openPinId) - Number(b.id === openPinId) || a.number - b.number)

  return (
    <div ref={layerRef} className={styles.layer} data-interactive={interactive || undefined}>
      {ordered.map((pin) => {
        const tip = toScreen(positionOf(pin), viewport)
        const isOpen = pin.id === openPinId
        const dragging = drag?.pinId === pin.id && drag.current !== null
        return (
          <button
            key={pin.id}
            type="button"
            className={styles.pin}
            style={{ transform: `translate(${tip.x - PIN_TIP.x}px, ${tip.y - PIN_TIP.y}px)` }}
            aria-label={`${pinLabel(pin)}${pin.resolved ? ' · 해결됨' : ''}${pin.unread ? ' · 안 읽음' : ''}`}
            aria-expanded={isOpen}
            data-pin-ui=""
            data-pin-id={pin.id}
            onPointerDown={onPinPointerDown(pin)}
            onPointerMove={onPinPointerMove(pin)}
            onPointerUp={onPinPointerUp(pin)}
            onPointerCancel={() => setDrag(null)}
            onContextMenu={(event) => event.preventDefault()}
            onClick={(event) => {
              // 키보드(Enter·Space)로 누른 경우만. 포인터 클릭은 pointerup 에서 처리했다
              if (event.detail !== 0) return
              const ui = usePinUiStore.getState()
              if (isOpen) ui.close()
              else ui.open(pin.id)
            }}
          >
            <PinMarker
              state={markerState(pin, isOpen, readOnly)}
              number={pin.number === PENDING_PIN_NUMBER ? undefined : pin.number}
              interactive
              dragging={dragging}
            />
          </button>
        )
      })}
      {draft && draftTip && (
        <>
          <span
            className={styles.draftPin}
            style={{ transform: `translate(${draftTip.x - PIN_TIP.x}px, ${draftTip.y - PIN_TIP.y}px)` }}
            data-pin-ui=""
          >
            <PinMarker state="unread" />
          </span>
          <PlacedCard tip={draftTip} width={DRAFT_WIDTH} gap={DRAFT_GAP} container={container}>
            <PinDraftInput
              body={draft.body}
              onChange={(body) => usePinUiStore.getState().setDraftBody(body)}
              onCancel={() => usePinUiStore.getState().cancelDraft()}
              onSubmit={(body) => {
                const tempId = `${TEMP_ID_PREFIX}${crypto.randomUUID()}`
                createPin.mutate({ tempId, body, posX: draft.point.x, posY: draft.point.y })
                usePinUiStore.getState().open(tempId)
              }}
            />
          </PlacedCard>
        </>
      )}
      {openPin && openTip && (
        <PlacedCard key={openPin.id} tip={openTip} width={THREAD_WIDTH} gap={THREAD_GAP} container={container}>
          <PinThread
            pin={openPin}
            viewer={viewer}
            nameOf={nameOf}
            readOnly={readOnly || openPin.id.startsWith(TEMP_ID_PREFIX)}
            onReply={(body) => addReply.mutate({ pinId: openPin.id, body })}
            onEdit={(commentId, body) => editBody.mutate({ commentId, body })}
            onToggleResolved={() => setResolved.mutate({ pinId: openPin.id, resolved: !openPin.resolved })}
            onToggleUnread={() => {
              // 안 읽음으로 돌리면 스레드를 닫는다. 열어 두면 곧바로 다시 읽음이 된다
              setUnread.mutate({ pinId: openPin.id, unread: !openPin.unread })
              usePinUiStore.getState().close()
            }}
            onRequestDelete={() => usePinUiStore.getState().requestDelete(openPin.id)}
            onClose={() => usePinUiStore.getState().close()}
          />
        </PlacedCard>
      )}
    </div>
  )
}

/** 핀 옆에 붙는 카드. 높이를 재서 캔버스 밖으로 넘치지 않게 놓는다 */
function PlacedCard({
  tip,
  width,
  gap,
  container,
  children,
}: {
  tip: Point
  width: number
  gap: number
  container: { width: number; height: number }
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)

  // 그리기 전에 높이를 재서 다시 놓는다. 숨겨 두면 입력창의 autoFocus 가 먹지 않는다
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    setHeight(element.offsetHeight)
    const observer = new ResizeObserver(() => setHeight(element.offsetHeight))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const position = cardPosition(tip, { width, height }, gap, container)
  return (
    <div
      ref={ref}
      className={styles.card}
      style={{ transform: `translate(${position.x}px, ${position.y}px)` }}
      data-pin-ui=""
      data-pin-card=""
    >
      {children}
    </div>
  )
}
