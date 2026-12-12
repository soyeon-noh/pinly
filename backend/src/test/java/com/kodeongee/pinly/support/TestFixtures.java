package com.kodeongee.pinly.support;

import com.kodeongee.pinly.domain.canvas.entity.Canvas;
import com.kodeongee.pinly.domain.feedback.entity.FeedbackLog;
import com.kodeongee.pinly.domain.feedback.entity.ProjectLog;
import com.kodeongee.pinly.domain.project.entity.Project;
import com.kodeongee.pinly.domain.user.entity.User;
import java.util.concurrent.atomic.AtomicLong;

/** 테스트에서 반복되는 최소 엔티티를 만드는 헬퍼. 검증 대상이 아닌 값은 기본값으로 채운다. */
public final class TestFixtures {

    private static final AtomicLong SEQUENCE = new AtomicLong();

    private TestFixtures() {
    }

    /** 이메일이 매번 다른 사용자. UNIQUE 제약을 피하려고 시퀀스를 붙인다. */
    public static User user() {
        long seq = SEQUENCE.incrementAndGet();
        return User.builder()
                .email("user%d@pinly.test".formatted(seq))
                .name("작가%d".formatted(seq))
                .build();
    }

    public static Project project(User owner) {
        return Project.builder()
                .owner(owner)
                .name("1화 콘티")
                .build();
    }

    /** 로그(카드). 만든 사람은 프로젝트 주인 */
    public static ProjectLog projectLog(Project project) {
        return ProjectLog.builder()
                .project(project)
                .name("피드백 로그 1")
                .createdBy(project.getOwner())
                .build();
    }

    /** 라운드(행). 상태 없음으로 시작한다 */
    public static FeedbackLog feedbackLog(ProjectLog projectLog) {
        return FeedbackLog.builder()
                .projectLog(projectLog)
                .name("260722 라운드 1")
                .createdBy(projectLog.getCreatedBy())
                .build();
    }

    public static Canvas canvas(FeedbackLog feedbackLog) {
        return Canvas.builder()
                .feedbackLog(feedbackLog)
                .build();
    }
}
