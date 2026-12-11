import { useState, type CSSProperties } from 'react'
import { ColorPicker } from './ColorPicker'
import { STROKE_COLORS, STROKE_WIDTHS, isPresetColor, useDrawStyleStore } from './drawStyleStore'
import { selectEffectiveToolId, useToolStore } from './toolStore'
import styles from './DrawStylePicker.module.css'

/** 굵기 아이콘의 물결 (Figma `pen-options` 543:2029 의 얇게·굵게, 20×20) */
const WAVE = 'M3 13C6 7 8 15 10 11C12 7 14 7 17 10'
const WAVE_WIDTHS = [2, 4.5]

/** 그리기 툴일 때만 툴바 위에 뜨는 펜 굵기·색 선택 (PRD 4.8, Figma C1·C2) */
export function DrawStylePicker() {
  const isDrawing = useToolStore((state) => selectEffectiveToolId(state) === 'draw')
  const { color, width, setColor, setWidth } = useDrawStyleStore()
  const [pickerOpen, setPickerOpen] = useState(false)

  if (!isDrawing) return null

  const custom = !isPresetColor(color)

  return (
    <div role="group" aria-label="펜 설정" className={styles.picker}>
      <span className={styles.group}>
        {STROKE_WIDTHS.map(({ label, value }, index) => (
          <button
            key={value}
            type="button"
            className={styles.width}
            aria-label={label}
            aria-pressed={width === value}
            title={label}
            onClick={() => setWidth(value)}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d={WAVE} strokeWidth={WAVE_WIDTHS[index]} strokeLinecap="round" stroke="currentColor" />
            </svg>
          </button>
        ))}
      </span>
      <span className={styles.divider} aria-hidden="true" />
      <span className={styles.group}>
        {STROKE_COLORS.map(({ label, value }) => (
          <button
            key={value}
            type="button"
            className={styles.swatch}
            data-white={value === '#FFFFFF' || undefined}
            style={{ '--swatch': value } as CSSProperties}
            aria-label={label}
            aria-pressed={color === value}
            title={label}
            onClick={() => {
              setColor(value)
              setPickerOpen(false)
            }}
          />
        ))}
        <button
          type="button"
          className={`${styles.swatch} ${styles.custom}`}
          aria-label="직접 선택"
          aria-pressed={custom}
          aria-expanded={pickerOpen}
          aria-haspopup="dialog"
          title={custom ? `직접 선택 · ${color}` : '직접 선택'}
          data-color-picker-toggle=""
          onClick={() => setPickerOpen((open) => !open)}
        />
      </span>
      {pickerOpen && <ColorPicker color={color} onChange={setColor} onClose={() => setPickerOpen(false)} />}
    </div>
  )
}
