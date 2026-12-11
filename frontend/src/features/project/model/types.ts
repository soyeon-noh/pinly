/** 백엔드 `ProjectMember` 중 화면에 필요한 부분 */
export interface ProjectMember {
  id: string
  name: string
}

/** 백엔드 `Project` 중 화면에 필요한 부분 */
export interface Project {
  id: string
  name: string
  /** 프로젝트 마스터. 다른 사람이 만든 로그도 고칠 수 있다 */
  ownerId: string
  members: ProjectMember[]
}

export interface CurrentUser {
  id: string
}
