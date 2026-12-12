# pinly — DB 테이블 설계 (작업 컨텍스트)

> 이 문서는 Claude Code가 **DB 스키마 / JPA 엔티티 / 마이그레이션을 구현할 때** 기준으로 삼는 스펙이다.
> 저장 위치: `docs/db-schema.md`. 스택: Spring Boot + PostgreSQL. 캔버스 상세는 `docs/canvas-schema.md` 참고.

---

## 0. 이번 작업 목표 (Claude Code가 할 일)

1. 아래 테이블에 대한 **PostgreSQL 마이그레이션** 작성 (Flyway 기준: `src/main/resources/db/migration/V1__init.sql`)
2. 각 테이블에 대응하는 **JPA 엔티티** 작성 (`domain` 패키지)
3. 상태값은 **Java enum + VARCHAR 매핑** (Postgres ENUM 타입은 사용하지 않음 — 마이그레이션 유연성)
4. 완료 기준: 마이그레이션이 로컬 PostgreSQL에서 오류 없이 적용되고, 엔티티가 컴파일된다

**이번 범위 제외**: 실시간 동기화, 결제 PG 연동 실제 처리(구독은 스키마만), Service/Controller 로직.

---

## 1. 설계 원칙

- **PK는 UUID** — `gen_random_uuid()` (PostgreSQL 13+ 내장). 클라이언트 생성 ID도 허용.
- **테이블명 `app_user`** — `user`는 PostgreSQL 예약어라 피한다.
- **타임스탬프는 `TIMESTAMPTZ`**, `created_at` / `updated_at` 기본. `updated_at`은 앱(JPA `@PreUpdate`) 또는 트리거로 갱신.
- **상태·역할은 VARCHAR + CHECK 제약** (또는 앱 레벨 enum 검증). Postgres ENUM 타입 미사용.
- **FK는 `ON DELETE CASCADE` 기본** (자식 데이터 정리). 예외는 각 테이블에 명시.
- **금액은 `NUMERIC`**, 통화·정수 최소단위 고려.
- 소프트 삭제는 MVP에서 미적용(하드 삭제). 필요 시 `deleted_at` 컬럼으로 확장.

---

## 2. ER 다이어그램

```mermaid
erDiagram
    app_user ||--o{ social_account : has
    app_user ||--o{ project : owns
    app_user ||--o{ project_member : joins
    project  ||--o{ project_member : has
    project  ||--o{ project_log : contains
    project_log ||--o{ feedback_log : rounds
    feedback_log ||--|| canvas : has
    project  ||--o{ asset : owns
    canvas   ||--o{ comment : has
    comment  ||--o{ comment_read : read_by
    app_user ||--o{ comment_read : reads
    comment  ||--o{ comment : replies
    app_user ||--o{ subscription : has
    plan     ||--o{ subscription : chosen_by
    app_user ||--o{ notification : receives
    app_user ||--|| notification_setting : configures
```

---

## 3. 테이블 정의

### 3-1. app_user — 사용자
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | UUID | PK, default gen_random_uuid() | |
| email | VARCHAR(255) | UNIQUE, NOT NULL | 로그인 식별자 |
| password_hash | VARCHAR(255) | NULL 허용 | 소셜 전용 계정은 NULL |
| name | VARCHAR(100) | NOT NULL | 표시 이름 |
| created_at | TIMESTAMPTZ | NOT NULL, default now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, default now() | |

### 3-2. social_account — 소셜 로그인 연동
JWT + 소셜 로그인 병행 → 한 사용자가 여러 소셜 연동 가능.
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | UUID | PK | |
| user_id | UUID | FK → app_user(id), NOT NULL | |
| provider | VARCHAR(20) | NOT NULL | `GOOGLE` / `KAKAO` / `NAVER` 등 |
| provider_user_id | VARCHAR(255) | NOT NULL | 소셜 제공자의 사용자 ID |
| created_at | TIMESTAMPTZ | NOT NULL, default now() | |

제약: `UNIQUE(provider, provider_user_id)`

### 3-3. project — 프로젝트
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | UUID | PK | |
| owner_id | UUID | FK → app_user(id), NOT NULL | 생성자 |
| name | VARCHAR(255) | NOT NULL | |
| share_token | UUID | UNIQUE, NULL 허용 | 링크 공유용 토큰 |
| share_enabled | BOOLEAN | NOT NULL, default false | 링크 공유 on/off |
| share_role | VARCHAR(20) | NOT NULL, default 'VIEWER' | 링크 접속자 권한 |
| created_at | TIMESTAMPTZ | NOT NULL, default now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, default now() | |

