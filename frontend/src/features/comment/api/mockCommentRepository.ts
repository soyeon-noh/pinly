import {
  createJsonStore,
  isoNow,
  MOCK_OWNER_ID,
  MOCK_USER_ID,
  newId,
  NotFoundError,
  type MockRepositoryOptions,
} from '../../../shared/api'
import { SAMPLE_CANVAS_ID, SAMPLE_ROUND_1_CANVAS_ID } from '../../canvas'
import type { Pin, Reply } from '../model/types'
import { isUnread, type PinRead } from '../model/unread'
import type { CommentRepository } from './commentRepository'

const STORAGE_KEY = 'pinly:mock:comments'
/** 캔버스마다 마지막으로 쓴 핀 번호. 지운 번호를 다시 쓰지 않으려고 따로 둔다 */
const NUMBERS_KEY = 'pinly:mock:comment-numbers'
/** 사람마다 핀을 언제 읽었는지 (백엔드에 새로 필요한 comment_read 테이블) */
const READS_KEY = 'pinly:mock:comment-reads'

/** 백엔드 comment 테이블 한 행. 핀과 답글이 같은 테이블에 있다 */
interface CommentRow {
  id: string
  canvasId: string
  parentId: string | null
  /** 핀만. 답글은 null */
  number: number | null
  authorId: string
  body: string
  posX: number | null
  posY: number | null
  resolved: boolean
  createdAt: string
  updatedAt: string
}

const byCreatedAt = (a: CommentRow, b: CommentRow) => a.createdAt.localeCompare(b.createdAt)

const toReply = (row: CommentRow): Reply => ({
  id: row.id,
  parentId: row.parentId as string,
  authorId: row.authorId,
  body: row.body,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
})

const HOUR_MS = 3_600_000

/**
 * 처음 열 때 있는 데모 핀. 시안처럼 프로젝트 마스터(호떡)가 남긴 핀이라 찹쌀에게는 안 읽음이다.
 * 이전 라운드(260721 라운드 1)에는 해결된 핀과 찹쌀의 답글이 있다.
 */
function seedComments(): CommentRow[] {
  const ago = (hours: number) => new Date(Date.now() - hours * HOUR_MS).toISOString()
  const row = (patch: Partial<CommentRow> & Pick<CommentRow, 'id' | 'canvasId' | 'authorId' | 'body'>) => {
    const createdAt = patch.createdAt ?? ago(1)
    return {
      parentId: null, number: null, posX: null, posY: null, resolved: false,
      createdAt, updatedAt: createdAt, ...patch,
    } satisfies CommentRow
  }
  return [
    row({ id: 'seed-pin-1', canvasId: SAMPLE_CANVAS_ID, number: 1, authorId: MOCK_OWNER_ID,
      body: '이거 이렇게 바꿔주세요', posX: 560, posY: 300, createdAt: ago(3) }),
    row({ id: 'seed-pin-2', canvasId: SAMPLE_CANVAS_ID, number: 2, authorId: MOCK_OWNER_ID,
      body: '이것도 이렇게 바꿔주세요 감사합니다', posX: 1180, posY: 620, createdAt: ago(0.1) }),
    row({ id: 'seed-round-1-pin-1', canvasId: SAMPLE_ROUND_1_CANVAS_ID, number: 1, authorId: MOCK_OWNER_ID,
      body: '이거 이렇게 바꿔주세요', posX: 560, posY: 300, resolved: true, createdAt: ago(72) }),
    row({ id: 'seed-round-1-reply-1', canvasId: SAMPLE_ROUND_1_CANVAS_ID, parentId: 'seed-round-1-pin-1',
      authorId: MOCK_USER_ID, body: '네, 확인했습니다. 수정해서 다시 올릴게요!', createdAt: ago(71) }),
    row({ id: 'seed-round-1-pin-2', canvasId: SAMPLE_ROUND_1_CANVAS_ID, number: 2, authorId: MOCK_OWNER_ID,
      body: '이것도 이렇게 바꿔주세요 감사합니다', posX: 1180, posY: 620, createdAt: ago(70) }),
  ]
}

const seedNumbers = () => ({ [SAMPLE_CANVAS_ID]: 2, [SAMPLE_ROUND_1_CANVAS_ID]: 2 })

