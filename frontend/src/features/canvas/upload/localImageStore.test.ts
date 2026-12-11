import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import type { LocalImage } from './readLocalImage'
import { decodedLocalImage, useLocalImageStore } from './localImageStore'

const local = (url: string): LocalImage => ({ url, image: { src: url } as HTMLImageElement, width: 100, height: 50 })

describe('localImageStore', () => {
  let revoke: MockInstance<typeof URL.revokeObjectURL>

  beforeEach(() => {
    revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  })

  afterEach(() => {
    useLocalImageStore.getState().clear()
    revoke.mockRestore()
  })

  it('다 올린 이미지의 원본 URL 과 디코딩한 이미지를 S3 키에 이어 둔다', () => {
    // given
    const image = local('blob:a')

    // when
    useLocalImageStore.getState().remember(image, 'projects/x/a.png')

    // then
    expect(useLocalImageStore.getState().localUrls).toEqual({ 'projects/x/a.png': 'blob:a' })
    expect(decodedLocalImage('blob:a')).toBe(image.image)
    expect(revoke).not.toHaveBeenCalled()
  })

  it('캔버스를 떠나면 원본 URL 을 모두 놓아준다', () => {
    // given
    useLocalImageStore.getState().remember(local('blob:a'), 'a')
    useLocalImageStore.getState().remember(local('blob:b'), 'b')

    // when
    useLocalImageStore.getState().clear()

    // then
    expect(useLocalImageStore.getState().localUrls).toEqual({})
    expect(revoke.mock.calls.map(([url]) => url).sort()).toEqual(['blob:a', 'blob:b'])
    expect(decodedLocalImage('blob:a')).toBeUndefined()
  })
})
