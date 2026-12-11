import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import eyedropperIcon from '../../../assets/icons/eyedropper-16.svg'
import { hexToHsv, hsvToHex, normalizeHex, type Hsv } from './color'
import styles from './ColorPicker.module.css'

/** 손잡이 반지름. 손잡이가 막대 밖으로 나가지 않게 이만큼 안쪽에서 움직인다 (시안 기준) */
const KNOB_RADIUS_PX = 6

interface EyeDropperWindow {
  EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> }
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

/** 요소 안의 포인터 위치를 0~1 로. 손잡이 반지름만큼 안쪽이 0과 1이다 */
function ratioIn(element: HTMLElement, clientX: number, clientY: number) {
  const rect = element.getBoundingClientRect()
  return {
    x: clamp01((clientX - rect.left - KNOB_RADIUS_PX) / (rect.width - KNOB_RADIUS_PX * 2)),
    y: clamp01((clientY - rect.top - KNOB_RADIUS_PX) / (rect.height - KNOB_RADIUS_PX * 2)),
  }
}

/** 손잡이 중심 위치 (CSS) */
const knobAt = (ratio: number) => `calc(${KNOB_RADIUS_PX}px + (100% - ${KNOB_RADIUS_PX * 2}px) * ${ratio})`

interface ColorPickerProps {
  color: string
  onChange(color: string): void
  onClose(): void
}

/**
 * 펜 색 직접 선택 (Figma `colour-picker` 543:2057, 208×229).
 * 스포이드 · HEX 입력 · 색상 막대 · 채도/밝기 판. 바깥을 누르거나 Esc 로 닫는다
 */
export function ColorPicker({ color, onChange, onClose }: ColorPickerProps) {
  const ref = useRef<HTMLDivElement>(null)
  // 채도가 0 이면 HEX 로는 색상을 알 수 없으므로 색상은 따로 들고 있는다
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(color))
  const [draft, setDraft] = useState<string | null>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const onPointerDown = (event: globalThis.PointerEvent) => {
      const target = event.target as Element | null
      if (ref.current?.contains(target) || target?.closest('[data-color-picker-toggle]')) return
      onCloseRef.current()
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => window.removeEventListener('pointerdown', onPointerDown, true)
  }, [])

  const apply = (next: Hsv) => {
    setHsv(next)
    setDraft(null)
    onChange(hsvToHex(next))
  }
  const applyHex = (hex: string) => {
    const next = hexToHsv(hex)
    // 무채색이면 지금 색상을 유지해 막대 손잡이가 튀지 않게 한다
    apply(next.s === 0 ? { ...next, h: hsv.h } : next)
  }

  const dragHandlers = (update: (ratio: { x: number; y: number }) => void) => ({
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId)
      event.currentTarget.focus()
      update(ratioIn(event.currentTarget, event.clientX, event.clientY))
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
      update(ratioIn(event.currentTarget, event.clientX, event.clientY))
    },
  })

  const step = (event: KeyboardEvent) => (event.shiftKey ? 10 : 1)
  const onHueKey = (event: KeyboardEvent) => {
    const delta = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key]
    if (delta === undefined) return
    event.preventDefault()
    apply({ ...hsv, h: Math.min(360, Math.max(0, hsv.h + delta * step(event))) })
  }
  const onSvKey = (event: KeyboardEvent) => {
    const amount = step(event) / 100
    const change = {
      ArrowLeft: { s: -amount, v: 0 },
      ArrowRight: { s: amount, v: 0 },
      ArrowUp: { s: 0, v: amount },
      ArrowDown: { s: 0, v: -amount },
    }[event.key]
    if (!change) return
    event.preventDefault()
    apply({ ...hsv, s: clamp01(hsv.s + change.s), v: clamp01(hsv.v + change.v) })
  }

  const EyeDropper = (window as EyeDropperWindow).EyeDropper
  const pickFromScreen = async () => {
    if (!EyeDropper) return
    try {
      const { sRGBHex } = await new EyeDropper().open()
      const hex = normalizeHex(sRGBHex)
      if (hex) applyHex(hex)
    } catch {
      // Esc 로 취소했다
    }
  }

  const hex = hsvToHex(hsv)
  const hueColor = hsvToHex({ h: hsv.h, s: 1, v: 1 })

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="색상 선택기"
      className={styles.picker}
      onKeyDown={(event) => {
        // 캔버스 단축키(툴 전환·선택 해제)로 가지 않게 한다
        event.stopPropagation()
        if (event.key === 'Escape') {
          event.preventDefault()
          onClose()
        }
      }}
    >
      <div className={styles.hexRow}>
        <button
          type="button"
          className={styles.eyedropper}
          aria-label="화면에서 색 고르기"
          title={EyeDropper ? '화면에서 색 고르기' : '이 브라우저에서는 쓸 수 없어요'}
          disabled={!EyeDropper}
          onClick={() => void pickFromScreen()}
        >
          <img src={eyedropperIcon} alt="" width={16} height={16} />
        </button>
        <input
          className={styles.hex}
          aria-label="HEX 색상 코드"
          spellCheck={false}
          maxLength={7}
          value={draft ?? hex}
          onChange={(event) => {
            setDraft(event.target.value)
            // 6자리를 다 치면 바로 반영한다
            const next = event.target.value.replace(/^#/, '').length === 6 ? normalizeHex(event.target.value) : null
            if (next) {
              const nextHsv = hexToHsv(next)
              setHsv(nextHsv.s === 0 ? { ...nextHsv, h: hsv.h } : nextHsv)
              onChange(next)
            }
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            const next = normalizeHex(event.currentTarget.value)
            if (next) applyHex(next)
            else setDraft(null)
          }}
          onBlur={() => setDraft(null)}
        />
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label="색상"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        className={styles.hue}
        onKeyDown={onHueKey}
        {...dragHandlers(({ x }) => apply({ ...hsv, h: x * 360 }))}
      >
        <span className={styles.knob} style={{ left: knobAt(hsv.h / 360), top: '50%' }} />
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label="채도·밝기"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(hsv.s * 100)}
        aria-valuetext={`채도 ${Math.round(hsv.s * 100)}%, 밝기 ${Math.round(hsv.v * 100)}%`}
        className={styles.saturation}
        style={{ backgroundColor: hueColor }}
        onKeyDown={onSvKey}
        {...dragHandlers(({ x, y }) => apply({ ...hsv, s: x, v: 1 - y }))}
      >
        <span className={styles.knob} style={{ left: knobAt(hsv.s), top: knobAt(1 - hsv.v) }} />
      </div>
    </div>
  )
}
