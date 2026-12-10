package com.stockup.backend.domain.basket.service.impl;

import com.stockup.backend.domain.basket.enums.BasketStatus;
import java.util.UUID;
import com.stockup.backend.domain.basket.entity.Basket;
import com.stockup.backend.domain.basket.repository.BasketRepository;
import com.stockup.backend.domain.basket.service.BasketPublishingService;
import com.stockup.backend.domain.broadcast.service.BroadcastService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class BasketPublishingServiceImpl implements BasketPublishingService {

    private final BroadcastService broadcastService;
    private final BasketRepository basketRepository;

    @Override
    public void publish(UUID basketId) {
        Basket basket = basketRepository.findLockedById(basketId).orElseThrow();
        if (basket.getStatus() != BasketStatus.PENDING_BROADCAST) return;
        if (broadcastService.broadcastBasket(basket)) {
            basket.publish();
        } else {
            basket.markNoMatchingStores();
        }
    }
}