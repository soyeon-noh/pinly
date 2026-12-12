package com.kodeongee.pinly.domain.feedback.entity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kodeongee.pinly.domain.canvas.entity.Canvas;
import com.kodeongee.pinly.domain.comment.entity.Comment;
import com.kodeongee.pinly.domain.project.entity.Project;
import com.kodeongee.pinly.domain.user.entity.User;
import com.kodeongee.pinly.support.PostgresJpaTest;
import com.kodeongee.pinly.support.TestFixtures;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

@PostgresJpaTest
@DisplayName("로그·라운드 구조 (A안)")
class FeedbackLogPersistenceTest {

    @Autowired
    private TestEntityManager entityManager;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private User owner;
    private ProjectLog projectLog;

    @BeforeEach
    void setUp() {
        this.owner = entityManager.persist(TestFixtures.user());
        Project project = entityManager.persist(TestFixtures.project(owner));
        this.projectLog = entityManager.persist(TestFixtures.projectLog(project));
    }

    @Test
    @DisplayName("새 라운드는 상태 없음으로 시작하고, 상태를 바꿨다가 지울 수 있다")
    void startsWithoutStatus() {
        // given
        FeedbackLog round = entityManager.persist(TestFixtures.feedbackLog(projectLog));
        entityManager.flush();
        entityManager.clear();
        FeedbackLog found = entityManager.find(FeedbackLog.class, round.getId());

        // when
        found.changeStatus(FeedbackStatus.PENDING_REVISION);
        entityManager.flush();
        String changed = statusOf(round);
        found.clearStatus();
        entityManager.flush();
        String cleared = statusOf(round);

        // then
        assertThat(found.getCreatedBy().getId()).isEqualTo(owner.getId());
        assertThat(changed).isEqualTo("PENDING_REVISION");
        assertThat(cleared).isNull();
    }

    @Test
    @DisplayName("FeedbackStatus의 모든 값이 CHECK 제약을 통과한다")
    void everyStatusSatisfiesCheckConstraint() {
        // when — enum에 값이 추가되면 CHECK 제약도 따라와야 하므로 values()를 그대로 돈다
        Arrays.stream(FeedbackStatus.values()).forEach(status -> {
            FeedbackLog round = TestFixtures.feedbackLog(projectLog);
            round.changeStatus(status);
            entityManager.persist(round);
        });
        entityManager.flush();

        // then
        List<String> saved = jdbcTemplate.queryForList(
                "SELECT status FROM feedback_log WHERE project_log_id = ?", String.class, projectLog.getId());
        assertThat(saved).containsExactlyInAnyOrder(
                Arrays.stream(FeedbackStatus.values()).map(Enum::name).toArray(String[]::new));
    }

    @Test
    @DisplayName("라운드 하나에 캔버스는 하나만 붙는다")
    void allowsOneCanvasPerRound() {
        // given
        FeedbackLog round = entityManager.persist(TestFixtures.feedbackLog(projectLog));
        entityManager.persist(TestFixtures.canvas(round));
        entityManager.flush();

        // when & then
        assertThatThrownBy(() -> jdbcTemplate.update(
                "INSERT INTO canvas (feedback_log_id) VALUES (?)", round.getId()))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uq_canvas_feedback_log");
    }

    @Test
    @DisplayName("로그를 지우면 라운드·캔버스·핀이 함께 지워진다")
    void cascadesFromProjectLogToPins() {
        // given
        FeedbackLog round = entityManager.persist(TestFixtures.feedbackLog(projectLog));
        Canvas canvas = entityManager.persist(TestFixtures.canvas(round));
        entityManager.persist(Comment.pin(canvas, owner, "3컷 명암", 120, 340));
        entityManager.flush();

        // when
        jdbcTemplate.update("DELETE FROM project_log WHERE id = ?", projectLog.getId());

        // then
        assertThat(count("feedback_log")).isZero();
        assertThat(count("canvas")).isZero();
        assertThat(count("comment")).isZero();
    }

    @Test
    @DisplayName("만든 사람이 탈퇴해도 라운드는 남고 만든 사람만 비워진다")
    void keepsRoundWhenCreatorLeaves() {
        // given — 다른 팀원이 프로젝트 주인의 로그에 라운드를 더한다
        User member = entityManager.persist(TestFixtures.user());
        FeedbackLog round = entityManager.persist(
                FeedbackLog.builder().projectLog(projectLog).name("260723 라운드 2").createdBy(member).build());
        entityManager.flush();

        // when
        jdbcTemplate.update("DELETE FROM app_user WHERE id = ?", member.getId());

        // then
        UUID createdBy = jdbcTemplate.queryForObject(
                "SELECT created_by FROM feedback_log WHERE id = ?", UUID.class, round.getId());
        assertThat(createdBy).isNull();
        assertThat(count("feedback_log")).isEqualTo(1);
    }

    private String statusOf(FeedbackLog round) {
        return jdbcTemplate.queryForObject("SELECT status FROM feedback_log WHERE id = ?", String.class, round.getId());
    }

    private int count(String table) {
        return jdbcTemplate.queryForObject("SELECT count(*) FROM " + table, Integer.class);
    }
}
