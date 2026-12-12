package com.stockup.backend.domain.reservation.scheduler;

import com.stockup.backend.domain.notification.entity.enums.NotificationType;
import com.stockup.backend.domain.notification.service.NotificationService;
import com.stockup.backend.domain.reservation.entity.Reservation;
import com.stockup.backend.domain.reservation.repository.ReservationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.util.UUID;

@Component
@RequiredArgsConstructor
class PickupReminderScheduler {

    private static final Duration REMINDER_LEAD = Duration.ofMinutes(15);

    private final JdbcClient jdbc;
    private final ReservationRepository reservations;
    private final NotificationService notifications;

    @Scheduled(fixedDelay = 60_000)
    @Transactional
    public void sendPickupReminders() {
        var ids = jdbc.sql("""
                UPDATE reservations
                SET pickup_reminder_sent_at = now()
                WHERE id IN (
                    SELECT id FROM reservations
                    WHERE status = 'ACTIVE' AND pickup_reminder_sent_at IS NULL
                      AND active_at <= now() - :remindAfter * interval '1 second'
                      AND active_at > now() - :expiresAfter * interval '1 second'
                    ORDER BY active_at
                    LIMIT 50 FOR UPDATE SKIP LOCKED
                )
                RETURNING id
                """)
                .param("remindAfter", Reservation.ACTIVE_TTL.minus(REMINDER_LEAD).toSeconds())
                .param("expiresAfter", Reservation.ACTIVE_TTL.toSeconds())
                .query(UUID.class).list();

        for (Reservation reservation : reservations.findAllById(ids)) {
            notifications.notify(reservation.getCustomer(), NotificationType.PICKUP_UPDATE,
                    "Pickup reminder", "Your pickup window is closing soon. Open StockUp for details.",
                    reservation.getId());
        }
    }
}
