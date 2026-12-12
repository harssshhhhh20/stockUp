package com.stockup.backend.infrastructure.notification.queue;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

@Component
@RequiredArgsConstructor
public class PushOutbox {

    private final JdbcClient jdbc;

    public void enqueue(UUID notificationId, UUID recipientId) {
        jdbc.sql("""
                INSERT INTO push_notification_outbox (notification_id, push_token_id)
                SELECT :notification, id FROM push_tokens WHERE user_id = :recipient AND active
                ON CONFLICT (notification_id, push_token_id) DO NOTHING
                """)
                .param("notification", notificationId)
                .param("recipient", recipientId)
                .update();
    }

    public void enqueueNotifications(List<UUID> notificationIds) {
        jdbc.sql("""
                INSERT INTO push_notification_outbox (notification_id, push_token_id)
                SELECT n.id, t.id FROM notifications n
                JOIN push_tokens t ON t.user_id = n.recipient_id AND t.active
                WHERE n.id IN (:notifications)
                ON CONFLICT (notification_id, push_token_id) DO NOTHING
                """).param("notifications", notificationIds).update();
    }
}
