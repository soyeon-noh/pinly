# 핀(코멘트) — 백엔드 작업 인계

> 프론트는 목 저장소(`frontend/src/features/comment/api/mockCommentRepository.ts`)로 핀 기능을 먼저 만들었다.
> 이 문서는 백엔드가 같은 동작을 구현할 때 필요한 **스키마 변경 · API · 규칙**을 정리한다.
> 계약의 기준은 `CommentRepository` 인터페이스(`frontend/src/features/comment/api/commentRepository.ts`)다.

## 1. 지금 백엔드와 다른 점 요약

| 항목 | 현재 백엔드 (`db-schema.md` §3-7) | 프론트가 기대하는 것 |
|---|---|---|
| 핀 번호 | ✅ V4 `comment.number`, `canvas.last_pin_number` | 캔버스마다 1부터 매기는 **고정 번호**. 지운 번호는 다시 쓰지 않는다 |
| 읽음 | ✅ V4 `comment_read` (계산은 API 에서) | **사람마다** 읽음·안 읽음. 응답에 지금 사용자 기준 `unread` |
| 해결됨 | `comment.resolved` | 그대로. **팀 전체가 함께 보는 값** |
| 옮기기·삭제 권한 | 정해지지 않음 | 작성자와 프로젝트 마스터만 |
| 이전 라운드 | 구조는 V3 에 있음 (라운드 → 로그). 쓰기 막기는 API 에서 | 이전 라운드 캔버스의 핀은 읽기만 한다 |

## 2. 스키마 변경 — ✅ 반영됨 (`V4__pin_number_and_read.sql`)

아래 내용대로 V4 에 반영했다. 엔티티는 `Comment.number`, `Canvas.lastPinNumber`·`issuePinNumber()`, `CommentRead`.
남은 것은 §3 API 와 §4·§5 권한 확인(Service/Controller)이다.

### 2-1. 핀 번호

```sql
ALTER TABLE canvas  ADD COLUMN last_pin_number INTEGER NOT NULL DEFAULT 0;
ALTER TABLE comment ADD COLUMN number INTEGER;          -- 핀만. 답글은 NULL
CREATE UNIQUE INDEX uq_comment_canvas_number ON comment (canvas_id, number) WHERE number IS NOT NULL;
```

- 핀을 만들 때 `UPDATE canvas SET last_pin_number = last_pin_number + 1 WHERE id = ? RETURNING last_pin_number` 로 번호를 받는다. 행 잠금으로 동시 생성에도 번호가 겹치지 않는다.
- `MAX(number) + 1` 을 쓰지 않는다. 마지막 핀을 지우면 그 번호를 다시 쓰게 된다 (사용자 결정: 지운 번호는 재사용하지 않음).
- 기존 데이터가 있다면 마이그레이션에서 `created_at` 순으로 번호를 채우고 `last_pin_number` 를 맞춘다.

### 2-2. 읽음 표시

```sql
CREATE TABLE comment_read (
  user_id    UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  comment_id UUID NOT NULL REFERENCES comment(id)  ON DELETE CASCADE,  -- 핀(최상위 코멘트)만
  read_at    TIMESTAMPTZ,                                              -- NULL = 직접 안 읽음으로 표시함
  PRIMARY KEY (user_id, comment_id)
);
```

`unread` 계산 (목: `frontend/src/features/comment/model/unread.ts`, 테스트 `unread.test.ts`):

1. `read_at IS NULL` 인 행이 있으면 → **안 읽음** (사용자가 "안 읽음으로 표시"를 골랐다)
2. 아니면 그 핀에서 **다른 사람**이 한 마지막 활동 시각(핀 작성 · 답글 작성)을 구한다
   - 다른 사람의 활동이 없으면 → 읽음 (내가 만든 핀, 내 답글만 있는 핀)
   - 행이 없거나 `read_at < 마지막 활동` 이면 → 안 읽음
3. 본문 수정·해결·옮기기는 활동으로 치지 않는다 (시안 주석: 새 핀·새 답글이 왔을 때 안 읽음)

읽음이 되는 때:
- 사용자가 핀이나 패널 항목을 눌러 스레드를 열었을 때 → `POST …/read`
- 답글을 달았을 때 → 서버가 답글 작성자에게 `read_at = now()` 로 저장 (따로 부르지 않는다)
- 핀을 만들었을 때는 행이 없어도 2번 규칙으로 읽음이다

## 3. API

