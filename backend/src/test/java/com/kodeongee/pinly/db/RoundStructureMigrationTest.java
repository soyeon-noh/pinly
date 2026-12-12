package com.kodeongee.pinly.db;

import static org.assertj.core.api.Assertions.assertThat;

import com.kodeongee.pinly.support.PostgresJpaTest;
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
 * V3(A안 로그·라운드 구조)가 기존 데이터를 옮기는지 본다.
 *
 * <p>공유 스키마를 건드리지 않도록 별도 스키마에 V2까지만 적용하고, 옛 구조로 데이터를 넣은 뒤
 * V3를 적용한다. Flyway는 자기 연결을 쓰므로 넣은 데이터가 보이도록 테스트 트랜잭션을 끈다.
 */
@PostgresJpaTest
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@DisplayName("V3 로그·라운드 구조 데이터 이전")
class RoundStructureMigrationTest {

    private static final String SCHEMA = "v3_round_structure";

    @Autowired
    private DataSource dataSource;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    void migrateToV2() {
        flyway("2").migrate();
    }

    @AfterEach
    void dropSchema() {
        jdbcTemplate.execute("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
    }

    @Test
    @DisplayName("기존 로그는 카드가 되고, 캔버스마다 라운드가 생겨 핀까지 그대로 남는다")
    void movesBoardsAndCanvasesIntoRounds() {
        // given — 옛 구조: 캔버스는 프로젝트에 붙고, 로그(보드)에는 할 일 항목이 있다
        String owner = insert("INSERT INTO %s.app_user (email, name) VALUES ('owner@pinly.test', '호떡')");
        String withBoard = insert("INSERT INTO %s.project (owner_id, name) VALUES ('" + owner + "', '보드 있음')");
        String withoutBoard = insert("INSERT INTO %s.project (owner_id, name) VALUES ('" + owner + "', '보드 없음')");
        String board = insert("INSERT INTO %s.feedback_log (project_id, name) VALUES ('" + withBoard + "', '1화 피드백')");
        String namedCanvas = insert("INSERT INTO %s.canvas (project_id, name) VALUES ('" + withBoard + "', '1page')");
        String unnamedCanvas = insert("INSERT INTO %s.canvas (project_id) VALUES ('" + withBoard + "')");
        String lonelyCanvas = insert("INSERT INTO %s.canvas (project_id, name) VALUES ('" + withoutBoard + "', '표지')");
        String pin = insert("INSERT INTO %s.comment (canvas_id, author_id, body, pos_x, pos_y) VALUES ('"
                + namedCanvas + "', '" + owner + "', '3컷 명암', 120, 340)");
        insert("INSERT INTO %s.feedback (log_id, comment_id, content) VALUES ('" + board + "', '" + pin + "', '할 일')");

        // when
        flyway(null).migrate();

        // then — 기존 보드는 카드가 되고 주인이 만든 사람이 된다
        Map<String, Object> card = jdbcTemplate.queryForMap(
                "SELECT name, created_by::text AS created_by FROM " + SCHEMA + ".project_log WHERE id = ?::uuid", board);
        assertThat(card).containsEntry("name", "1화 피드백").containsEntry("created_by", owner);

        // 캔버스마다 라운드가 생겨 그 프로젝트의 카드에 들어가고, 이름은 캔버스 이름(없으면 "라운드 1")
        List<Map<String, Object>> rounds = jdbcTemplate.queryForList(
                """
                SELECT c.id::text AS canvas, r.name, l.project_id::text AS project, l.name AS card
                FROM %1$s.canvas c
                JOIN %1$s.feedback_log r ON r.id = c.feedback_log_id
                JOIN %1$s.project_log l ON l.id = r.project_log_id
                ORDER BY r.name
                """.formatted(SCHEMA));
        assertThat(rounds).containsExactlyInAnyOrder(
                Map.of("canvas", namedCanvas, "name", "1page", "project", withBoard, "card", "1화 피드백"),
                Map.of("canvas", unnamedCanvas, "name", "라운드 1", "project", withBoard, "card", "1화 피드백"),
                Map.of("canvas", lonelyCanvas, "name", "표지", "project", withoutBoard, "card", "피드백 로그 1"));

        // 핀은 캔버스에 그대로 붙어 있고, 할 일 테이블은 없다
        assertThat(jdbcTemplate.queryForObject(
                "SELECT canvas_id::text FROM " + SCHEMA + ".comment WHERE id = ?::uuid", String.class, pin))
                .isEqualTo(namedCanvas);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT to_regclass('" + SCHEMA + ".feedback') IS NULL", Boolean.class)).isTrue();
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
