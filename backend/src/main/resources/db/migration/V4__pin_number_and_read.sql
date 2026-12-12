-- 핀 고정 번호와 사람마다의 읽음 표시를 더한다
-- 기준 문서: docs/pin-backend-handoff.md §2, docs/db-schema.md §3-5, §3-7, §3-7-1

-- ---------------------------------------------------------------- 핀 번호

-- 캔버스마다 마지막으로 매긴 핀 번호. 핀을 지워도 줄지 않아 지운 번호를 다시 쓰지 않는다
ALTER TABLE canvas
    ADD COLUMN last_pin_number INTEGER NOT NULL DEFAULT 0,
    ADD CONSTRAINT ck_canvas_last_pin_number CHECK (last_pin_number >= 0);

-- 핀은 캔버스 안에서 1부터 매긴 번호를 갖고, 답글은 갖지 않는다
ALTER TABLE comment ADD COLUMN number INTEGER;

-- 기존 핀은 캔버스마다 만든 순서대로 번호를 채운다
UPDATE comment c
SET number = numbered.n
FROM (SELECT id, row_number() OVER (PARTITION BY canvas_id ORDER BY created_at, id) AS n
      FROM comment
      WHERE parent_id IS NULL) numbered
WHERE c.id = numbered.id;

UPDATE canvas c
SET last_pin_number = COALESCE((SELECT max(number) FROM comment WHERE canvas_id = c.id), 0);

ALTER TABLE comment
    ADD CONSTRAINT ck_comment_number CHECK ((parent_id IS NULL) = (number IS NOT NULL));

CREATE UNIQUE INDEX uq_comment_canvas_number ON comment (canvas_id, number) WHERE number IS NOT NULL;

-- ---------------------------------------------------------------- 읽음

-- 사람마다 핀(최상위 코멘트)을 읽었는지. 해결됨(comment.resolved)은 팀 공유라 여기 두지 않는다
-- 안 읽음 계산: read_at 이 NULL 이면 안 읽음(직접 표시), 아니면 다른 사람의 마지막 핀·답글 작성 시각보다 이른지로 본다
CREATE TABLE comment_read
(
    user_id    UUID        NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    comment_id UUID        NOT NULL REFERENCES comment (id) ON DELETE CASCADE,
    read_at    TIMESTAMPTZ,                           -- NULL = "안 읽음으로 표시"를 골랐다
    PRIMARY KEY (user_id, comment_id)
);

-- 핀을 지울 때 CASCADE 와 핀별 집계용
CREATE INDEX idx_comment_read_comment ON comment_read (comment_id);
