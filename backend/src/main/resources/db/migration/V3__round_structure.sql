-- 피드백 로그를 A안 3 depth 구조로 바꾼다: 프로젝트 → 로그(project_log, 패널의 카드) → 라운드(feedback_log, 패널의 행)
-- 기준 문서: docs/db-schema.md §3-5, §3-8, §3-9 / PRD 5장
--
--   * 상태와 캔버스는 라운드(feedback_log)가 갖는다. 캔버스는 라운드에 1:1 로 붙는다
--   * 핀을 할 일로 여는 기능은 MVP 제외라 할 일 테이블(feedback)을 지운다
--   * 기존 데이터는 옮긴다: 기존 feedback_log(보드) → project_log, 캔버스마다 라운드 하나

-- ---------------------------------------------------------------- 할 일 제거

-- 핀에 연결되던 할 일 항목. 남은 행은 버린다 (MVP 범위 밖, PRD 3장)
DROP TABLE feedback;

-- ---------------------------------------------------------------- 로그 (카드)

ALTER TABLE feedback_log RENAME TO project_log;
ALTER TABLE project_log RENAME CONSTRAINT feedback_log_pkey TO project_log_pkey;
ALTER TABLE project_log RENAME CONSTRAINT feedback_log_project_id_fkey TO project_log_project_id_fkey;
ALTER INDEX idx_feedback_log_project RENAME TO idx_project_log_project;

-- 만든 사람과 프로젝트 마스터만 이름을 고치고 라운드를 더한다.
-- 탈퇴해도 팀의 기록은 남겨야 하므로 CASCADE 가 아니라 SET NULL (그때는 마스터만 고친다)
ALTER TABLE project_log
    ADD COLUMN created_by UUID REFERENCES app_user (id) ON DELETE SET NULL;

UPDATE project_log l
SET created_by = p.owner_id
FROM project p
WHERE p.id = l.project_id;

-- ---------------------------------------------------------------- 라운드 (행)

CREATE TABLE feedback_log
(
    id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    project_log_id UUID         NOT NULL REFERENCES project_log (id) ON DELETE CASCADE,
    name           VARCHAR(255) NOT NULL,             -- 기본값은 앱이 정한다: "260722 라운드 2"
    -- NULL = 상태 없음(상태 추가). 사람이 직접 바꾸고, 핀을 모두 해결해도 바뀌지 않는다 (PRD 5.2)
    -- PENDING_REVIEW 검토 대기 / PENDING_REVISION 수정 대기 / APPROVED 컨펌 완료 (PRD 5.2 의 영문 라벨)
    status         VARCHAR(20),
    -- project_log.created_by 와 같은 이유로 SET NULL
    created_by     UUID         REFERENCES app_user (id) ON DELETE SET NULL,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT ck_feedback_log_status CHECK (status IN ('PENDING_REVIEW', 'PENDING_REVISION', 'APPROVED'))
);

CREATE INDEX idx_feedback_log_project_log ON feedback_log (project_log_id);

-- ---------------------------------------------------------------- 캔버스를 라운드에 붙인다

-- 캔버스가 있는데 로그가 없는 프로젝트에는 로그를 하나 만든다 (프론트의 첫 로그 기본 이름과 같다)
INSERT INTO project_log (project_id, name, created_by)
SELECT p.id, '피드백 로그 1', p.owner_id
FROM project p
WHERE EXISTS (SELECT 1 FROM canvas c WHERE c.project_id = p.id)
  AND NOT EXISTS (SELECT 1 FROM project_log l WHERE l.project_id = p.id);

-- 캔버스마다 라운드를 하나 만들어 프로젝트의 첫 로그에 넣는다.
-- 라운드 id 를 캔버스 id 와 같게 만들어 아래에서 바로 잇는다
INSERT INTO feedback_log (id, project_log_id, name, created_by, created_at, updated_at)
SELECT c.id,
       (SELECT l.id FROM project_log l WHERE l.project_id = c.project_id ORDER BY l.created_at, l.id LIMIT 1),
       COALESCE(NULLIF(c.name, ''), '라운드 1'),
       p.owner_id,
       c.created_at,
       c.updated_at
FROM canvas c
JOIN project p ON p.id = c.project_id;

ALTER TABLE canvas ADD COLUMN feedback_log_id UUID;
UPDATE canvas SET feedback_log_id = id;

ALTER TABLE canvas
    ALTER COLUMN feedback_log_id SET NOT NULL,
    ADD CONSTRAINT uq_canvas_feedback_log UNIQUE (feedback_log_id),
    ADD CONSTRAINT canvas_feedback_log_id_fkey
        FOREIGN KEY (feedback_log_id) REFERENCES feedback_log (id) ON DELETE CASCADE;

-- 프로젝트는 라운드 → 로그를 거쳐 찾고, 이름은 라운드 이름을 쓴다
DROP INDEX idx_canvas_project;
ALTER TABLE canvas
    DROP COLUMN project_id,
    DROP COLUMN name;
