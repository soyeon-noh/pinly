import { describe, expect, it } from 'vitest'
import { hexToHsv, hsvToHex, normalizeHex } from './color'

describe('normalizeHex', () => {
  it('# 유무·대소문자·3자리를 #RRGGBB 대문자로 맞춘다', () => {
    expect(normalizeHex('#e53935')).toBe('#E53935')
    expect(normalizeHex('e53935')).toBe('#E53935')
    expect(normalizeHex(' #f0a ')).toBe('#FF00AA')
  })

  it('색이 아니면 null', () => {
    expect(normalizeHex('#12345')).toBeNull()
    expect(normalizeHex('red')).toBeNull()
    expect(normalizeHex('')).toBeNull()
  })
})

describe('hexToHsv / hsvToHex', () => {
  it('기본 색을 오간다', () => {
    expect(hexToHsv('#FF0000')).toEqual({ h: 0, s: 1, v: 1 })
    expect(hexToHsv('#000000')).toEqual({ h: 0, s: 0, v: 0 })
    expect(hsvToHex({ h: 120, s: 1, v: 1 })).toBe('#00FF00')
    expect(hsvToHex({ h: 240, s: 1, v: 0.5 })).toBe('#000080')
    expect(hsvToHex({ h: 0, s: 0, v: 1 })).toBe('#FFFFFF')
  })

  it('시안 예시 #E53935 와 펜 프리셋이 왕복해도 같은 값이다', () => {
    for (const hex of ['#E53935', '#2D2D2D', '#C87400', '#00AA3E', '#3B82F6', '#8B5CF6']) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex)
    }
  })

  it('색상환 끝(360)은 처음(0)과 같은 빨강이다', () => {
    expect(hsvToHex({ h: 360, s: 1, v: 1 })).toBe('#FF0000')
  })
})
