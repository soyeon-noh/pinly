import drawDefault from '../../../assets/toolbar/draw-default.svg'
import drawDisabled from '../../../assets/toolbar/draw-disabled.svg'
import drawHover from '../../../assets/toolbar/draw-hover.svg'
import drawPressed from '../../../assets/toolbar/draw-pressed.svg'
import drawSelected from '../../../assets/toolbar/draw-selected.svg'
import imageDefault from '../../../assets/toolbar/image-default.svg'
import imageDisabled from '../../../assets/toolbar/image-disabled.svg'
import imageHover from '../../../assets/toolbar/image-hover.svg'
import imagePressed from '../../../assets/toolbar/image-pressed.svg'
import imageSelected from '../../../assets/toolbar/image-selected.svg'
import panDefault from '../../../assets/toolbar/pan-default.svg'
import panDisabled from '../../../assets/toolbar/pan-disabled.svg'
import panHover from '../../../assets/toolbar/pan-hover.svg'
import panPressed from '../../../assets/toolbar/pan-pressed.svg'
import panSelected from '../../../assets/toolbar/pan-selected.svg'
import pinGlyphDisabled from '../../../assets/toolbar/pin-glyph-disabled.svg'
import pinGlyphSelected from '../../../assets/toolbar/pin-glyph-selected.svg'
import pinGlyph from '../../../assets/toolbar/pin-glyph.svg'
import selectDefault from '../../../assets/toolbar/select-default.svg'
import selectDisabled from '../../../assets/toolbar/select-disabled.svg'
import selectHover from '../../../assets/toolbar/select-hover.svg'
import selectPressed from '../../../assets/toolbar/select-pressed.svg'
import selectSelected from '../../../assets/toolbar/select-selected.svg'
import type { ToolId } from './types'

/** 툴바 자리. `image` 는 툴이 아니라 업로드 팝업을 여는 버튼이다 (PRD 4.9) */
export type ToolbarSlot = ToolId | 'image'

export interface ToolbarIconSet {
  default: string
  hover: string
  pressed: string
  selected: string
  disabled: string
}

/**
 * Figma `toolbar-icons`(node 413:564) 의 상태별 아이콘.
 * 핀만 글리프(20px)이고 상태별 바탕색은 CSS 가 칠한다. 나머지는 바탕까지 그려진 28px 이다.
 */
export const TOOLBAR_ICONS: Record<ToolbarSlot, ToolbarIconSet> = {
  comment: {
    default: pinGlyph,
    hover: pinGlyph,
    pressed: pinGlyph,
    selected: pinGlyphSelected,
    disabled: pinGlyphDisabled,
  },
  select: {
    default: selectDefault,
    hover: selectHover,
    pressed: selectPressed,
    selected: selectSelected,
    disabled: selectDisabled,
  },
  hand: {
    default: panDefault,
    hover: panHover,
    pressed: panPressed,
    selected: panSelected,
    disabled: panDisabled,
  },
  draw: {
    default: drawDefault,
    hover: drawHover,
    pressed: drawPressed,
    selected: drawSelected,
    disabled: drawDisabled,
  },
  image: {
    default: imageDefault,
    hover: imageHover,
    pressed: imagePressed,
    selected: imageSelected,
    disabled: imageDisabled,
  },
}
