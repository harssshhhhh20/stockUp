package com.stockup.backend.domain.reservation.entity;

import com.stockup.backend.common.persistence.entity.AuditableEntity;
import com.stockup.backend.domain.basket.entity.Basket;
import com.stockup.backend.domain.merchant.entity.Merchant;
import com.stockup.backend.domain.merchantoffer.entity.MerchantOffer;
import com.stockup.backend.domain.reservation.entity.enums.ReservationStatus;
import com.stockup.backend.domain.reservation.exception.*;
import com.stockup.backend.domain.store.entity.Store;
import com.stockup.backend.domain.user.entity.User;
import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Duration;
import java.time.Instant;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "reservations")
public class Reservation extends AuditableEntity {

    /**
     * How long a reservation stays ACTIVE before it auto-expires.
     * Shared with {@link com.stockup.backend.domain.reservation.scheduler.ReservationExpiryScheduler}
     * so the entity and the scheduler never drift out of sync.
     */
    public static final Duration ACTIVE_TTL = Duration.ofHours(1);

    /**
     * How long a reservation waits before it auto-activates — and therefore how
     * long the customer has to call it off. Shared with
     * {@link com.stockup.backend.domain.reservation.scheduler.ReservationScheduler}.
     */
    public static final Duration ACTIVATION_DELAY = Duration.ofSeconds(15);

