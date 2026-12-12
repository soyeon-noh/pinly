package com.kodeongee.pinly.domain.feedback.entity;

import com.kodeongee.pinly.domain.project.entity.Project;
import com.kodeongee.pinly.domain.user.entity.User;
import com.kodeongee.pinly.global.entity.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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
 * 로그 — 하나의 작업물 단위(예: "Scene 3 background"). 화면 왼쪽 패널의 카드다.
 *
 * <p>라운드({@link FeedbackLog})를 하나 이상 묶는다. 프로젝트를 만들면 로그가 하나 생기므로
 * 로그가 없는 프로젝트는 없다 (앱 규칙). 구조는 PRD A안: 프로젝트 → 로그 → 라운드 → 핀.
 */
@Entity
@Getter
@Table(name = "project_log")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ProjectLog extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @Column(nullable = false, length = 255)
    private String name;

    /**
     * 만든 사람. 이 사람과 프로젝트 마스터만 이름을 고치고 라운드를 더한다.
     * 탈퇴하면 {@code null}이 되고({@code ON DELETE SET NULL}) 그때는 마스터만 고친다.
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by")
    private User createdBy;

    @Builder
    private ProjectLog(Project project, String name, User createdBy) {
        this.project = project;
        this.name = name;
        this.createdBy = createdBy;
    }

    /** 로그 이름을 변경한다. */
    public void rename(String name) {
        this.name = name;
    }
}
