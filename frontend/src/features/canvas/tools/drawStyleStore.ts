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
 * 펜 굵기 2종. 기준 폭(900px) 원고에서의 원고 px 이고, 더 넓은 원고는 폭에 비례해 굵어진다
 * (`manuscriptStrokeWidth`). 고정 px 이면 큰 원고에서 너무 얇았고(12/19 피드백), 화면 기준이면
 * 그린 배율마다 굵기가 달라 지저분해서(12/19 사용자 결정) 원고 비례 고정으로 정했다.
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
