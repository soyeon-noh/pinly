/** 색상 선택기(Figma `colour-picker` 543:2057)의 색 계산. 문서에는 `#RRGGBB` 대문자로 저장한다 */

/** h: 0~360, s·v: 0~1 */
export interface Hsv {
  h: number
  s: number
  v: number
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

/** `#abc`·`abc`·`#AABBCC` 를 `#AABBCC` 로. 색이 아니면 null */
export function normalizeHex(input: string): string | null {
  const raw = input.trim().replace(/^#/, '')
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)) return null
  const full = raw.length === 3 ? [...raw].map((digit) => digit + digit).join('') : raw
  return `#${full.toUpperCase()}`
}

export function hexToHsv(hex: string): Hsv {
  const normalized = normalizeHex(hex) ?? '#000000'
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(normalized.slice(start, start + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const delta = max - Math.min(r, g, b)
  let h = 0
  if (delta > 0) {
    if (max === r) h = ((g - b) / delta) % 6
    else if (max === g) h = (b - r) / delta + 2
    else h = (r - g) / delta + 4
  }
  return { h: (h * 60 + 360) % 360, s: max === 0 ? 0 : delta / max, v: max }
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const saturation = clamp01(s)
  const value = clamp01(v)
  const hue = (((h % 360) + 360) % 360) / 60
  const chroma = value * saturation
  const x = chroma * (1 - Math.abs((hue % 2) - 1))
  const [r, g, b] =
    hue < 1 ? [chroma, x, 0] : hue < 2 ? [x, chroma, 0] : hue < 3 ? [0, chroma, x]
    : hue < 4 ? [0, x, chroma] : hue < 5 ? [x, 0, chroma] : [chroma, 0, x]
  const m = value - chroma
  const channel = (c: number) => Math.round((c + m) * 255).toString(16).padStart(2, '0')
  return `#${channel(r)}${channel(g)}${channel(b)}`.toUpperCase()
}