    /**
     * Merchants cannot cancel once the reservation is this close to auto-expiring
     * (Bharosa Score rule: no last-minute merchant cancellations).
     */
    public static final Duration MERCHANT_CANCELLATION_LOCKOUT = Duration.ofMinutes(3);

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "basket_id", nullable = false, updatable = false)
    private Basket basket;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "merchant_offer_id", nullable = false, updatable = false)
    private MerchantOffer merchantOffer;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false, updatable = false)
    private User customer;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "merchant_id", nullable = false, updatable = false)
    private Merchant merchant;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "store_id", nullable = false, updatable = false)
    private Store store;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ReservationStatus status;

    /**
     * Time when the reservation notification was sent to the merchant.
     * Populated when the activation scheduler runs.
     */
    @Column(name = "notification_sent_at")
    private Instant notificationSentAt;

    /**
     * First time the merchant viewed the reservation notification.
     * Used only for analytics and merchant reputation.
     */
    @Column(name = "viewed_at")
    private Instant merchantViewedAt;

    /**
     * Time when the reservation became active.
     */
    @Column(name = "active_at")
    private Instant activeAt;

    /**
     * Reason supplied when the reservation is cancelled.
     */
    @Column(name = "cancellation_reason", length = 500)
    private String cancellationReason;

    /**
     * OTP used for order handover.
     */
    @Column(name = "otp", length = 6)
    private String otp;

    private Instant estimatedReadyAt;
    private Instant readyAt;

    public enum MissedPickup { SHOP_UNAVAILABLE, CUSTOMER_ABSENT, OTHER }
    @Enumerated(EnumType.STRING)
    private MissedPickup customerReport;
    @Enumerated(EnumType.STRING)
    private MissedPickup merchantReport;

    public void updatePreparation(int minutes) {
        requireStatus(ReservationStatus.ACTIVE);
        if (readyAt != null) throw new InvalidReservationStateException("Already ready for pickup.");
        Instant estimate = Instant.now().plusSeconds(minutes * 60L);
        if (minutes < 0 || !estimate.isBefore(expiresAt())) {
            throw new InvalidReservationStateException("Choose a time before the pickup deadline.");
        }
        if (minutes == 0) readyAt = estimate;
        estimatedReadyAt = estimate;
    }

    public boolean recordMissedPickup(boolean customer, MissedPickup report) {
        requireStatus(ReservationStatus.EXPIRED);
        MissedPickup previous = customer ? customerReport : merchantReport;
        if (previous == report) return false;
        if (previous != null) throw new InvalidReservationStateException("Your report has already been recorded.");
        if (customer) customerReport = report;
        else merchantReport = report;
        return customerReport == MissedPickup.SHOP_UNAVAILABLE && merchantReport == customerReport;
    }

    public static Reservation create(
            Basket basket,
            MerchantOffer merchantOffer,
            User customer,
            Merchant merchant,
            Store store
    ) {
        Reservation reservation = new Reservation();

        reservation.basket = basket;
        reservation.merchantOffer = merchantOffer;
        reservation.customer = customer;
        reservation.merchant = merchant;
        reservation.store = store;
        reservation.status = ReservationStatus.PENDING_NOTIFICATION;

        return reservation;
    }

    private void requireStatus(ReservationStatus expected) {
        if (status != expected) {
            throw new InvalidReservationStateException(
                    "Expected reservation status " + expected + " but was " + status
            );
        }
    }

    /**
     * Called by the scheduler after the pending-notification window.
     */
    public void activate(String otp) {
        requireStatus(ReservationStatus.PENDING_NOTIFICATION);
        if (otp == null || !otp.matches("\\d{6}")) {
            throw new InvalidOtpException(
                    "OTP must be exactly 6 digits."
            );
        }
        Instant now = Instant.now();
        this.otp = otp;
        activeAt = now;
        notificationSentAt = now;
        status = ReservationStatus.ACTIVE;
    }

    /**
     * Records the first time the merchant views the reservation details.
     */
    public void markViewedByMerchant() {
        requireStatus(ReservationStatus.ACTIVE);
        if (merchantViewedAt == null) {
            merchantViewedAt = Instant.now();
        }
    }

    public void cancelByCustomer(String reason) {
        requireStatus(ReservationStatus.PENDING_NOTIFICATION);
        if (!Instant.now().isBefore(cancellableUntil())) {
            throw new InvalidReservationStateException("The cancellation window has closed.");
        }

        validateCancellationReason(reason);

        cancellationReason = reason;
        status = ReservationStatus.CUSTOMER_CANCELLED;
    }

    public void cancelByMerchant(String reason) {
        requireStatus(ReservationStatus.ACTIVE);

        Instant expiresAt = activeAt.plus(ACTIVE_TTL);
        if (Instant.now().isAfter(expiresAt.minus(MERCHANT_CANCELLATION_LOCKOUT))) {
            throw new MerchantCancellationWindowClosedException(
                    "Reservation can no longer be cancelled within "
                            + MERCHANT_CANCELLATION_LOCKOUT.toMinutes()
                            + " minutes of its expiry."
            );
        }

        validateCancellationReason(reason);

        cancellationReason = reason;
        status = ReservationStatus.MERCHANT_CANCELLED;
        this.otp = null;
    }

    public void complete(String otp) {
        requireStatus(ReservationStatus.ACTIVE);

        if (!Instant.now().isBefore(expiresAt())) {
            throw new InvalidReservationStateException("The pickup deadline has passed.");
        }
        if (this.otp == null) {
            throw new OtpNotGeneratedException(
                    "OTP has not been assigned."
            );
        }

        if (!this.otp.equals(otp)) {
            throw new InvalidOtpException(
                    "Invalid OTP."
            );
        }

        status = ReservationStatus.COMPLETED;
        this.otp = null;
    }

    public void expire() {
        requireStatus(ReservationStatus.ACTIVE);

        status = ReservationStatus.EXPIRED;
        this.otp = null;
    }

    private void validateCancellationReason(String reason) {
        if (reason == null || reason.isBlank()) {
            throw new InvalidCancellationReasonException(
                    "Cancellation reason is required."
            );
        }
    }

    /** When the customer's window to cancel closes; null once it already has. */
    public Instant cancellableUntil() {
        return status == ReservationStatus.PENDING_NOTIFICATION
                ? getCreatedAt().plus(ACTIVATION_DELAY)
                : null;
    }

    /** When a held order is released back to the shop; null unless active. */
    public Instant expiresAt() {
        return status == ReservationStatus.ACTIVE && activeAt != null
                ? activeAt.plus(ACTIVE_TTL)
                : null;
    }

    public void validateCustomer(User customer) {
        if (!this.customer.equals(customer)) {
            throw new ReservationAccessDeniedException(
                    "You are not authorized to access this reservation."
            );
        }
    }

    public void validateMerchant(Merchant merchant) {
        if (!this.merchant.equals(merchant)) {
            throw new ReservationAccessDeniedException(
                    "You are not authorized to access this reservation."
            );
        }
    }
}