### 3-4. project_member — 프로젝트 참여자
링크/초대로 들어온 협업자 관리.
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | UUID | PK | |
| project_id | UUID | FK → project(id), NOT NULL | |
| user_id | UUID | FK → app_user(id), NOT NULL | |
| role | VARCHAR(20) | NOT NULL, default 'EDITOR' | `OWNER` / `EDITOR` / `VIEWER` |
| created_at | TIMESTAMPTZ | NOT NULL, default now() | |

제약: `UNIQUE(project_id, user_id)`

### 3-5. canvas — 캔버스 (JSONB 문서)
라운드(`feedback_log`) 1:1 캔버스 (V3). 상세 구조는 `docs/canvas-schema.md`.
이름은 라운드 이름을 쓰고, 프로젝트는 라운드 → 로그를 거쳐 찾는다.
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | UUID | PK | |
| feedback_log_id | UUID | FK → feedback_log(id) ON DELETE CASCADE, UNIQUE, NOT NULL | 이 캔버스의 라운드 |
| document | JSONB | NOT NULL, default 빈 문서 | 캔버스 시각 요소 |
| last_pin_number | INTEGER | NOT NULL, default 0, CHECK ≥ 0 | 마지막으로 매긴 핀 번호 (V4). 핀을 지워도 줄지 않는다 |
| created_at | TIMESTAMPTZ | NOT NULL, default now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, default now() | |

인덱스: `GIN (document jsonb_path_ops)`

엔티티는 `@DynamicUpdate` — 문서 자동저장이 오래된 엔티티로 `last_pin_number` 를 되돌리지 않게 바뀐 칸만 갱신한다.

### 3-6. asset — 업로드 이미지 메타
캔버스 JSONB는 `s3Key`만 참조 → 실제 업로드 파일 추적·정리·용량 산정용.
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | UUID | PK | |
| project_id | UUID | FK → project(id), NOT NULL | |
| uploader_id | UUID | FK → app_user(id), NOT NULL | |
| s3_key | VARCHAR(512) | UNIQUE, NOT NULL | S3 오브젝트 키 |
| content_type | VARCHAR(100) | NOT NULL | image/png 등 |
| byte_size | BIGINT | NOT NULL | 파일 크기 |
| created_at | TIMESTAMPTZ | NOT NULL, default now() | |

### 3-7. comment — 핀(코멘트) / 답글
캔버스 위 위치 기반 피드백. 답글은 자기참조.
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | UUID | PK | |
| canvas_id | UUID | FK → canvas(id), NOT NULL | |
| parent_id | UUID | FK → comment(id), NULL 허용 | 답글이면 부모 코멘트 |
| author_id | UUID | FK → app_user(id), NOT NULL | |
| body | TEXT | NOT NULL | |
| pos_x | DOUBLE PRECISION | NULL 허용 | 캔버스 좌표(답글은 NULL) |
| pos_y | DOUBLE PRECISION | NULL 허용 | |
| resolved | BOOLEAN | NOT NULL, default false | 해결됨 표시. **팀 공유** |
| number | INTEGER | 핀만 NOT NULL, 답글은 NULL (`ck_comment_number`) | 캔버스 안의 고정 번호 #1, #2… (V4). 지운 번호는 다시 쓰지 않는다 |
| created_at | TIMESTAMPTZ | NOT NULL, default now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, default now() | |

인덱스: `(canvas_id)`, `(parent_id)`, `UNIQUE (canvas_id, number) WHERE number IS NOT NULL`

번호 매기기: 캔버스를 `PESSIMISTIC_WRITE` 로 읽고 `Comment.pin(...)` 이 `canvas.issuePinNumber()` 로 카운터를 올린다. `MAX(number) + 1` 은 쓰지 않는다 (마지막 핀을 지우면 번호를 다시 쓰게 된다).

### 3-7-1. comment_read — 핀 읽음 (사람마다)
읽음은 사람마다 다르다 (V4). 핀(최상위 코멘트)에만 만든다.
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| user_id | UUID | PK, FK → app_user(id) ON DELETE CASCADE | |
| comment_id | UUID | PK, FK → comment(id) ON DELETE CASCADE | 핀 |
| read_at | TIMESTAMPTZ | NULL 허용 | 마지막으로 읽은 시각. NULL = "안 읽음으로 표시"를 골랐다 |

