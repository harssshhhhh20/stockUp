package com.stockup.backend.domain.notification.service;

import com.stockup.backend.domain.notification.dto.NotificationResponse;
import com.stockup.backend.domain.notification.entity.enums.NotificationType;
import com.stockup.backend.domain.user.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.UUID;

public interface NotificationService {

    void notify(
            User recipient,
            NotificationType type,
            String title,
            String message,
            UUID referenceId
    );

    void notifyBasketBroadcast(List<BasketAlert> alerts);

    record BasketAlert(User recipient, UUID referenceId) {}

    Page<NotificationResponse> getMyNotifications(Pageable pageable);

    long getUnreadCount();

    NotificationResponse markRead(UUID notificationId);
}
