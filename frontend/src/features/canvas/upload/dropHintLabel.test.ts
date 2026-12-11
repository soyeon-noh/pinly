import { describe, expect, it } from 'vitest'
import { dropHintLabel } from './dropHintLabel'

describe('dropHintLabel', () => {
  it('여러 장이면 장수를 알린다', () => {
    expect(dropHintLabel(1)).toBe('참고 이미지로 추가')
    expect(dropHintLabel(3)).toBe('참고 이미지 3장으로 추가')
  })

  it('끄는 동안 개수를 알 수 없으면(0) 한 장으로 본다', () => {
    expect(dropHintLabel(0)).toBe('참고 이미지로 추가')
  })
})
