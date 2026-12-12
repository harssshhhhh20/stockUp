package com.stockup.backend.infrastructure.notification.queue;

import com.stockup.backend.infrastructure.notification.push.PushService;
import com.stockup.backend.domain.reservation.entity.Reservation;
import lombok.RequiredArgsConstructor;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.UUID;

@Component
@RequiredArgsConstructor
class PushOutboxConsumer {

    private final JdbcClient jdbc;
    private final PushService pushService;

    @RabbitListener(queues = PushQueueConfig.DELIVERY)
    @Transactional
    public void deliver(String jobId) {
        UUID id = UUID.fromString(jobId);
        jdbc.sql("""
                SELECT n.recipient_id, n.type, n.title, n.message, n.reference_id,
                       t.id AS token_id, t.active AND t.user_id = n.recipient_id
                       AND CASE
                         WHEN n.type = 'BASKET_BROADCASTED' THEN EXISTS (
                           SELECT 1 FROM broadcast_recipients r
                           JOIN broadcasts b ON b.id = r.broadcast_id
                           JOIN baskets basket ON basket.id = b.basket_id
                           WHERE r.id = n.reference_id AND r.status IN ('PENDING', 'VIEWED')
                             AND basket.status = 'ACTIVE'
                             AND basket.expires_at > (now() AT TIME ZONE 'UTC')
                         )
                         WHEN n.type IN ('RESERVATION_ACTIVATED', 'PICKUP_UPDATE') THEN EXISTS (
                           SELECT 1 FROM reservations r WHERE r.id = n.reference_id AND r.status = 'ACTIVE'
                             AND r.active_at + :pickupSeconds * interval '1 second' > now()
                         )
                         ELSE false
                       END AS eligible
                FROM push_notification_outbox job
                JOIN notifications n ON n.id = job.notification_id
                JOIN push_tokens t ON t.id = job.push_token_id
                WHERE job.id = :id AND job.completed_at IS NULL
                FOR UPDATE OF job, t
                """)
                .param("id", id)
                .param("pickupSeconds", Reservation.ACTIVE_TTL.toSeconds())
                .query((row, index) -> new Delivery(
                        row.getObject("token_id", UUID.class),
                        row.getObject("recipient_id", UUID.class),
                        row.getString("type"), row.getString("title"), row.getString("message"),
                        row.getObject("reference_id", UUID.class), row.getBoolean("eligible")))
                .optional()
                .ifPresent(job -> {
                    if (job.eligible()) {
                        String body = "RESERVATION_ACTIVATED".equals(job.type())
                                ? "Open StockUp for pickup details."
                                : job.body();
                        pushService.sendQueued(job.tokenId(), job.title(), body, Map.of(
                                "type", job.type(), "referenceId", job.referenceId().toString(),
                                "recipientId", job.recipientId().toString()));
                    }
                    jdbc.sql("UPDATE push_notification_outbox SET completed_at = now() WHERE id = :id")
                            .param("id", id).update();
                });
    }

    private record Delivery(UUID tokenId, UUID recipientId, String type, String title, String body,
                            UUID referenceId, boolean eligible) {
    }
}
