import { create } from 'zustand'

/**
 * 펜 색 8개 (Figma `pen-options`, node 543:2029). 순서도 시안과 같다.
 * 그 밖의 색은 맨 끝 "직접 선택"의 색상 선택기로 고른다 (Figma C2, 12/11 사용자 결정).
 */
export const STROKE_COLORS = [
  { label: '검정', value: '#2D2D2D' },
  { label: '빨강', value: '#EF4444' },
  { label: '주황', value: '#C87400' },
  { label: '노랑', value: '#F59E0B' },
  { label: '초록', value: '#00AA3E' },
  { label: '파랑', value: '#3B82F6' },
  { label: '보라', value: '#8B5CF6' },
  { label: '흰색', value: '#FFFFFF' },
] as const

/**
 * 펜 굵기 2종. **화면 px** 이다 — 그리는 순간의 배율로 나눠 원고(stage) px 로 저장한다 (`stageStrokeWidth`).
 * 원고 px 로 고정하면 큰 원고를 축소해 볼 때 선이 실선 한 줄처럼 얇아져서 바꿨다 (12/19 사용자 피드백).
 */
export const STROKE_WIDTHS = [
  { label: '얇게', value: 4 },
  { label: '굵게', value: 12 },
] as const

/** 프리셋 8색 중 하나인지. 아니면 "직접 선택"이 선택된 것으로 보여준다 */
export const isPresetColor = (color: string) =>
  STROKE_COLORS.some(({ value }) => value.toUpperCase() === color.toUpperCase())

interface DrawStyleState {
  color: string
  width: number
  setColor(color: string): void
  setWidth(width: number): void
}

export const useDrawStyleStore = create<DrawStyleState>()((set) => ({
  // 교정 표준인 빨강으로 시작한다
  color: STROKE_COLORS[1].value,
  width: STROKE_WIDTHS[0].value,
  setColor: (color) => set({ color }),
  setWidth: (width) => set({ width }),
}))
