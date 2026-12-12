package com.kodeongee.pinly.db;

import static org.assertj.core.api.Assertions.assertThat;

import com.kodeongee.pinly.support.PostgresJpaTest;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * V4(핀 번호·읽음)가 기존 핀에 번호를 채우는지 본다.
 *
 * <p>{@link RoundStructureMigrationTest}와 같은 방식: 별도 스키마에 V3까지만 적용하고 데이터를 넣은 뒤 V4를 적용한다.
 */
@PostgresJpaTest
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@DisplayName("V4 핀 번호 채우기")
class PinNumberMigrationTest {

    private static final String SCHEMA = "v4_pin_number";

    @Autowired
    private DataSource dataSource;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    void migrateToV3() {
        flyway("3").migrate();
    }

    @AfterEach
    void dropSchema() {
        jdbcTemplate.execute("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
    }

    @Test
    @DisplayName("기존 핀은 캔버스마다 만든 순서대로 1부터 번호를 받고, 답글은 번호가 없다")
    void numbersExistingPinsInCreationOrder() {
        // given — 캔버스 두 개에 핀이 섞여 있다. 두 번째 캔버스는 핀이 없다
        String owner = insert("INSERT INTO %s.app_user (email, name) VALUES ('owner@pinly.test', '호떡')");
        String project = insert("INSERT INTO %s.project (owner_id, name) VALUES ('" + owner + "', '프로젝트')");
        String log = insert("INSERT INTO %s.project_log (project_id, name) VALUES ('" + project + "', '로그')");
        String round = insert("INSERT INTO %s.feedback_log (project_log_id, name) VALUES ('" + log + "', '라운드 1')");
        String emptyRound = insert("INSERT INTO %s.feedback_log (project_log_id, name) VALUES ('" + log + "', '라운드 2')");
        String canvas = insert("INSERT INTO %s.canvas (feedback_log_id) VALUES ('" + round + "')");
        String emptyCanvas = insert("INSERT INTO %s.canvas (feedback_log_id) VALUES ('" + emptyRound + "')");
        String later = pin(canvas, owner, "나중 핀", "2026-12-02");
        String earlier = pin(canvas, owner, "먼저 핀", "2026-12-01");
        String reply = insert("INSERT INTO %s.comment (canvas_id, parent_id, author_id, body) VALUES ('"
                + canvas + "', '" + earlier + "', '" + owner + "', '답글')");

        // when
        flyway(null).migrate();

        // then
        List<Map<String, Object>> numbers = jdbcTemplate.queryForList(
                "SELECT id::text AS id, number FROM " + SCHEMA + ".comment ORDER BY created_at");
        assertThat(numbers).containsExactlyInAnyOrder(
                Map.of("id", earlier, "number", 1),
                Map.of("id", later, "number", 2),
                replyRow(reply));
        assertThat(lastPinNumber(canvas)).isEqualTo(2);
        assertThat(lastPinNumber(emptyCanvas)).isZero();
    }

    private String pin(String canvas, String author, String body, String day) {
        return insert("INSERT INTO %s.comment (canvas_id, author_id, body, pos_x, pos_y, created_at) VALUES ('"
                + canvas + "', '" + author + "', '" + body + "', 0, 0, '" + day + "T00:00:00Z')");
    }

    /** {@code Map.of}는 null 값을 받지 않아 번호 없는 답글 행은 따로 만든다. */
    private static Map<String, Object> replyRow(String id) {
        var map = new HashMap<String, Object>();
        map.put("id", id);
        map.put("number", null);
        return map;
    }

    private Integer lastPinNumber(String canvas) {
        return jdbcTemplate.queryForObject(
                "SELECT last_pin_number FROM " + SCHEMA + ".canvas WHERE id = ?::uuid", Integer.class, canvas);
    }

    private Flyway flyway(String target) {
        var configuration = Flyway.configure()
                .dataSource(dataSource)
                .schemas(SCHEMA)
                .locations("classpath:db/migration");
        if (target != null) {
            configuration.target(target);
        }
        return configuration.load();
    }

    /** {@code %s} 자리에 테스트 스키마를 넣어 실행하고 새 행의 id를 돌려준다. */
    private String insert(String sql) {
        return jdbcTemplate.queryForObject(sql.formatted(SCHEMA) + " RETURNING id::text", String.class);
    }
}
