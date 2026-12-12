package com.kodeongee.pinly.domain.comment.entity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kodeongee.pinly.domain.canvas.entity.Canvas;
import com.kodeongee.pinly.domain.project.entity.Project;
import com.kodeongee.pinly.domain.user.entity.User;
import com.kodeongee.pinly.support.PostgresJpaTest;
import com.kodeongee.pinly.support.TestFixtures;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

@PostgresJpaTest
@DisplayName("핀 번호와 읽음 저장")
class CommentPersistenceTest {

    @Autowired
    private TestEntityManager entityManager;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private User author;
    private Canvas canvas;

    @BeforeEach
    void setUp() {
        this.author = entityManager.persist(TestFixtures.user());
        Project project = entityManager.persist(TestFixtures.project(author));
        var projectLog = entityManager.persist(TestFixtures.projectLog(project));
        var round = entityManager.persist(TestFixtures.feedbackLog(projectLog));
        this.canvas = entityManager.persist(TestFixtures.canvas(round));
    }

    @Test
    @DisplayName("마지막 핀을 지워도 그 번호를 다시 쓰지 않는다")
    void neverReusesDeletedNumber() {
        // given
        entityManager.persist(Comment.pin(canvas, author, "1컷", 10, 20));
        Comment second = entityManager.persist(Comment.pin(canvas, author, "2컷", 30, 40));
        entityManager.flush();

        // when
        entityManager.remove(second);
        Comment third = entityManager.persist(Comment.pin(canvas, author, "3컷", 50, 60));
        entityManager.flush();

        // then
        assertThat(third.getNumber()).isEqualTo(3);
        assertThat(numbers()).containsExactly(1, 3);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT last_pin_number FROM canvas WHERE id = ?", Integer.class, canvas.getId())).isEqualTo(3);
    }

    @Test
    @DisplayName("오래된 캔버스로 문서를 저장해도 핀 번호 카운터를 되돌리지 않는다")
    void documentSaveKeepsPinCounter() {
        // given — 다른 요청이 그사이 핀을 다섯 개 만들었다
        entityManager.flush();
        jdbcTemplate.update("UPDATE canvas SET last_pin_number = 5 WHERE id = ?", canvas.getId());

        // when — 이 요청은 카운터가 0일 때 읽은 캔버스로 자동저장한다
        var document = Canvas.emptyDocument();
        document.put("elements", List.of(java.util.Map.of("id", "el_draw_1", "type", "drawing", "points", List.of(0, 0, 10, 10))));
        canvas.replaceDocument(document);
        entityManager.flush();

        // then — 문서는 저장되고 카운터는 그대로다
        assertThat(jdbcTemplate.queryForObject(
                "SELECT jsonb_array_length(document -> 'elements') FROM canvas WHERE id = ?",
                Integer.class, canvas.getId())).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT last_pin_number FROM canvas WHERE id = ?", Integer.class, canvas.getId())).isEqualTo(5);
    }

    @Test
    @DisplayName("한 캔버스에서 같은 핀 번호는 두 번 쓸 수 없다")
    void rejectsDuplicateNumber() {
        // given
        entityManager.persist(Comment.pin(canvas, author, "1컷", 10, 20));
        entityManager.flush();

        // when & then
        assertThatThrownBy(() -> jdbcTemplate.update(
                "INSERT INTO comment (canvas_id, author_id, body, pos_x, pos_y, number) VALUES (?, ?, '겹침', 0, 0, 1)",
                canvas.getId(), author.getId()))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uq_comment_canvas_number");
    }

    @Test
    @DisplayName("번호 없는 핀은 저장할 수 없다")
    void rejectsPinWithoutNumber() {
        // given
        entityManager.flush();

        // when & then
        assertThatThrownBy(() -> jdbcTemplate.update(
                "INSERT INTO comment (canvas_id, author_id, body) VALUES (?, ?, '번호 없는 핀')",
                canvas.getId(), author.getId()))
                .hasMessageContaining("ck_comment_number");
    }

    @Test
    @DisplayName("번호 있는 답글은 저장할 수 없다")
    void rejectsReplyWithNumber() {
        // given
        Comment pin = entityManager.persist(Comment.pin(canvas, author, "1컷", 10, 20));
        entityManager.flush();

        // when & then
        assertThatThrownBy(() -> jdbcTemplate.update(
                "INSERT INTO comment (canvas_id, parent_id, author_id, body, number) VALUES (?, ?, ?, '번호 있는 답글', 9)",
                canvas.getId(), pin.getId(), author.getId()))
                .hasMessageContaining("ck_comment_number");
    }

    @Test
    @DisplayName("읽음은 사람마다 저장되고, 안 읽음으로 표시하면 읽은 시각이 비워진다")
    void storesReadPerUser() {
        // given
        User other = entityManager.persist(TestFixtures.user());
        Comment pin = entityManager.persist(Comment.pin(canvas, author, "1컷", 10, 20));
        Instant openedAt = Instant.parse("2026-12-12T09:00:00Z");
        CommentRead mine = entityManager.persist(CommentRead.readAt(author, pin, openedAt));
        entityManager.persist(CommentRead.markedUnread(other, pin));
        entityManager.flush();

        // when
        mine.markUnread();
        entityManager.flush();
        entityManager.clear();

        // then
        CommentRead found = entityManager.find(CommentRead.class, new CommentReadId(author.getId(), pin.getId()));
        CommentRead othersRow = entityManager.find(CommentRead.class, new CommentReadId(other.getId(), pin.getId()));
        assertThat(found.isMarkedUnread()).isTrue();
        assertThat(othersRow.isMarkedUnread()).isTrue();

        // when
        found.markRead(openedAt);
        entityManager.flush();

        // then
        assertThat(jdbcTemplate.queryForObject(
                "SELECT read_at FROM comment_read WHERE user_id = ? AND comment_id = ?",
                java.sql.Timestamp.class, author.getId(), pin.getId()).toInstant()).isEqualTo(openedAt);
    }

    @Test
    @DisplayName("핀을 지우면 그 핀의 답글과 읽음 기록도 지워진다")
    void cascadesRepliesAndReads() {
        // given
        Comment pin = entityManager.persist(Comment.pin(canvas, author, "1컷", 10, 20));
        entityManager.persist(Comment.reply(pin, author, "확인했어요"));
        entityManager.persist(CommentRead.readAt(author, pin, Instant.now()));
        entityManager.flush();

        // when
        jdbcTemplate.update("DELETE FROM comment WHERE id = ?", pin.getId());

        // then
        assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM comment", Integer.class)).isZero();
        assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM comment_read", Integer.class)).isZero();
    }

    private List<Integer> numbers() {
        return jdbcTemplate.queryForList(
                "SELECT number FROM comment WHERE canvas_id = ? AND number IS NOT NULL ORDER BY number",
                Integer.class, canvas.getId());
    }
}
