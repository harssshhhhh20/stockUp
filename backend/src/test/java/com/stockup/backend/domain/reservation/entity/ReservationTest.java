package com.stockup.backend.domain.reservation.entity;

import com.stockup.backend.domain.reservation.entity.enums.ReservationStatus;
import com.stockup.backend.domain.reservation.exception.InvalidCancellationReasonException;
import com.stockup.backend.domain.reservation.exception.InvalidOtpException;
import com.stockup.backend.domain.reservation.exception.InvalidReservationStateException;
import com.stockup.backend.domain.reservation.exception.MerchantCancellationWindowClosedException;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ReservationTest {

    private Reservation pending() {
        Reservation reservation = Reservation.create(null, null, null, null, null);
        ReflectionTestUtils.setField(reservation, "createdAt", Instant.now());
        return reservation;
    }

    private Reservation active() {
        Reservation reservation = pending();
        reservation.activate("123456");
        return reservation;
    }

    @Test
    void startsPendingNotification() {
        assertThat(pending().getStatus()).isEqualTo(ReservationStatus.PENDING_NOTIFICATION);
    }

    @Test
    void activationStoresTheOtpAndTimestamps() {
        Reservation reservation = active();

        assertThat(reservation.getStatus()).isEqualTo(ReservationStatus.ACTIVE);
        assertThat(reservation.getActiveAt()).isNotNull();
        assertThat(reservation.getNotificationSentAt()).isNotNull();
    }

    @Test
    void activationRejectsAMalformedOtp() {
        assertThatThrownBy(() -> pending().activate("12"))
                .isInstanceOf(InvalidOtpException.class);
    }

    @Test
    void completingRequiresTheMatchingOtpAndThenClearsIt() {
        Reservation reservation = active();

        assertThatThrownBy(() -> reservation.complete("000000"))
                .isInstanceOf(InvalidOtpException.class);

        reservation.complete("123456");

        assertThat(reservation.getStatus()).isEqualTo(ReservationStatus.COMPLETED);
        assertThat(reservation.getOtp()).isNull();
    }

    @Test
    void rejectsHandoverPastDeadlineBeforeTheExpiryJobRuns() {
        Reservation reservation = active();
        ReflectionTestUtils.setField(reservation, "activeAt", Instant.now().minus(Reservation.ACTIVE_TTL));
        assertThatThrownBy(() -> reservation.complete("123456"))
                .isInstanceOf(InvalidReservationStateException.class);
        assertThat(reservation.getStatus()).isEqualTo(ReservationStatus.ACTIVE);
    }

    @Test
    void customerMayOnlyCancelBeforeItGoesActive() {
        Reservation reservation = pending();
        reservation.cancelByCustomer("Changed my mind");
        assertThat(reservation.getStatus()).isEqualTo(ReservationStatus.CUSTOMER_CANCELLED);

        assertThatThrownBy(() -> active().cancelByCustomer("Too late"))
                .isInstanceOf(InvalidReservationStateException.class);
    }

    @Test
    void cancellationClosesAfterFifteenSecondsEvenBeforeActivation() {
        Reservation reservation = pending();
        Instant createdAt = Instant.now().minusSeconds(15);
        ReflectionTestUtils.setField(reservation, "createdAt", createdAt);

        assertThat(reservation.cancellableUntil()).isEqualTo(createdAt.plusSeconds(15));
        assertThatThrownBy(() -> reservation.cancelByCustomer("Too late"))
                .isInstanceOf(InvalidReservationStateException.class);
        assertThat(reservation.getStatus()).isEqualTo(ReservationStatus.PENDING_NOTIFICATION);
    }

    @Test
    void cancellationAlwaysNeedsAReason() {
        assertThatThrownBy(() -> pending().cancelByCustomer("  "))
                .isInstanceOf(InvalidCancellationReasonException.class);

        assertThatThrownBy(() -> active().cancelByMerchant(""))
                .isInstanceOf(InvalidCancellationReasonException.class);
    }

    @Test
    void merchantCanCancelWhileThereIsStillTimeToTellTheCustomer() {
        Reservation reservation = active();

        reservation.cancelByMerchant("Sold out");

        assertThat(reservation.getStatus()).isEqualTo(ReservationStatus.MERCHANT_CANCELLED);
    }

    @Test
    void merchantCannotCancelInsideTheLockoutBeforeExpiry() {
        Reservation reservation = active();

        // Wind the clock forward to inside the final lockout window.
        Instant almostExpired = Instant.now()
                .minus(Reservation.ACTIVE_TTL)
                .plus(Reservation.MERCHANT_CANCELLATION_LOCKOUT)
                .minus(Duration.ofSeconds(30));
        ReflectionTestUtils.setField(reservation, "activeAt", almostExpired);

        assertThatThrownBy(() -> reservation.cancelByMerchant("Sold out"))
                .isInstanceOf(MerchantCancellationWindowClosedException.class);

        assertThat(reservation.getStatus()).isEqualTo(ReservationStatus.ACTIVE);
    }

    @Test
    void estimatesAndReadinessKeepThePickupDeadline() {
        Reservation reservation = active();
        Instant deadline = reservation.expiresAt();

        reservation.updatePreparation(20);
        assertThat(reservation.getEstimatedReadyAt()).isBefore(deadline);
        assertThat(reservation.getReadyAt()).isNull();
        assertThatThrownBy(() -> reservation.updatePreparation(60))
                .isInstanceOf(InvalidReservationStateException.class);

        reservation.updatePreparation(0);
        assertThat(reservation.getReadyAt()).isNotNull();
        assertThat(reservation.expiresAt()).isEqualTo(deadline);
    }

    @Test
    void aShopFailureRequiresTwoMatchingReportsAndIsOnlyCountedOnce() {
        Reservation reservation = active();
        reservation.expire();
        assertThat(reservation.recordMissedPickup(true, Reservation.MissedPickup.SHOP_UNAVAILABLE)).isFalse();
        assertThat(reservation.recordMissedPickup(false, Reservation.MissedPickup.SHOP_UNAVAILABLE)).isTrue();
        assertThat(reservation.recordMissedPickup(false, Reservation.MissedPickup.SHOP_UNAVAILABLE)).isFalse();

        Reservation disputed = active();
        disputed.expire();
        disputed.recordMissedPickup(true, Reservation.MissedPickup.SHOP_UNAVAILABLE);
        assertThat(disputed.recordMissedPickup(false, Reservation.MissedPickup.CUSTOMER_ABSENT)).isFalse();
    }

    @Test
    void expiryOnlyAppliesToActiveReservations() {
        Reservation reservation = active();
        reservation.expire();
        assertThat(reservation.getStatus()).isEqualTo(ReservationStatus.EXPIRED);

        assertThatThrownBy(() -> pending().expire())
                .isInstanceOf(InvalidReservationStateException.class);
    }
}
