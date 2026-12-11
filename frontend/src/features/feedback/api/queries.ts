import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { canvasKeys, useCanvasRepository } from '../../canvas'
import { nextFeedbackLogName, nextProjectLogName } from '../model/projectLogs'
import type { FeedbackLog, FeedbackStatus, ProjectLog } from '../model/types'
import { useProjectLogRepository } from './projectLogRepository'

const projectLogKeys = {
  list: (projectId: string) => ['project-logs', projectId] as const,
}

export function useProjectLogsQuery(projectId: string) {
  const repository = useProjectLogRepository()
  return useQuery({
    queryKey: projectLogKeys.list(projectId),
    queryFn: () => repository.listProjectLogs(projectId),
  })
}

/** 캐시를 먼저 고치고(낙관적 업데이트), 실패하면 되돌린 뒤 항상 다시 읽는다 */
function useOptimisticEdit<Input>(
  projectId: string,
  mutationFn: (input: Input) => Promise<void>,
  apply: (cards: ProjectLog[], input: Input) => ProjectLog[],
) {
  const queryClient = useQueryClient()
  const queryKey = projectLogKeys.list(projectId)
  return useMutation({
    mutationFn,
    onMutate: async (input: Input) => {
      await queryClient.cancelQueries({ queryKey })
      const previous = queryClient.getQueryData<ProjectLog[]>(queryKey)
      if (previous) queryClient.setQueryData(queryKey, apply(previous, input))
      return { previous }
    },
    onError: (_error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  })
}

const patchRow = (cards: ProjectLog[], id: string, patch: Partial<FeedbackLog>) =>
  cards.map((card) => ({
    ...card,
    feedbackLogs: card.feedbackLogs.map((row) => (row.id === id ? { ...row, ...patch } : row)),
  }))

export function useRenameProjectLog(projectId: string) {
  const repository = useProjectLogRepository()
  return useOptimisticEdit(
    projectId,
    ({ id, name }: { id: string; name: string }) => repository.renameProjectLog(id, name),
    (cards, { id, name }) => cards.map((card) => (card.id === id ? { ...card, name } : card)),
  )
}

export function useRenameFeedbackLog(projectId: string) {
  const repository = useProjectLogRepository()
  return useOptimisticEdit(
    projectId,
    ({ id, name }: { id: string; name: string }) => repository.renameFeedbackLog(id, name),
    (cards, { id, name }) => patchRow(cards, id, { name }),
  )
}

export function useChangeFeedbackLogStatus(projectId: string) {
  const repository = useProjectLogRepository()
  return useOptimisticEdit(
    projectId,
    ({ id, status }: { id: string; status: FeedbackStatus | null }) =>
      repository.changeFeedbackLogStatus(id, status),
    (cards, { id, status }) => patchRow(cards, id, { status }),
  )
}

/** 새 카드 `피드백 로그 N` = 빈 캔버스 + 첫 행 `날짜 라운드 1`. 만든 행을 돌려준다 */
export function useCreateProjectLog(projectId: string) {
  const repository = useProjectLogRepository()
  const canvasRepository = useCanvasRepository()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (existingNames: string[]) => {
      const name = nextFeedbackLogName([], new Date())
      const canvas = await canvasRepository.createCanvas(projectId, name)
      return repository.createProjectLog(projectId, {
        name: nextProjectLogName(existingNames),
        firstLog: { name, canvasId: canvas.id },
      })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: projectLogKeys.list(projectId) }),
  })
}

/** 카드에 새 행(라운드)을 만든다. 수정본을 새로 올리도록 빈 캔버스로 시작한다 */
export function useCreateFeedbackLog(projectId: string) {
  const repository = useProjectLogRepository()
  const canvasRepository = useCanvasRepository()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (card: ProjectLog) => {
      const name = nextFeedbackLogName(card.feedbackLogs.map((row) => row.name), new Date())
      const canvas = await canvasRepository.createCanvas(projectId, name)
      return repository.createFeedbackLog(card.id, { name, canvasId: canvas.id })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: projectLogKeys.list(projectId) }),
  })
}

/**
 * 행(라운드)을 지운다. 패널에서 먼저 빼고, 저장소에서 행 → 캔버스 순으로 지운다.
 * 백엔드가 생기면 한 요청으로 행·캔버스·핀을 지운다 (ON DELETE CASCADE)
 */
export function useDeleteFeedbackLog(projectId: string) {
  const repository = useProjectLogRepository()
  const canvasRepository = useCanvasRepository()
  const queryClient = useQueryClient()
  return useOptimisticEdit(
    projectId,
    async (row: FeedbackLog) => {
      await repository.deleteFeedbackLog(row.id)
      await canvasRepository.deleteCanvas(row.canvasId)
      queryClient.removeQueries({ queryKey: canvasKeys.detail(row.canvasId) })
    },
    (cards, row) =>
      cards.map((card) => ({ ...card, feedbackLogs: card.feedbackLogs.filter(({ id }) => id !== row.id) })),
  )
}

/** 카드(로그)와 그 안의 행·캔버스를 모두 지운다 */
export function useDeleteProjectLog(projectId: string) {
  const repository = useProjectLogRepository()
  const canvasRepository = useCanvasRepository()
  const queryClient = useQueryClient()
  return useOptimisticEdit(
    projectId,
    async (card: ProjectLog) => {
      await repository.deleteProjectLog(card.id)
      for (const { canvasId } of card.feedbackLogs) {
        await canvasRepository.deleteCanvas(canvasId)
        queryClient.removeQueries({ queryKey: canvasKeys.detail(canvasId) })
      }
    },
    (cards, card) => cards.filter(({ id }) => id !== card.id),
  )
}
