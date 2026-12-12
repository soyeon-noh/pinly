import ownerAvatar from '../../assets/icons/avatar-owner.png'
import sampleAvatar from '../../assets/icons/avatar-sample.png'
import { MOCK_OWNER_ID, MOCK_USER_ID } from '../api'
import styles from './Avatar.module.css'

/** 프로필 사진이 생기기 전까지 목 사용자에게 붙이는 시안의 샘플 사진 */
const MOCK_AVATARS: Record<string, string> = {
  [MOCK_OWNER_ID]: ownerAvatar,
  [MOCK_USER_ID]: sampleAvatar,
}

interface AvatarProps {
  userId: string
  /** 사진이 없을 때 첫 글자를 보여준다 */
  name: string
  size: 20 | 28 | 32
}

/** 동그란 프로필 사진. 사진이 없으면 이름 첫 글자 */
export function Avatar({ userId, name, size }: AvatarProps) {
  const src = MOCK_AVATARS[userId]
  if (src) return <img src={src} alt="" width={size} height={size} className={styles.avatar} />
  return (
    <span className={`${styles.avatar} ${styles.initial}`} style={{ width: size, height: size, fontSize: size * 0.45 }} aria-hidden="true">
      {name.slice(0, 1)}
    </span>
  )
}
