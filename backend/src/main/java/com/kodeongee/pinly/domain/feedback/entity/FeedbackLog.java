package com.kodeongee.pinly.domain.feedback.entity;

import com.kodeongee.pinly.domain.user.entity.User;
import com.kodeongee.pinly.global.entity.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 피드백 — 로그 안의 라운드 하나(예: "260722 라운드 2"). 화면 왼쪽 패널의 행이다.
 *
 * <p>이미지 1장이 놓인 캔버스 하나와 그 위의 핀들을 갖는다 (캔버스가 {@code feedback_log_id}로 이 라운드를 가리킨다).
 * 상태는 사람이 직접 바꾸고, 핀을 모두 해결해도 자동으로 바뀌지 않는다 (PRD 5.2).
 * 카드의 최신 라운드가 아니면 캔버스와 핀은 보기만 한다.
 */
@Entity
@Getter
@Table(name = "feedback_log")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class FeedbackLog extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_log_id", nullable = false)
    private ProjectLog projectLog;

    @Column(nullable = false, length = 255)
    private String name;

    /** {@code null}이면 상태 없음 (화면의 "상태 추가"). */
    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private FeedbackStatus status;

    /**
     * 만든 사람. 이 사람과 프로젝트 마스터만 이름과 캔버스를 고친다.
     * 탈퇴하면 {@code null}이 되고({@code ON DELETE SET NULL}) 그때는 마스터만 고친다.
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by")
    private User createdBy;

    @Builder
    private FeedbackLog(ProjectLog projectLog, String name, User createdBy) {
        this.projectLog = projectLog;
        this.name = name;
        this.createdBy = createdBy;
    }

    /** 라운드 이름을 변경한다. */
    public void rename(String name) {
        this.name = name;
    }

    /** 상태를 바꾼다. */
    public void changeStatus(FeedbackStatus status) {
        this.status = status;
    }

    /** 상태를 지운다 (화면의 "상태 지우기"). */
    public void clearStatus() {
        this.status = null;
    }
}
