/** 한 사람이 한 핀을 언제 읽었는가. readAt 이 null 이면 "안 읽음으로 표시"한 것 */
export interface PinRead {
  userId: string
  pinId: string
  readAt: string | null
}

interface Activity {
  authorId: string
  createdAt: string
}

/**
 * 이 사람에게 안 읽은 핀인가.
 * - 남이 핀을 남기거나 답글을 달았는데 그 뒤로 열어 보지 않았으면 안 읽음
 * - 내가 쓴 것만 있으면 읽음 (내 글은 처음부터 읽은 것으로 친다)
 * - "안 읽음으로 표시"하면 다시 열기 전까지 안 읽음
 */
export function isUnread(userId: string, activities: Activity[], read: PinRead | undefined) {
  if (read && read.readAt === null) return true
  const latestByOthers = activities
    .filter((activity) => activity.authorId !== userId)
    .reduce<string | null>((latest, { createdAt }) => (latest === null || createdAt > latest ? createdAt : latest), null)
  if (latestByOthers === null) return false
  return !read || (read.readAt as string) < latestByOthers
}
