import type { ProjectLog } from './types'

/** 날짜 접두어. 시안의 `260916` 형식 (yyMMdd) */
export function formatRoundDate(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getFullYear() % 100)}${pad(date.getMonth() + 1)}${pad(date.getDate())}`
}

/** 새 카드(로그)의 기본 이름. 프로젝트 안에서 겹치지 않는 가장 작은 `피드백 로그 N` (PRD W-01) */
export function nextProjectLogName(existingNames: string[]) {
  const taken = new Set(existingNames)
  let number = 1
  while (taken.has(`피드백 로그 ${number}`)) number += 1
  return `피드백 로그 ${number}`
}

const ROUND_NUMBER = /라운드\s*(\d+)\s*$/

/**
 * 새 행(라운드)의 기본 이름. `날짜 라운드 N` (PRD 4.11, 예: 260722 라운드 2).
 * N 은 카드에 있는 가장 큰 라운드 번호 다음이다. 번호를 읽을 수 없는 이름은 개수로 센다.
 */
export function nextFeedbackLogName(existingNames: string[], date: Date) {
  const numbers = existingNames.map((name) => Number(ROUND_NUMBER.exec(name)?.[1] ?? 0))
  const next = Math.max(existingNames.length, ...numbers) + 1
  return `${formatRoundDate(date)} 라운드 ${next}`
}

/**
 * 이름으로 걸러낸다. 카드 이름이 맞으면 행을 모두 보여주고, 아니면 맞는 행만 보여준다.
 * 빈 검색어는 전체. 대소문자는 구분하지 않는다.
 */
export function filterProjectLogs(projectLogs: ProjectLog[], query: string): ProjectLog[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return projectLogs
  const matches = (name: string) => name.toLowerCase().includes(needle)
  return projectLogs.flatMap((card) => {
    if (matches(card.name)) return [card]
    const rows = card.feedbackLogs.filter((row) => matches(row.name))
    return rows.length > 0 ? [{ ...card, feedbackLogs: rows }] : []
  })
}
