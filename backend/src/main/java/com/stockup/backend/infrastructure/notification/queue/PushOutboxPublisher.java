package com.stockup.backend.infrastructure.notification.queue;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.UUID;
import java.util.concurrent.TimeUnit;

@Component
@RequiredArgsConstructor
@Slf4j
class PushOutboxPublisher {

    private final JdbcClient jdbc;
    private final RabbitTemplate rabbit;

    @Scheduled(fixedDelayString = "${stockup.push.publish-delay-ms:1000}")
    void publishPending() {
        var pending = jdbc.sql("""
                SELECT id FROM push_notification_outbox WHERE published_at IS NULL
                ORDER BY created_at, id LIMIT 50
                """).query(UUID.class).list();

        for (UUID id : pending) {
            var correlation = new CorrelationData(id.toString());
            try {
                rabbit.convertAndSend("", PushQueueConfig.DELIVERY, id.toString(), correlation);
                if (!correlation.getFuture().get(3, TimeUnit.SECONDS).isAck() || correlation.getReturned() != null) {
                    log.warn("RabbitMQ did not route push job {}", id);
                    return;
                }
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                return;
            } catch (Exception failure) {
                log.warn("Push job {} remains in the outbox: {}", id, failure.getClass().getSimpleName());
                return;
            }

            jdbc.sql("UPDATE push_notification_outbox SET published_at = now() WHERE id = :id")
                    .param("id", id).update();
        }
    }
}
