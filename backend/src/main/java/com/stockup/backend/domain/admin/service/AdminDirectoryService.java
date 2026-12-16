package com.stockup.backend.domain.admin.service;

import com.stockup.backend.domain.admin.exception.UserNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminDirectoryService {
    private static final String USER_COLUMNS = """
            SELECT u.id, u.email, u.first_name, u.last_name, u.phone, u.account_status, u.created_at,
                   m.id AS merchant_id, m.bharosa_score, s.name AS shop_name,
                   (SELECT string_agg(ur.role, ',' ORDER BY ur.role) FROM user_roles ur WHERE ur.user_id = u.id) AS roles
            """;
    private static final String USER_JOINS = """
            FROM users u
            LEFT JOIN merchants m ON m.user_id = u.id
            LEFT JOIN stores s ON s.merchant_id = m.id
            WHERE u.account_status <> 'DEACTIVATED'
            """;
    private static final String SEARCH = """
            AND (:search = '' OR strpos(lower(concat_ws(' ', u.email, u.first_name, u.last_name, s.name)),
                                        lower(:search)) > 0)
            """;

    private final JdbcClient jdbc;

    public record UserRow(UUID id, String email, String firstName, String lastName, String phone,
                          String status, Instant joinedAt, UUID merchantId, Integer bharosaScore,
                          String shopName, List<String> roles) {}
    public record Count(String label, long total) {}
    public record DailyActivity(LocalDate date, long requests, long reservations) {}
    public record ScoreAdjustment(Instant changedAt, int previousScore, int newScore, String reason) {}
    public record UserDetail(UserRow user, List<Count> outcomes, List<DailyActivity> activity,
                             List<ScoreAdjustment> scoreAdjustments) {}
    public record FeedEvent(UUID id, UUID reservationId, Instant occurredAt, String eventType,
                            String status, String storeName, String customerEmail) {}

    public Page<UserRow> users(String search, Pageable pageable) {
        var rows = jdbc.sql(USER_COLUMNS + USER_JOINS + SEARCH + " ORDER BY u.created_at DESC, u.id LIMIT :limit OFFSET :offset")
                .params(Map.of("search", search.strip(), "limit", pageable.getPageSize(), "offset", pageable.getOffset()))
                .query(AdminDirectoryService::mapUser).list();
        long total = jdbc.sql("SELECT count(*) " + USER_JOINS + SEARCH)
                .param("search", search.strip()).query(Long.class).single();
        return new PageImpl<>(rows, pageable, total);
    }

    public UserDetail user(UUID id) {
        UserRow user = jdbc.sql(USER_COLUMNS + USER_JOINS + " AND u.id = :id")
                .param("id", id).query(AdminDirectoryService::mapUser).optional()
                .orElseThrow(() -> new UserNotFoundException("User not found."));
        boolean merchant = user.roles().contains("MERCHANT");
        UUID ownerId = id;
        String reservationOwner = merchant ? "merchant_id = (SELECT id FROM merchants WHERE user_id = :id)" : "customer_id = :id";
        String activitySource = merchant
                ? "SELECT occurred_at AS activity_at FROM reservation_events WHERE merchant_id = (SELECT id FROM merchants WHERE user_id = :id) AND event_type = 'OFFER_SUBMITTED' AND occurred_at >= :from"
                : "SELECT created_at AT TIME ZONE 'UTC' AS activity_at FROM baskets WHERE customer_id = :id AND created_at >= CAST(:from AS timestamptz) AT TIME ZONE 'UTC'";
        OffsetDateTime from = LocalDate.now(ZoneOffset.UTC).minusDays(29).atStartOfDay().atOffset(ZoneOffset.UTC);
        String sql = """
                WITH days AS (
                    SELECT CAST(CAST(:from AS timestamptz) AT TIME ZONE 'UTC' AS date) + n AS day
                    FROM generate_series(0, 29) n
                ), actions AS (
                    SELECT CAST(activity_at AT TIME ZONE 'UTC' AS date) AS day, count(*) AS total
                    FROM (%s) source GROUP BY 1
                ), pickups AS (
                    SELECT CAST(created_at AT TIME ZONE 'UTC' AS date) AS day, count(*) AS total
                    FROM reservations WHERE %s AND created_at >= :from GROUP BY 1
                )
                SELECT days.day, coalesce(actions.total, 0) AS requests, coalesce(pickups.total, 0) AS reservations
                FROM days LEFT JOIN actions USING (day) LEFT JOIN pickups USING (day) ORDER BY days.day
                """.formatted(activitySource, reservationOwner);
        List<DailyActivity> activity = jdbc.sql(sql).params(Map.of("id", ownerId, "from", from))
                .query((rs, row) -> new DailyActivity(rs.getObject("day", LocalDate.class),
                        rs.getLong("requests"), rs.getLong("reservations"))).list();
        List<Count> outcomes = jdbc.sql("SELECT status, count(*) AS total FROM reservations WHERE "
                        + reservationOwner + " GROUP BY status ORDER BY status")
                .param("id", ownerId).query((rs, row) -> new Count(rs.getString("status"), rs.getLong("total"))).list();
        List<ScoreAdjustment> scoreAdjustments = user.merchantId() == null ? List.of() : jdbc.sql("""
                SELECT created_at, previous_score, new_score, reason FROM admin_bharosa_adjustments
                WHERE merchant_id = :id ORDER BY created_at DESC, id DESC LIMIT 20
                """).param("id", user.merchantId()).query((rs, row) -> new ScoreAdjustment(
                        rs.getObject("created_at", OffsetDateTime.class).toInstant(),
                        rs.getInt("previous_score"), rs.getInt("new_score"), rs.getString("reason"))).list();
        return new UserDetail(user, outcomes, activity, scoreAdjustments);
    }

    public List<FeedEvent> feed() {
        return jdbc.sql("""
                SELECT e.id, e.reservation_id, e.occurred_at, e.event_type, r.status, s.name, u.email
                FROM reservation_events e
                JOIN reservations r ON r.id = e.reservation_id
                JOIN stores s ON s.id = r.store_id
                JOIN users u ON u.id = r.customer_id
                WHERE e.reservation_id IS NOT NULL
                ORDER BY e.occurred_at DESC, e.id DESC LIMIT 50
                """).query((rs, row) -> new FeedEvent(rs.getObject("id", UUID.class),
                        rs.getObject("reservation_id", UUID.class),
                        rs.getObject("occurred_at", OffsetDateTime.class).toInstant(), rs.getString("event_type"),
                        rs.getString("status"), rs.getString("name"), rs.getString("email"))).list();
    }

    private static UserRow mapUser(ResultSet rs, int row) throws SQLException {
        String roles = rs.getString("roles");
        return new UserRow(rs.getObject("id", UUID.class), rs.getString("email"), rs.getString("first_name"),
                rs.getString("last_name"), rs.getString("phone"), rs.getString("account_status"),
                rs.getObject("created_at", OffsetDateTime.class).toInstant(), rs.getObject("merchant_id", UUID.class),
                rs.getObject("bharosa_score", Integer.class), rs.getString("shop_name"),
                roles == null ? List.of() : List.of(roles.split(",")));
    }
}
