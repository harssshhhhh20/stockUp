package com.stockup.backend.domain.basket.service;

import java.util.UUID;

public interface BasketPublishingService {

    void publish(UUID basketId);

}