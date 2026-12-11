import { describe, expect, it } from 'vitest'
import { filterProjectLogs, formatRoundDate, nextFeedbackLogName, nextProjectLogName } from './projectLogs'
import type { ProjectLog } from './types'

const card = (name: string, rows: string[]) =>
  ({ name, feedbackLogs: rows.map((row) => ({ name: row })) }) as ProjectLog

describe('formatRoundDate', () => {
  it('연·월·일을 두 자리씩 이어 붙인다', () => {
    expect(formatRoundDate(new Date(2026, 8, 6))).toBe('260906')
  })
})

describe('nextProjectLogName', () => {
  it('비어 있는 가장 작은 번호를 쓴다', () => {
    expect(nextProjectLogName([])).toBe('피드백 로그 1')
    expect(nextProjectLogName(['피드백 로그 1', 'Scene 3'])).toBe('피드백 로그 2')
    expect(nextProjectLogName(['피드백 로그 2'])).toBe('피드백 로그 1')
  })
})

describe('nextFeedbackLogName', () => {
  const date = new Date(2026, 6, 22)

  it('첫 라운드는 1번이다', () => {
    expect(nextFeedbackLogName([], date)).toBe('260722 라운드 1')
  })

  it('가장 큰 라운드 번호 다음을 쓴다', () => {
    expect(nextFeedbackLogName(['260721 라운드 1', '260722 라운드 3'], date)).toBe('260722 라운드 4')
  })

  it('번호를 읽을 수 없는 이름은 개수로 센다', () => {
    expect(nextFeedbackLogName(['수정본', '최종'], date)).toBe('260722 라운드 3')
  })
})

describe('filterProjectLogs', () => {
  const cards = [card('Scene 3', ['Round 1', 'Round 2']), card('Character', ['Log 1'])]

  it('빈 검색어는 전체를 돌려준다', () => {
    expect(filterProjectLogs(cards, '  ')).toBe(cards)
  })

  it('카드 이름이 맞으면 행을 모두 보여준다', () => {
    expect(filterProjectLogs(cards, 'SCENE')).toEqual([cards[0]])
  })

  it('행 이름만 맞으면 그 행만 보여준다', () => {
    const [result, ...rest] = filterProjectLogs(cards, 'round 2')
    expect(rest).toEqual([])
    expect(result.feedbackLogs.map((row) => row.name)).toEqual(['Round 2'])
  })

  it('맞는 것이 없으면 빈 목록', () => {
    expect(filterProjectLogs(cards, 'nope')).toEqual([])
  })
})
