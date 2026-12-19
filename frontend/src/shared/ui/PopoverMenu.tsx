import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import divider from '../../assets/icons/menu-divider.svg'
import styles from './PopoverMenu.module.css'

const GAP_PX = 4
const VIEWPORT_MARGIN_PX = 8

/** 화면(clientX·Y) 좌표 */
export interface MenuPoint {
  x: number
  y: number
}

interface PopoverMenuProps {
  /** 메뉴를 붙일 요소. point 가 없을 때 위치를 여기서 잡는다 */
  anchorRef?: RefObject<HTMLElement | null>
  /** 우클릭 메뉴처럼 정해진 화면 좌표에 띄울 때. anchorRef 와 함께 주면 자리는 point, 바깥 클릭·포커스 복귀는 anchorRef 기준 */
  point?: MenuPoint
  /** 메뉴 위의 제목. 없으면 label 로 접근성 이름만 준다 */
  title?: string
  label?: string
  /** 기준 요소의 어느 쪽 끝에 맞출지 (point 가 있으면 무시) */
  align?: 'left' | 'right'
  onClose(): void
  children: ReactNode
}

/**
 * 기준 요소 옆이나 포인터 자리에 뜨는 작은 메뉴. 패널의 overflow 에 잘리지 않도록 body 에 띄운다.
 * 바깥을 누르거나 Esc, 스크롤하면 닫힌다. 모양은 Figma `status-contectual-menu`(node 286:7029).
 */
export function PopoverMenu({ anchorRef, point, title, label, align = 'left', onClose, children }: PopoverMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null)
  // 닫을 때 포커스를 돌려줄 곳. 우클릭으로 열면 기준 요소가 없다
  const [opener] = useState(() => document.activeElement)
  const pointX = point?.x
  const pointY = point?.y

  useLayoutEffect(() => {
    const menu = menuRef.current?.getBoundingClientRect()
    if (!menu) return
    const maxTop = window.innerHeight - VIEWPORT_MARGIN_PX - menu.height
    if (pointX !== undefined && pointY !== undefined) {
      const maxLeft = window.innerWidth - VIEWPORT_MARGIN_PX - menu.width
      setPosition({
        left: Math.max(Math.min(pointX, maxLeft), VIEWPORT_MARGIN_PX),
        top: pointY <= maxTop ? pointY : Math.max(pointY - menu.height, VIEWPORT_MARGIN_PX),
      })
      return
    }
    const anchor = anchorRef?.current?.getBoundingClientRect()
    if (!anchor) return
    const below = anchor.bottom + GAP_PX
    setPosition({
      left: align === 'left' ? anchor.left : anchor.right - menu.width,
      top: below <= maxTop ? below : Math.max(anchor.top - GAP_PX - menu.height, VIEWPORT_MARGIN_PX),
    })
  }, [anchorRef, align, pointX, pointY])

  const items = () => [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"], [role="menuitem"]') ?? [])]

  // 위치가 정해진 뒤에 포커스해야 화면이 튀지 않는다
  const positioned = position !== null
  useEffect(() => {
    if (!positioned) return
    const all = items()
    ;(all.find((item) => item.getAttribute('aria-checked') === 'true') ?? all[0])?.focus()
  }, [positioned])

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (menuRef.current?.contains(target) || anchorRef?.current?.contains(target)) return
      onClose()
    }
    const onScroll = (event: Event) => {
      if (!menuRef.current?.contains(event.target as Node)) onClose()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('scroll', onScroll, true)
    }
  }, [anchorRef, onClose])

  const onKeyDown = (event: KeyboardEvent) => {
    // 메뉴 안의 키 입력이 캔버스 단축키로 가지 않게 한다
    event.stopPropagation()
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault()
      const anchor = anchorRef?.current
      const target = anchor
        ? anchor instanceof HTMLButtonElement
          ? anchor
          : anchor.querySelector('button')
        : opener instanceof HTMLElement && opener !== document.body
          ? opener
          : null
      target?.focus()
      onClose()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const all = items()
    const index = all.indexOf(document.activeElement as HTMLElement)
    const step = event.key === 'ArrowDown' ? 1 : -1
    all[(index + step + all.length) % all.length]?.focus()
  }

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={label ?? title}
      className={styles.menu}
      style={position ?? { visibility: 'hidden', left: 0, top: 0 }}
      onKeyDown={onKeyDown}
    >
      {title && <p className={styles.title}>{title}</p>}
      {children}
    </div>,
    document.body,
  )
}

interface MenuItemProps {
  selected?: boolean
  /** 비활성이어도 포커스는 받아 hint(이유)를 읽을 수 있게 한다 */
  disabled?: boolean
  /** 삭제처럼 되돌릴 수 없는 항목 */
  danger?: boolean
  /** 항목 아래 작은 글씨. 주로 비활성 이유 */
  hint?: string
  /** 오른쪽에 회색으로 보여줄 단축키 (예: ⌘Z) */
  shortcut?: string
  onSelect(): void
  children: ReactNode
}

export function MenuItem({ selected, disabled, danger, hint, shortcut, onSelect, children }: MenuItemProps) {
  return (
    <button
      type="button"
      role={selected === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={selected}
      aria-disabled={disabled || undefined}
      className={`${styles.item} ${danger ? styles.danger : ''}`}
      onClick={disabled ? undefined : onSelect}
    >
      {shortcut ? (
        <span className={styles.withShortcut}>
          <span>{children}</span>
          <span className={styles.shortcut} aria-hidden="true">
            {shortcut}
          </span>
        </span>
      ) : (
        children
      )}
      {hint && <span className={styles.hint}>{hint}</span>}
    </button>
  )
}

export function MenuDivider() {
  return <img src={divider} alt="" className={styles.divider} />
}