`docs/canvas-frontend-plan.md` §5 의 Phase 6 표에 아래를 더한다.

| 메서드 | 경로 | 요청 | 응답 | 비고 |
|---|---|---|---|---|
| GET | `/api/canvases/{canvasId}/comments` | | `Pin[]` | 답글 포함, 지금 사용자 기준 `unread` 포함 |
| POST | `/api/canvases/{canvasId}/comments` | `{ body, posX, posY }` | `Pin` | `number` 는 서버가 매긴다 |
| POST | `/api/comments/{commentId}/replies` | `{ body }` | `Reply` | 작성자의 읽음 갱신 |
| PATCH | `/api/comments/{commentId}` | `{ body }` | `Comment` | 본문 수정은 **작성자만** |
| PATCH | `/api/comments/{commentId}/position` | `{ posX, posY }` | `Comment` | 작성자·프로젝트 마스터만. 정수 좌표 |
| POST | `/api/comments/{commentId}/resolve` · `/reopen` | | `Comment` | 프로젝트 멤버 누구나 |
| POST | `/api/comments/{commentId}/read` | | 204 | `read_at = now()` (upsert) |
| POST | `/api/comments/{commentId}/unread` | | 204 | `read_at = NULL` (upsert) |
| DELETE | `/api/comments/{commentId}` | | 204 | 핀: 작성자·프로젝트 마스터만, 답글·읽음 행 함께 삭제 |

응답 모양 (`frontend/src/features/comment/model/types.ts`):

```ts
interface Pin {
  id: string; canvasId: string; number: number; authorId: string; body: string
  posX: number; posY: number; resolved: boolean; unread: boolean
  createdAt: string; updatedAt: string; replies: Reply[]   // 답글은 작성 순
}
interface Reply { id: string; parentId: string; authorId: string; body: string; createdAt: string; updatedAt: string }
```

- 목록 순서는 상관없다. 패널은 최신순, 캔버스는 번호 순으로 프론트가 정렬한다.
- 핀 좌표는 원고 픽셀 좌표이고 **아트보드 밖도 허용**한다 (원고 전체에 대한 이야기를 바깥에 남기는 경우. 사용자 결정).
- 답글 삭제 UI 는 아직 없다. 스레드 삭제(핀 삭제)만 있다.

## 4. 권한

| 동작 | 누가 |
|---|---|
| 핀 만들기 · 답글 · 해결/다시 열기 · 읽음/안 읽음 | 프로젝트 멤버 누구나 |
| 본문 수정 | 그 글의 작성자 |
| 핀 옮기기 · 스레드 삭제 | 핀 작성자, 프로젝트 마스터 (`project.owner_id`) |

프론트 판단 함수: `frontend/src/features/comment/model/permissions.ts`. 서버도 같은 규칙으로 403 을 돌려준다.
캔버스(이미지·선) 편집 권한(행을 만든 사람·마스터)과는 별개다. 남의 행 캔버스에도 핀은 남길 수 있다.

## 5. 이전 라운드는 읽기만

- 피드백 로그 카드(ProjectLog)의 **가장 최신 행(FeedbackLog)이 아닌 행**의 캔버스는 이전 라운드다.
- 이전 라운드에서는 핀 만들기·답글·수정·해결·옮기기·삭제를 하지 않는다. 열어 보기와 읽음 표시는 된다.
- 프론트는 지금 버튼을 숨기는 것으로만 막는다. 서버에서도 막으려면 쓰기 API 에서 "캔버스가 속한 행이 카드의 최신 행인가"를 확인해 409 를 돌려준다. 구조는 A안으로 확정돼 DB에 반영됐다(V3: `canvas.feedback_log_id` → `feedback_log.project_log_id`). "최신 행" = 같은 `project_log_id` 에서 `created_at` 이 가장 늦은 라운드.

## 6. 테스트로 확인할 것

- 번호: 1·2·3 을 만들고 3 을 지운 뒤 만들면 4. 두 요청을 동시에 보내도 번호가 겹치지 않는다
- 읽음: A 가 만든 핀은 B 에게 안 읽음, A 에게 읽음. B 가 열면 읽음. A 가 답글을 달면 B 에게 다시 안 읽음
- 안 읽음으로 표시한 핀은 새 활동이 없어도 안 읽음으로 남고, 다시 열면 읽음
- 다른 사람의 핀 옮기기·삭제는 403, 프로젝트 마스터는 성공
- 핀 삭제 시 답글과 `comment_read` 행이 함께 지워진다
