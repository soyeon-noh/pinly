import { Fragment, type CSSProperties } from 'react'
import divider from '../../../assets/toolbar/divider.svg'
import { TOOLBAR_ICONS, type ToolbarSlot } from './toolbarIcons'
import { selectEffectiveToolId, useToolStore } from './toolStore'
import type { Tool } from './types'
import styles from './Toolbar.module.css'

/** 시안의 배치 (Figma 툴바, PRD CV-03). 구분선으로 나뉜 묶음 */
const SLOT_GROUPS: ToolbarSlot[][] = [['comment'], ['select', 'hand'], ['draw', 'image']]

/**
 * 툴팁의 이름과 단축키 (PRD 4.8). 툴이 빠진 자리(아직 없는 핀 툴, 원고가 없을 때의 그리기)도
 * 같은 이름을 보여준다. 등록된 툴은 툴의 label·shortcut 을 쓴다.
 */
const SLOT_INFO: Record<ToolbarSlot, { label: string; shortcut: string }> = {
  comment: { label: '핀', shortcut: 'P' },
  select: { label: '선택', shortcut: 'V' },
  hand: { label: '손', shortcut: 'H' },
  draw: { label: '그리기', shortcut: 'D' },
  image: { label: '이미지', shortcut: 'I' },
}

const iconStyle = (slot: ToolbarSlot) => {
  const icons = TOOLBAR_ICONS[slot]
  return {
    '--icon-default': `url("${icons.default}")`,
    '--icon-hover': `url("${icons.hover}")`,
    '--icon-pressed': `url("${icons.pressed}")`,
    '--icon-selected': `url("${icons.selected}")`,
    '--icon-disabled': `url("${icons.disabled}")`,
  } as CSSProperties
}

interface ToolbarProps {
  /** 지금 쓸 수 있는 툴. 없는 자리는 비활성으로 보인다 */
  tools: Tool[]
  /** 이미지 버튼. 없으면 비활성 (원고가 없거나 읽기 전용) */
  onImageClick?(): void
  /** 업로드 팝업이 열려 있으면 이미지 버튼을 선택 상태로 보여준다 */
  imageOpen?: boolean
}

/** 캔버스 아래에 뜨는 툴바. 호버하면 위쪽에 "이름 + 단축키" 툴팁이 뜬다 */
export function Toolbar({ tools, onImageClick, imageOpen = false }: ToolbarProps) {
  const effectiveToolId = useToolStore(selectEffectiveToolId)
  const setActiveTool = useToolStore((state) => state.setActiveTool)

  return (
    <div role="toolbar" aria-label="캔버스 툴" className={styles.toolbar}>
      {SLOT_GROUPS.map((slots, index) => (
        <Fragment key={slots[0]}>
          {index > 0 && <img src={divider} alt="" className={styles.divider} />}
          {slots.map((slot) => {
            const tool = slot === 'image' ? undefined : tools.find(({ id }) => id === slot)
            const label = tool?.label ?? SLOT_INFO[slot].label
            const shortcut = tool?.shortcut.toUpperCase() ?? SLOT_INFO[slot].shortcut
            const tooltipId = `toolbar-tip-${slot}`
            const button =
              slot === 'image'
                ? {
                    'aria-pressed': onImageClick ? imageOpen : undefined,
                    'aria-haspopup': 'dialog' as const,
                    // 팝업은 바깥을 누르면 닫히는데, 이 버튼은 열고 닫는 쪽이라 예외다
                    'data-upload-toggle': '',
                    disabled: !onImageClick,
                    onClick: onImageClick,
                  }
                : {
                    'aria-pressed': tool ? effectiveToolId === tool.id : undefined,
                    disabled: !tool,
                    onClick: tool && (() => setActiveTool(tool.id)),
                  }
            return (
              <span key={slot} className={styles.slot}>
                <button
                  type="button"
                  className={slot === 'comment' ? `${styles.tool} ${styles.pin}` : styles.tool}
                  style={iconStyle(slot)}
                  aria-label={label}
                  aria-keyshortcuts={shortcut}
                  aria-describedby={tooltipId}
                  {...button}
                />
                <span id={tooltipId} role="tooltip" className={styles.tooltip}>
                  {label}
                  <span className={styles.shortcut}>{shortcut}</span>
                </span>
              </span>
            )
          })}
        </Fragment>
      ))}
    </div>
  )
}