인덱스: `(comment_id)`

안 읽음 계산 (`docs/pin-backend-handoff.md` §2-2): `read_at IS NULL` 이면 안 읽음. 아니면 그 핀에서 **다른 사람**의 마지막 핀·답글 작성 시각과 비교한다 — 다른 사람 활동이 없으면 읽음, 행이 없거나 `read_at` 이 더 이르면 안 읽음. 본문 수정·해결·옮기기는 활동이 아니다.

> **구조 (PRD A안, V3)**: 프로젝트 → 로그(`project_log`, 왼쪽 패널의 카드) → 피드백(`feedback_log`, 라운드, 패널의 행) → 핀.
> 상태와 캔버스는 라운드에 있다. 핀을 할 일로 여는 기능(옛 `feedback` 테이블)은 MVP 제외라 V3에서 지웠다.
> 나중에 B안(카드 하나 = 라운드 하나, 상태는 로그에)을 A/B 테스트할 수 있지만 기준은 A안이다.

### 3-8. project_log — 로그 (카드)
하나의 작업물 단위(예: "Scene 3 background"). 프로젝트 1:N 로그. 프로젝트를 만들면 하나 생긴다(앱 규칙).
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | UUID | PK | |
| project_id | UUID | FK → project(id), NOT NULL | |
| name | VARCHAR(255) | NOT NULL | 로그 이름(수정 가능). 기본값 `피드백 로그 N` |
| created_by | UUID | FK → app_user(id) ON DELETE SET NULL, NULL 허용 | 만든 사람. 이 사람과 프로젝트 마스터만 이름을 고치고 라운드를 더한다. 탈퇴해도 팀 기록은 남긴다 |
| created_at | TIMESTAMPTZ | NOT NULL, default now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, default now() | |

인덱스: `(project_id)`

### 3-9. feedback_log — 피드백 (라운드, 행)
로그 안의 라운드 하나(예: "260722 라운드 2"). 이미지 1장이 놓인 캔버스 하나와 그 위의 핀들을 갖는다.
카드의 최신 라운드가 아니면 캔버스와 핀은 보기만 한다 (`docs/pin-backend-handoff.md` §4).
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | UUID | PK | |
| project_log_id | UUID | FK → project_log(id), NOT NULL | |
| name | VARCHAR(255) | NOT NULL | 기본값 `날짜 라운드 N` (예: `260722 라운드 2`) |
| status | VARCHAR(20) | NULL 허용 | NULL = 상태 없음(상태 추가). 아래 상태값 |
| created_by | UUID | FK → app_user(id) ON DELETE SET NULL, NULL 허용 | 만든 사람. 이 사람과 프로젝트 마스터만 이름과 캔버스를 고친다 |
| created_at | TIMESTAMPTZ | NOT NULL, default now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, default now() | |

status 값(CHECK `ck_feedback_log_status`, PRD 5.2). 사람이 직접 바꾸고 핀을 모두 해결해도 바뀌지 않는다. 메뉴 순서대로:
- `PENDING_REVIEW` — 검토 대기 (업로드됐고 리더가 아직 보지 않음)
- `PENDING_REVISION` — 수정 대기 (피드백이 남아 있고 수정 필요)
- `APPROVED` — 컨펌 완료 (리더가 승인)

값 이름은 PRD 5.2 의 영문 라벨(Pending review / Pending revision / Approved)을 따른다.

인덱스: `(project_log_id)`

### 3-10. plan — 구독 요금제 카탈로그
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | UUID | PK | |
| code | VARCHAR(30) | UNIQUE, NOT NULL | `FREE` / `PRO` 등 |
| name | VARCHAR(100) | NOT NULL | |
| price | NUMERIC(12,2) | NOT NULL, default 0 | 월 요금 |
| project_limit | INT | NULL 허용 | 프로젝트 수 제한(NULL=무제한). 예: FREE=3 |
| features | JSONB | NOT NULL, default '{}' | 부가 기능 플래그 |
| is_active | BOOLEAN | NOT NULL, default true | |

