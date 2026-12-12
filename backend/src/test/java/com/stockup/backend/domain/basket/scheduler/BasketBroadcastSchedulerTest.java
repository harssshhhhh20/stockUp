package com.stockup.backend.domain.basket.scheduler;

import com.stockup.backend.domain.basket.repository.BasketRepository;
import com.stockup.backend.domain.basket.service.BasketPublishingService;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;

import java.util.ArrayDeque;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class BasketBroadcastSchedulerTest {

    @Test
    void waitsForTheCurrentBatchAndDefersABasketThatFailed() {
        var repository = mock(BasketRepository.class);
        var publishing = mock(BasketPublishingService.class);
        var tasks = new ArrayDeque<Runnable>();
        var scheduler = new BasketBroadcastScheduler(repository, publishing, tasks::add);
        var failing = UUID.randomUUID();
        var healthy = UUID.randomUUID();
        var next = UUID.randomUUID();
        var limit = PageRequest.of(0, 32);
        when(repository.findDueBroadcastIds(any(), eq(true), any(), eq(limit)))
                .thenReturn(List.of(failing, healthy));
        when(repository.findDueBroadcastIds(any(), eq(false), eq(List.of(failing)), eq(limit)))
                .thenReturn(List.of(next));
        doThrow(new IllegalStateException("Temporary failure")).when(publishing).publish(failing);

        scheduler.broadcastPendingBaskets();
        scheduler.broadcastPendingBaskets();
        verify(repository, times(1)).findDueBroadcastIds(any(), eq(true), any(), eq(limit));

        tasks.remove().run();
        tasks.remove().run();
        scheduler.broadcastPendingBaskets();
        tasks.remove().run();

        verify(publishing).publish(failing);
        verify(publishing).publish(healthy);
        verify(publishing).publish(next);
    }
}
