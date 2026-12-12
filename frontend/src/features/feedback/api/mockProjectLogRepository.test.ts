import { beforeEach, describe, expect, it } from 'vitest'
import { NotFoundError } from '../../../shared/api'
import { fakeClock } from '../../../test/fakeClock'
import { createMockProjectLogRepository } from './mockProjectLogRepository'

describe('목 프로젝트 로그 저장소', () => {
  beforeEach(() => localStorage.clear())

  const create = (currentUserId = 'me') =>
    createMockProjectLogRepository({ storage: localStorage, now: fakeClock(), currentUserId })
  const firstLog = { name: 'Log 1', canvasId: 'c1' }

  it('시드 프로젝트의 카드는 항상 행을 하나 이상 가진다', async () => {
    // when
    const cards = await create().listProjectLogs('demo')

    // then
    expect(cards.length).toBeGreaterThan(0)
    expect(cards.every((card) => card.feedbackLogs.length > 0)).toBe(true)
  })

  it('카드는 첫 행과 함께 만들어지고, 첫 행의 상태는 없다', async () => {
    // when
    const card = await create().createProjectLog('p1', { name: '260916', firstLog })

    // then
    expect(card.feedbackLogs).toHaveLength(1)
    expect(card.feedbackLogs[0]).toMatchObject({ name: 'Log 1', canvasId: 'c1', status: null })
  })

  it('카드와 행은 최신순으로 나오고 프로젝트별로 나뉜다', async () => {
    // given
    const repository = create()
    const older = await repository.createProjectLog('p1', { name: 'older', firstLog })
    await repository.createProjectLog('p2', { name: 'other', firstLog })
    await repository.createProjectLog('p1', { name: 'newer', firstLog })
    await repository.createFeedbackLog(older.id, { name: 'Log 2', canvasId: 'c2' })

    // when
    const cards = await repository.listProjectLogs('p1')

    // then
    expect(cards.map((card) => card.name)).toEqual(['newer', 'older'])
    expect(cards[1].feedbackLogs.map((row) => row.name)).toEqual(['Log 2', 'Log 1'])
  })

  it('이름을 바꾸고 상태를 지정·해제할 수 있으며 다시 만들어도 남아 있다', async () => {
    // given
    const repository = create()
    const card = await repository.createProjectLog('p1', { name: '260916', firstLog })
    const [row] = card.feedbackLogs

    // when
    await repository.renameProjectLog(card.id, 'Scene 1')
    await repository.renameFeedbackLog(row.id, 'Round 1')
    await repository.changeFeedbackLogStatus(row.id, 'PENDING_REVIEW')

    // then
    const [loaded] = await create().listProjectLogs('p1')
    expect(loaded.name).toBe('Scene 1')
    expect(loaded.feedbackLogs[0]).toMatchObject({ name: 'Round 1', status: 'PENDING_REVIEW' })

    // when
    await repository.changeFeedbackLogStatus(row.id, null)

    // then
    const [cleared] = await create().listProjectLogs('p1')
    expect(cleared.feedbackLogs[0].status).toBeNull()
  })

  it('카드와 행에는 만든 사람이 기록된다. 남의 카드에 더한 행은 더한 사람의 것이다', async () => {
    // given
    const card = await create('author').createProjectLog('p1', { name: 'c', firstLog })

    // when
    const added = await create('owner').createFeedbackLog(card.id, { name: 'Log 2', canvasId: 'c2' })

    // then
    expect(card.createdBy).toBe('author')
    expect(card.feedbackLogs[0].createdBy).toBe('author')
    expect(added.createdBy).toBe('owner')
  })

  it('없는 카드·행을 다루면 NotFoundError', async () => {
    const repository = create()
    await expect(repository.renameProjectLog('nope', 'x')).rejects.toBeInstanceOf(NotFoundError)
    await expect(repository.changeFeedbackLogStatus('nope', null)).rejects.toBeInstanceOf(NotFoundError)
    await expect(
      repository.createFeedbackLog('nope', { name: 'x', canvasId: 'c' }),
    ).rejects.toBeInstanceOf(NotFoundError)
  })

  it('행을 지우면 그 행만 사라지고, 카드를 지우면 카드와 행이 모두 사라진다', async () => {
    // given
    const repository = create()
    const card = await repository.createProjectLog('p', { name: 'A', firstLog })
    const second = await repository.createFeedbackLog(card.id, { name: 'Log 2', canvasId: 'c2' })
    const other = await repository.createProjectLog('p', { name: 'B', firstLog: { name: 'Log 1', canvasId: 'c3' } })

    // when
    await repository.deleteFeedbackLog(second.id)

    // then
    let cards = await create().listProjectLogs('p')
    expect(cards.find(({ id }) => id === card.id)!.feedbackLogs.map(({ name }) => name)).toEqual(['Log 1'])

    // when
    await repository.deleteProjectLog(card.id)

    // then
    cards = await create().listProjectLogs('p')
    expect(cards.map(({ id }) => id)).toEqual([other.id])
    await expect(repository.deleteProjectLog(card.id)).rejects.toBeInstanceOf(NotFoundError)
    await expect(repository.deleteFeedbackLog(card.feedbackLogs[0].id)).rejects.toBeInstanceOf(NotFoundError)
  })

  it('옛 상태 값(PENDING_CONFIRM·CONFIRMED)으로 저장된 데이터를 PRD 이름으로 바꿔 다시 저장한다', async () => {
    // given — 백엔드 V3 에서 이름을 맞추기 전에 저장된 목 데이터
    const at = '2026-01-01T00:00:00.000Z'
    const row = (id: string, status: string | null) => ({
      id, projectLogId: 'card', canvasId: id, name: id, createdBy: 'me', status, createdAt: at, updatedAt: at,
    })
    localStorage.setItem('pinly:mock:project-logs', JSON.stringify({
      projectLogs: [{ id: 'card', projectId: 'p1', name: '로그', createdBy: 'me', createdAt: at, updatedAt: at }],
      feedbackLogs: [row('a', 'PENDING_CONFIRM'), row('b', 'CONFIRMED'), row('c', 'PENDING_REVISION'), row('d', null)],
    }))

    // when
    const [card] = await create().listProjectLogs('p1')

    // then
    const statusOf = (id: string) => card.feedbackLogs.find((log) => log.id === id)?.status
    expect([statusOf('a'), statusOf('b'), statusOf('c'), statusOf('d')])
      .toEqual(['PENDING_REVIEW', 'APPROVED', 'PENDING_REVISION', null])
    expect(localStorage.getItem('pinly:mock:project-logs')).not.toMatch(/PENDING_CONFIRM|"CONFIRMED"/)
  })
})