### 3-11. subscription — 사용자 구독
계획 구독 / 업그레이드·다운그레이드 / 취소.
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | UUID | PK | |
| user_id | UUID | FK → app_user(id), NOT NULL | |
| plan_id | UUID | FK → plan(id), NOT NULL | 변경 시 이 값 갱신 |
| status | VARCHAR(20) | NOT NULL, default 'ACTIVE' | `ACTIVE` / `CANCELED` / `PAST_DUE` |
| started_at | TIMESTAMPTZ | NOT NULL, default now() | |
| current_period_end | TIMESTAMPTZ | NULL 허용 | |
| canceled_at | TIMESTAMPTZ | NULL 허용 | 취소 시각 |

인덱스: `(user_id)`

### 3-12. notification — 알림
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| id | UUID | PK | |
| user_id | UUID | FK → app_user(id), NOT NULL | 수신자 |
| project_id | UUID | FK → project(id) ON DELETE CASCADE, NULL 허용 | 프로젝트 알림이면 |
| type | VARCHAR(40) | NOT NULL | `COMMENT_ADDED` / `FEEDBACK_STATUS`(라운드 상태 변경) 등 |
| payload | JSONB | NOT NULL, default '{}' | 알림별 데이터 |
| is_read | BOOLEAN | NOT NULL, default false | |
| created_at | TIMESTAMPTZ | NOT NULL, default now() | |

인덱스: `(user_id, is_read)`

### 3-13. notification_setting — 알림 설정
사용자 1:1.
| 컬럼 | 타입 | 제약 | 설명 |
|---|---|---|---|
| user_id | UUID | PK, FK → app_user(id) | |
| email_enabled | BOOLEAN | NOT NULL, default true | |
| preferences | JSONB | NOT NULL, default '{}' | 타입별 on/off 확장 |

---

## 4. 구현 노트 (Spring / PostgreSQL)

- **UUID PK**: PostgreSQL 13+는 `gen_random_uuid()` 내장. 하위 버전이면 `CREATE EXTENSION IF NOT EXISTS pgcrypto;`
- **JSONB 매핑(JPA)**: Hibernate 6는 `@JdbcTypeCode(SqlTypes.JSON)` + `columnDefinition = "jsonb"`. 또는 Hypersistence Utils 의존성.
- **enum**: Java `enum` + `@Enumerated(EnumType.STRING)`, 컬럼은 VARCHAR + CHECK 제약으로 이중 방어.
- **updated_at**: JPA `@PreUpdate`로 갱신하거나 DB 트리거. 하나로 통일.
- **마이그레이션**: Flyway `V1__init.sql`에 위 DDL을 순서(부모→자식)대로. FK 순서 주의.
- **plan 시드**: `FREE`(project_limit=3, price=0) 기본 row를 `V2__seed_plan.sql`로 삽입.
- **share_token**: 링크 공유 활성화 시 발급, 비활성화 시 무효화(재발급) 정책 고려.

---

## 5. 검증 체크리스트

- [x] 로컬 PostgreSQL에 `V1` 마이그레이션 적용 성공 — Testcontainers(`postgres:16-alpine`)로 `MigrationTest`에서 검증
- [x] 모든 FK/UNIQUE/CHECK 제약 반영
- [x] JSONB 컬럼(canvas.document, plan.features, notification.payload, notification_setting.preferences) 매핑 확인 — `CanvasPersistenceTest`에서 중첩 구조 왕복 및 JSONB 연산자 조회 검증
- [x] enum 값과 CHECK 제약이 일치 — `FeedbackLogPersistenceTest`가 `FeedbackStatus.values()`를 전부 삽입해 확인
- [x] V3 데이터 이전 — `RoundStructureMigrationTest`가 V2 구조의 보드·캔버스·핀을 넣고 V3 적용 후 카드·라운드로 옮겨졌는지 확인
- [x] V4 핀 번호 — `PinNumberMigrationTest`(기존 핀 번호 채우기), `CommentPersistenceTest`(지운 번호 재사용 금지, 자동저장이 카운터를 되돌리지 않음, 제약, 읽음 저장·삭제 연쇄)
- [x] 엔티티 컴파일 및 애플리케이션 부팅 성공 — `spring.jpa.hibernate.ddl-auto=validate`로 스키마 불일치 시 부팅 실패

> 이후 스키마 변경은 **작성된 마이그레이션을 고치지 않고 새 버전(`V3__...`)을 추가**한다.