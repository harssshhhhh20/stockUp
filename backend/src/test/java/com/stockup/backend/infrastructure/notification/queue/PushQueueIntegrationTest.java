package com.stockup.backend.infrastructure.notification.queue;

import com.stockup.backend.domain.notification.entity.enums.NotificationType;
import com.stockup.backend.domain.notification.service.NotificationService;
import com.stockup.backend.domain.user.entity.User;
import com.stockup.backend.domain.user.repository.UserRepository;
import com.stockup.backend.infrastructure.notification.push.PushService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

@SpringBootTest
class PushQueueIntegrationTest {

    @Autowired UserRepository users;
    @Autowired PushService pushes;
    @Autowired NotificationService notifications;
    @Autowired TransactionTemplate transactions;
    @Autowired JdbcClient jdbc;

    @Test
    void committedAlertIsPublishedAndAnObsoleteJobIsAcknowledged() {
        UUID reference = UUID.randomUUID();
        UUID userId = transactions.execute(transaction -> {
            User recipient = users.saveAndFlush(new User(reference + "@example.test"));
            pushes.register(recipient.getId(), "test-token-" + reference, "ios");
            notifications.notify(recipient, NotificationType.BASKET_BROADCASTED,
                    "Test basket", "The referenced request no longer exists.", reference);
            return recipient.getId();
        });

        try {
            await().atMost(Duration.ofSeconds(15)).untilAsserted(() ->
                    assertThat(jdbc.sql("""
                            SELECT count(*) FROM push_notification_outbox outbox
                            JOIN notifications n ON n.id = outbox.notification_id
                            WHERE n.reference_id = :reference AND outbox.published_at IS NOT NULL
                              AND outbox.completed_at IS NOT NULL
                            """).param("reference", reference).query(Integer.class).single()).isEqualTo(1));
        } finally {
            transactions.executeWithoutResult(transaction -> {
                jdbc.sql("DELETE FROM notifications WHERE reference_id = :ref").param("ref", reference).update();
                jdbc.sql("DELETE FROM push_tokens WHERE user_id = :id").param("id", userId).update();
                jdbc.sql("DELETE FROM user_roles WHERE user_id = :id").param("id", userId).update();
                jdbc.sql("DELETE FROM users WHERE id = :id").param("id", userId).update();
            });
        }
    }
}
