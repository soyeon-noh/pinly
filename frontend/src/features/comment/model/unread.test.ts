import { describe, expect, it } from 'vitest'
import { isUnread } from './unread'

const pinByOther = { authorId: 'other', createdAt: '2026-12-01T00:00:00.000Z' }
const myReply = { authorId: 'me', createdAt: '2026-12-02T00:00:00.000Z' }
const otherReply = { authorId: 'other', createdAt: '2026-12-03T00:00:00.000Z' }
const read = (readAt: string | null) => ({ userId: 'me', pinId: 'pin', readAt })

describe('isUnread', () => {
  it('남이 남긴 핀을 아직 열지 않았으면 안 읽음', () => {
    expect(isUnread('me', [pinByOther], undefined)).toBe(true)
  })

  it('열어 본 뒤로 새 글이 없으면 읽음', () => {
    expect(isUnread('me', [pinByOther, myReply], read('2026-12-01T12:00:00.000Z'))).toBe(false)
  })

  it('열어 본 뒤에 남이 답글을 달면 다시 안 읽음', () => {
    expect(isUnread('me', [pinByOther, otherReply], read('2026-12-02T00:00:00.000Z'))).toBe(true)
  })

  it('내 글만 있으면 읽음', () => {
    expect(isUnread('me', [{ authorId: 'me', createdAt: myReply.createdAt }], undefined)).toBe(false)
  })

  it('안 읽음으로 표시하면 내 핀이라도 안 읽음', () => {
    expect(isUnread('me', [{ authorId: 'me', createdAt: myReply.createdAt }], read(null))).toBe(true)
  })
})
