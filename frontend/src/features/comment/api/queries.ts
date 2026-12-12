import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { newId } from '../../../shared/api'
import { PENDING_PIN_NUMBER, type Pin } from '../model/types'
import { usePinUiStore } from '../model/pinUiStore'
import { useCommentRepository } from './commentRepository'

export const pinKeys = {
  list: (canvasId: string) => ['pins', canvasId] as const,
}

export function usePinsQuery(canvasId: string) {
  const repository = useCommentRepository()
  return useQuery({ queryKey: pinKeys.list(canvasId), queryFn: () => repository.listPins(canvasId) })
}

/** 캐시를 먼저 고치고(낙관적 업데이트), 실패하면 되돌린 뒤 항상 다시 읽는다 */
function usePinEdit<Input>(
  canvasId: string,
  mutationFn: (input: Input) => Promise<unknown>,
  apply: (pins: Pin[], input: Input) => Pin[],
) {
  const queryClient = useQueryClient()
  const queryKey = pinKeys.list(canvasId)
  return useMutation({
    mutationFn,
    onMutate: async (input: Input) => {
      await queryClient.cancelQueries({ queryKey })
      const previous = queryClient.getQueryData<Pin[]>(queryKey)
      if (previous) queryClient.setQueryData(queryKey, apply(previous, input))
      return { previous }
    },
    onError: (_error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  })
}

const patchPin = (pins: Pin[], id: string, patch: Partial<Pin> | ((pin: Pin) => Partial<Pin>)) =>
  pins.map((pin) => (pin.id === id ? { ...pin, ...(typeof patch === 'function' ? patch(pin) : patch) } : pin))

/** 핀을 만든다. 화면에는 임시 id 로 먼저 보이고, 저장되면 열린 스레드를 진짜 id 로 옮긴다 */
export function useCreatePin(canvasId: string, authorId: string) {
  const repository = useCommentRepository()
  const queryClient = useQueryClient()
  const queryKey = pinKeys.list(canvasId)
  return useMutation({
    mutationFn: ({ body, posX, posY }: { tempId: string; body: string; posX: number; posY: number }) =>
      repository.createPin(canvasId, { body, posX, posY }),
    onMutate: async ({ tempId, body, posX, posY }) => {
      await queryClient.cancelQueries({ queryKey })
      const previous = queryClient.getQueryData<Pin[]>(queryKey) ?? []
      const at = new Date().toISOString()
      const pin: Pin = {
        // 번호는 서버가 정한다. 지운 번호를 다시 쓰지 않으므로 여기서 짐작하면 틀릴 수 있어, 저장 전까지 0(번호 없음)이다
        id: tempId, canvasId, number: PENDING_PIN_NUMBER, authorId, body, posX, posY,
        resolved: false, unread: false, createdAt: at, updatedAt: at, replies: [],
      }
      queryClient.setQueryData(queryKey, [...previous, pin])
      return { previous }
    },
    onSuccess: (pin, { tempId }) => {
      queryClient.setQueryData<Pin[]>(queryKey, (pins) => pins?.map((p) => (p.id === tempId ? pin : p)))
      usePinUiStore.getState().replaceId(tempId, pin.id)
    },
    onError: (_error, { tempId }, context) => {
      if (context) queryClient.setQueryData(queryKey, context.previous)
      usePinUiStore.getState().closeIf(tempId)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  })
}

export function useAddReply(canvasId: string, authorId: string) {
  const repository = useCommentRepository()
  return usePinEdit(
    canvasId,
    ({ pinId, body }: { pinId: string; body: string }) => repository.addReply(pinId, { body }),
    (pins, { pinId, body }) => {
      const at = new Date().toISOString()
      return patchPin(pins, pinId, (pin) => ({
        unread: false,
        replies: [...pin.replies, { id: newId(), parentId: pinId, authorId, body, createdAt: at, updatedAt: at }],
      }))
    },
  )
}

/** 핀 또는 답글의 본문을 고친다 */
export function useEditBody(canvasId: string) {
  const repository = useCommentRepository()
  return usePinEdit(
    canvasId,
    ({ commentId, body }: { commentId: string; body: string }) => repository.editBody(commentId, body),
    (pins, { commentId, body }) =>
      pins.map((pin) =>
        pin.id === commentId
          ? { ...pin, body }
          : { ...pin, replies: pin.replies.map((reply) => (reply.id === commentId ? { ...reply, body } : reply)) },
      ),
  )
}

export function useMovePin(canvasId: string) {
  const repository = useCommentRepository()
  return usePinEdit(
    canvasId,
    ({ pinId, posX, posY }: { pinId: string; posX: number; posY: number }) => repository.movePin(pinId, posX, posY),
    (pins, { pinId, posX, posY }) => patchPin(pins, pinId, { posX, posY }),
  )
}

export function useSetResolved(canvasId: string) {
  const repository = useCommentRepository()
  return usePinEdit(
    canvasId,
    ({ pinId, resolved }: { pinId: string; resolved: boolean }) =>
      resolved ? repository.resolve(pinId) : repository.reopen(pinId),
    (pins, { pinId, resolved }) => patchPin(pins, pinId, { resolved }),
  )
}

export function useSetUnread(canvasId: string) {
  const repository = useCommentRepository()
  return usePinEdit(
    canvasId,
    ({ pinId, unread }: { pinId: string; unread: boolean }) =>
      unread ? repository.markUnread(pinId) : repository.markRead(pinId),
    (pins, { pinId, unread }) => patchPin(pins, pinId, { unread }),
  )
}

export function useRemovePin(canvasId: string) {
  const repository = useCommentRepository()
  return usePinEdit(
    canvasId,
    (pinId: string) => repository.remove(pinId),
    (pins, pinId) => pins.filter((pin) => pin.id !== pinId),
  )
}
