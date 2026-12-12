package com.kodeongee.pinly.domain.comment.entity;

import com.kodeongee.pinly.domain.user.entity.User;
import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MapsId;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 한 사람이 핀 하나를 읽었는지. 읽음은 사람마다 다르고, 해결됨({@link Comment#isResolved()})은 팀 공유다.
 *
 * <p>안 읽음 계산 (프론트 목 {@code features/comment/model/unread.ts}와 같다):
 * <ol>
 *   <li>{@code readAt}이 {@code null}이면 안 읽음 — 사용자가 "안 읽음으로 표시"를 골랐다</li>
 *   <li>아니면 그 핀에서 다른 사람이 한 마지막 활동(핀·답글 작성) 시각과 비교한다.
 *       다른 사람 활동이 없으면 읽음, 행이 없거나 {@code readAt}이 더 이르면 안 읽음</li>
 * </ol>
 * 본문 수정·해결·옮기기는 활동으로 치지 않는다. 핀(최상위 코멘트)에만 만든다.
 */
@Entity
@Getter
@Table(name = "comment_read")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class CommentRead {

    @EmbeddedId
    private CommentReadId id;

    @MapsId("userId")
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id")
    private User user;

    @MapsId("commentId")
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "comment_id")
    private Comment comment;

    /** 마지막으로 읽은 시각. {@code null}이면 직접 안 읽음으로 표시했다. */
    @Column(name = "read_at")
    private Instant readAt;

    private CommentRead(User user, Comment comment, Instant readAt) {
        this.id = new CommentReadId(user.getId(), comment.getId());
        this.user = user;
        this.comment = comment;
        this.readAt = readAt;
    }

    /** 핀을 열었거나 답글을 달아 지금 읽었다. */
    public static CommentRead readAt(User user, Comment comment, Instant at) {
        return new CommentRead(user, comment, at);
    }

    /** 다시 열 때까지 안 읽음으로 둔다 (⋯ 메뉴의 "안 읽음으로 표시"). */
    public static CommentRead markedUnread(User user, Comment comment) {
        return new CommentRead(user, comment, null);
    }

    /** 다시 읽었다. */
    public void markRead(Instant at) {
        this.readAt = at;
    }

    /** 안 읽음으로 표시한다. */
    public void markUnread() {
        this.readAt = null;
    }

    /** 직접 안 읽음으로 표시한 상태인가. */
    public boolean isMarkedUnread() {
        return this.readAt == null;
    }
}