/**
 * localStorage 에 코멘트를 저장하는 목.
 * 한계: 실제 DB 는 핀 삭제 시 연결된 피드백의 comment_id 를 NULL 로 바꾸지만(ON DELETE SET NULL),
 * 목은 피드백 저장소를 건드리지 않는다. 화면은 사라진 commentId 를 "삭제된 핀"으로 다룬다.
 */
export function createMockCommentRepository({
  storage,
  now = isoNow,
  currentUserId = MOCK_USER_ID,
}: MockRepositoryOptions): CommentRepository {
  const table = createJsonStore<CommentRow[]>(storage, STORAGE_KEY, seedComments)
  const numbers = createJsonStore<Record<string, number>>(storage, NUMBERS_KEY, seedNumbers)
  const reads = createJsonStore<PinRead[]>(storage, READS_KEY, () => [])

  const findRow = (rows: CommentRow[], id: string, kind: 'comment' | 'pin') => {
    const row = rows.find((r) => r.id === id && (kind === 'comment' || r.parentId === null))
    if (!row) throw new NotFoundError(kind, id)
    return row
  }

  const update = (id: string, kind: 'comment' | 'pin', patch: Partial<CommentRow>) => {
    const rows = table.read()
    findRow(rows, id, kind)
    table.write(rows.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: now() } : r)))
  }

  const setRead = (pinId: string, readAt: string | null) => {
    const others = reads.read().filter((r) => !(r.userId === currentUserId && r.pinId === pinId))
    reads.write([...others, { userId: currentUserId, pinId, readAt }])
  }

  const toPin = (row: CommentRow, rows: CommentRow[], readRows: PinRead[]): Pin => {
    const replies = rows.filter((r) => r.parentId === row.id).sort(byCreatedAt)
    const read = readRows.find((r) => r.userId === currentUserId && r.pinId === row.id)
    return {
      id: row.id,
      canvasId: row.canvasId,
      number: row.number ?? 0,
      authorId: row.authorId,
      body: row.body,
      posX: row.posX as number,
      posY: row.posY as number,
      resolved: row.resolved,
      unread: isUnread(currentUserId, [row, ...replies], read),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      replies: replies.map(toReply),
    }
  }

  return {
    async listPins(canvasId) {
      const rows = table.read()
      const readRows = reads.read()
      return rows
        .filter((r) => r.canvasId === canvasId && r.parentId === null)
        .sort(byCreatedAt)
        .map((row) => toPin(row, rows, readRows))
    },

    async createPin(canvasId, { body, posX, posY }) {
      const counters = numbers.read()
      const number = (counters[canvasId] ?? 0) + 1
      numbers.write({ ...counters, [canvasId]: number })
      const at = now()
      const row: CommentRow = {
        id: newId(), canvasId, parentId: null, number, authorId: currentUserId, body,
        posX, posY, resolved: false, createdAt: at, updatedAt: at,
      }
      const rows = [...table.read(), row]
      table.write(rows)
      return toPin(row, rows, reads.read())
    },

    async addReply(pinId, { body }) {
      const rows = table.read()
      const pin = findRow(rows, pinId, 'pin')
      const at = now()
      const row: CommentRow = {
        id: newId(), canvasId: pin.canvasId, parentId: pin.id, number: null, authorId: currentUserId, body,
        posX: null, posY: null, resolved: false, createdAt: at, updatedAt: at,
      }
      table.write([...rows, row])
      // 답글을 단 사람은 스레드를 읽은 것이다
      setRead(pin.id, at)
      return toReply(row)
    },

    async editBody(commentId, body) {
      update(commentId, 'comment', { body })
    },

    async movePin(pinId, posX, posY) {
      update(pinId, 'pin', { posX, posY })
    },

    async resolve(pinId) {
      update(pinId, 'pin', { resolved: true })
    },

    async reopen(pinId) {
      update(pinId, 'pin', { resolved: false })
    },

    async markRead(pinId) {
      findRow(table.read(), pinId, 'pin')
      setRead(pinId, now())
    },

    async markUnread(pinId) {
      findRow(table.read(), pinId, 'pin')
      setRead(pinId, null)
    },

    async remove(commentId) {
      const rows = table.read()
      findRow(rows, commentId, 'comment')
      table.write(rows.filter((r) => r.id !== commentId && r.parentId !== commentId))
      reads.write(reads.read().filter((r) => r.pinId !== commentId))
    },
  }
}
