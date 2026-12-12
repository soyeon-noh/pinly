package com.kodeongee.pinly.domain.feedback.entity;

/**
 * 라운드({@link FeedbackLog})의 진행 상태 (PRD 5.2). 상태가 없으면 {@code null}이다.
 *
 * <p>사람이 드롭다운으로 직접 바꾼다. 메뉴 순서는 검토 대기 → 수정 대기 → 컨펌 완료.
 * DB의 {@code ck_feedback_log_status} CHECK 제약과 값이 일치해야 한다.
 */
public enum FeedbackStatus {

    /** 검토 대기 (Pending review) — 업로드됐고 리더가 아직 보지 않음. */
    PENDING_REVIEW,

    /** 수정 대기 (Pending revision) — 피드백이 남아 있고 수정이 필요함. */
    PENDING_REVISION,

    /** 컨펌 완료 (Approved) — 리더가 승인함. */
    APPROVED
}
