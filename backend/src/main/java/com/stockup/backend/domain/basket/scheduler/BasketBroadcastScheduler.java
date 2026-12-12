package com.stockup.backend.domain.basket.scheduler;

import com.stockup.backend.domain.basket.repository.BasketRepository;
import com.stockup.backend.domain.basket.service.BasketPublishingService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executor;

@Component
@Slf4j
public class BasketBroadcastScheduler {

    private static final int BATCH_SIZE = 32;
    private static final long RETRY_DELAY_SECONDS = 5;

    private final BasketRepository basketRepository;
    private final BasketPublishingService basketPublishingService;
    private final Executor broadcastExecutor;
    private final Map<UUID, Instant> retryAfter = new ConcurrentHashMap<>();
    private CompletableFuture<Void> inFlight = CompletableFuture.completedFuture(null);

    public BasketBroadcastScheduler(BasketRepository basketRepository,
                                    BasketPublishingService basketPublishingService,
                                    @Qualifier("basketBroadcastExecutor") Executor broadcastExecutor) {
        this.basketRepository = basketRepository;
        this.basketPublishingService = basketPublishingService;
        this.broadcastExecutor = broadcastExecutor;
    }

    @Scheduled(fixedDelay = 200)
    public void broadcastPendingBaskets() {
        if (!inFlight.isDone()) {
            return;
        }
        Instant now = Instant.now();
        retryAfter.values().removeIf(deadline -> !deadline.isAfter(now));
        boolean includeRetries = retryAfter.isEmpty();
        // Supply a nonempty collection to JPQL. The predicate ignores it when no retries are deferred.
        var deferred = includeRetries ? List.of(new UUID(0, 0)) : List.copyOf(retryAfter.keySet());
        var due = basketRepository.findDueBroadcastIds(now, includeRetries, deferred, PageRequest.of(0, BATCH_SIZE));
        inFlight = CompletableFuture.allOf(due.stream()
                .map(id -> CompletableFuture.runAsync(() -> publish(id), broadcastExecutor))
                .toArray(CompletableFuture[]::new));
    }

    private void publish(UUID basketId) {
        try {
            basketPublishingService.publish(basketId);
        } catch (RuntimeException ex) {
            retryAfter.put(basketId, Instant.now().plusSeconds(RETRY_DELAY_SECONDS));
            log.error("Failed to publish basket {}", basketId, ex);
        }
    }
}
