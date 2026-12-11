import { describe, expect, it } from 'vitest'
import { canEditLog, cardDeleteBlock, DELETE_BLOCKED, rowDeleteBlock } from './permissions'
import type { FeedbackLog, ProjectLog } from './types'

describe('canEditLog', () => {
  const log = { createdBy: 'author' }

  it('만든 사람은 고칠 수 있다', () => {
    expect(canEditLog(log, { userId: 'author', isProjectOwner: false })).toBe(true)
  })

  it('다른 사람은 고칠 수 없다', () => {
    expect(canEditLog(log, { userId: 'other', isProjectOwner: false })).toBe(false)
  })

  it('프로젝트 마스터는 누가 만든 것이든 고칠 수 있다', () => {
    expect(canEditLog(log, { userId: 'owner', isProjectOwner: true })).toBe(true)
  })

  it('누가 보는지 모르면(불러오는 중) 고칠 수 없다', () => {
    expect(canEditLog(log, null)).toBe(false)
  })
})

describe('삭제 규칙', () => {
  const row = (id: string, createdBy: string): FeedbackLog => ({
    id, projectLogId: 'card', canvasId: `c-${id}`, name: id, createdBy, status: null, createdAt: '', updatedAt: '',
  })
  const card = (...rows: FeedbackLog[]): ProjectLog => ({
    id: 'card', projectId: 'p', name: 'card', createdBy: 'author', createdAt: '', updatedAt: '', feedbackLogs: rows,
  })
  const author = { userId: 'author', isProjectOwner: false }
  const owner = { userId: 'owner', isProjectOwner: true }

  it('카드의 마지막 행은 지울 수 없다', () => {
    expect(rowDeleteBlock(card(row('a', 'author')))).toBe(DELETE_BLOCKED.lastRow)
    expect(rowDeleteBlock(card(row('a', 'author'), row('b', 'author')))).toBeNull()
  })

  it('프로젝트의 마지막 카드는 프로젝트 마스터도 지울 수 없다', () => {
    expect(cardDeleteBlock(card(row('a', 'author')), 1, owner)).toBe(DELETE_BLOCKED.lastCard)
  })

  it('카드 주인은 자기 행만 든 카드를 지울 수 있지만, 남의 행이 있으면 프로젝트 마스터만 지운다', () => {
    const mixed = card(row('a', 'author'), row('b', 'other'))
    expect(cardDeleteBlock(card(row('a', 'author')), 2, author)).toBeNull()
    expect(cardDeleteBlock(mixed, 2, author)).toBe(DELETE_BLOCKED.othersRows)
    expect(cardDeleteBlock(mixed, 2, owner)).toBeNull()
  })
})
