package com.stockup.backend.infrastructure.notification.queue;

import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class PushQueueConfig {

    static final String DELIVERY = "stockup.push.delivery";
    static final String FAILED = "stockup.push.failed";

    @Bean
    Queue pushDeliveryQueue() {
        return QueueBuilder.durable(DELIVERY).quorum()
                .deadLetterExchange("")
                .deadLetterRoutingKey(FAILED)
                .withArgument("x-overflow", "reject-publish")
                .withArgument("x-dead-letter-strategy", "at-least-once")
                .build();
    }

    @Bean
    Queue failedPushQueue() {
        return QueueBuilder.durable(FAILED).build();
    }
}
