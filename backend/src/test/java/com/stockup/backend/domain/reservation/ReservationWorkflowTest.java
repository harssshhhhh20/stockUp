package com.stockup.backend.domain.reservation;

import com.stockup.backend.common.security.CurrentUserService;
import com.stockup.backend.domain.basket.entity.Basket;
import com.stockup.backend.domain.basket.enums.*;
import com.stockup.backend.domain.basket.service.BasketPublishingService;
import com.stockup.backend.domain.broadcast.entity.Broadcast;
import com.stockup.backend.domain.notification.service.NotificationService;
import com.stockup.backend.domain.orderhistory.service.OrderHistoryService;
import com.stockup.backend.infrastructure.notification.push.PushService;
import com.stockup.backend.domain.discovery.DiscoveryService;
import com.stockup.backend.domain.merchant.entity.Merchant;
import com.stockup.backend.domain.merchantoffer.entity.MerchantOffer;
import com.stockup.backend.domain.merchantoffer.enums.MerchantOfferItemStatus;
import com.stockup.backend.domain.merchantoffer.value.MerchantOfferResponse;
import com.stockup.backend.domain.reservation.dto.CancelReservationRequest;
import com.stockup.backend.domain.reservation.dto.CompleteReservationRequest;
import com.stockup.backend.domain.reservation.entity.Reservation;
import com.stockup.backend.domain.reservation.entity.enums.ReservationStatus;
import com.stockup.backend.domain.reservation.exception.InvalidReservationStateException;
import com.stockup.backend.domain.reservation.exception.MerchantOfferNotFoundException;
import com.stockup.backend.domain.reservation.service.ReservationService;
import com.stockup.backend.domain.store.entity.Store;
import com.stockup.backend.domain.store.entity.enums.BusinessType;
import com.stockup.backend.domain.user.entity.User;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.when;

@SpringBootTest
@Transactional
class ReservationWorkflowTest {
    @Autowired EntityManager db;
    @Autowired ReservationService reservations;
    @Autowired BasketPublishingService publishing;
    @Autowired DiscoveryService discovery;
    @Autowired PushService pushes;
    @Autowired NotificationService notifications;
    @Autowired OrderHistoryService orders;
    @Autowired JdbcClient jdbc;
    @Autowired com.stockup.backend.domain.user.service.AccountDeletionService deletion;
    @MockitoBean CurrentUserService currentUser;
    private User shopper;
    private Basket basket;

    @BeforeEach
    void createList() {
        shopper = user();
        when(currentUser.getCurrentUser()).thenReturn(shopper);
        when(currentUser.getCurrentUserEmail()).thenReturn(shopper.getEmail());
        basket = Basket.create(shopper, BasketCategory.GROCERY, BasketTargetMode.SELECTED_STORES,
                null, BigDecimal.ZERO, BigDecimal.ZERO);
        basket.addItem("Rice", BigDecimal.ONE, BasketItemUnit.KG, null, null, null);
        db.persist(basket);
    }

    private User user() {
        User user = new User(UUID.randomUUID() + "@example.test");
        user.verify();
        db.persist(user);
        return user;
    }

    private Store store() {
        Merchant merchant = new Merchant(user());
        db.persist(merchant);
        Store store = new Store(merchant, "Local shop", BusinessType.KIRANA,
                "42 Main Road", null, "City", "State", "100001", "India");
        store.updateCoordinates(0, 0);
        db.persist(store);
        return store;
    }

    private MerchantOffer offer(MerchantOfferItemStatus status) {
        basket.publish();
        Broadcast broadcast = Broadcast.create(basket);
        broadcast.addRecipient(store());
        db.persist(broadcast);
        MerchantOffer offer = MerchantOffer.submit(broadcast.getRecipients().getFirst(),
                List.of(new MerchantOfferResponse(basket.getItems().getFirst(), status, null, null)));
        db.persist(offer);
        db.flush();
        return offer;
    }

    @Test
    void basketAlertAndPerDeviceOutboxShareTheTransaction() {
        basket.publish();
        Store store = store();
        User merchant = store.getMerchant().getUser();
        Broadcast broadcast = Broadcast.create(basket);
        broadcast.addRecipient(store);
        db.persist(broadcast);
        UUID reference = broadcast.getRecipients().getFirst().getId();
        pushes.register(merchant.getId(), "test-token-" + UUID.randomUUID(), "ios");
        pushes.register(merchant.getId(), "test-token-" + UUID.randomUUID(), "android");
        pushes.register(shopper.getId(), "test-token-" + UUID.randomUUID(), "ios");
        notifications.notifyBasketBroadcast(List.of(new NotificationService.BasketAlert(merchant, reference)));

        assertThat(jdbc.sql("""
                SELECT count(*) FROM push_notification_outbox job
                JOIN notifications n ON job.notification_id = n.id
                WHERE n.reference_id = :reference AND job.published_at IS NULL
                """).param("reference", reference).query(Integer.class).single()).isEqualTo(2);
    }

    @Test
    void discoveryReturnsRealCoordinatesWithinTheRequestedRange() {
        Store nearby = store();
        nearby.updateCoordinates(19.005, 72);
        db.flush();

        assertThat(discovery.nearby(19, 72, 1000))
                .filteredOn(result -> result.storeId().equals(nearby.getId()))
                .singleElement().satisfies(result -> {
                    assertThat(result.latitude()).isEqualTo(19.005);
                    assertThat(result.longitude()).isEqualTo(72);
                });
        assertThat(discovery.nearby(19, 72, 100))
                .noneMatch(result -> result.storeId().equals(nearby.getId()));
    }

    @Test
    void onlyTheOwnerCanReserveAnOffer() {
        MerchantOffer offer = offer(MerchantOfferItemStatus.AVAILABLE);
        when(currentUser.getCurrentUserEmail()).thenReturn(user().getEmail());
        assertThatThrownBy(() -> reservations.reserveMerchantOffer(offer.getId()))
                .isInstanceOf(MerchantOfferNotFoundException.class);
        assertThat(basket.getStatus()).isEqualTo(BasketStatus.ACTIVE);
    }

    @Test
    void receiptUsesTheReservedOfferQuantitiesAndQuote() {
        basket.addItem("Dal", BigDecimal.TWO, BasketItemUnit.KG, null, null, null);
        basket.addItem("Wheat", BigDecimal.ONE, BasketItemUnit.KG, null, null, null);
        basket.publish();
        db.flush();
        Broadcast broadcast = Broadcast.create(basket);
        broadcast.addRecipient(store());
        db.persist(broadcast);
        var items = basket.getItems();
        var quote = BigDecimal.valueOf(140);
        MerchantOffer offer = MerchantOffer.submit(broadcast.getRecipients().getFirst(), List.of(
                new MerchantOfferResponse(items.get(0), MerchantOfferItemStatus.AVAILABLE, null, null),
                new MerchantOfferResponse(items.get(1), MerchantOfferItemStatus.PARTIAL, BigDecimal.ONE, BigDecimal.valueOf(55)),
                new MerchantOfferResponse(items.get(2), MerchantOfferItemStatus.NOT_AVAILABLE, null, null)
        ), quote);
        db.persist(offer);
        db.flush();

        var order = orders.getOrder(reservations.reserveMerchantOffer(offer.getId()).id());

        assertThat(order.reservedItems()).containsExactlyInAnyOrder("1 kg · Rice", "1 kg · Dal");
        assertThat(order.items()).contains("2 kg · Dal", "1 kg · Wheat");
        assertThat(order.quotedTotal()).isEqualByComparingTo(quote);
        assertThat(order.receiptLines()).filteredOn(line -> line.itemName().equals("Dal"))
                .singleElement().satisfies(line -> {
                    assertThat(line.quantity()).isEqualByComparingTo(BigDecimal.ONE);
                    assertThat(line.quotedUnitPrice()).isEqualByComparingTo("55");
                    assertThat(line.unit()).isEqualTo("kg");
                });
    }

    @Test
    void unavailableReplyCannotBecomeAReservation() {
        MerchantOffer offer = offer(MerchantOfferItemStatus.NOT_AVAILABLE);
        assertThatThrownBy(() -> reservations.reserveMerchantOffer(offer.getId()))
                .isInstanceOf(InvalidReservationStateException.class);
    }

    @Test
    void cancelledHoldKeepsHistoryAndAllowsAnotherReservation() {
        MerchantOffer offer = offer(MerchantOfferItemStatus.AVAILABLE);
        var first = reservations.reserveMerchantOffer(offer.getId());
        reservations.cancelReservation(first.id(), new CancelReservationRequest("Changed my mind"));
        db.flush();
        db.clear();
        var next = reservations.reserveMerchantOffer(offer.getId());
        db.flush();
        assertThat(next.id()).isNotEqualTo(first.id());
        assertThat(db.find(Reservation.class, first.id()).getStatus()).isEqualTo(ReservationStatus.CUSTOMER_CANCELLED);
    }

    @Test
    void accountsWithPendingPickupsCannotBeDeleted() {
        var offer = offer(MerchantOfferItemStatus.AVAILABLE);
        reservations.reserveMerchantOffer(offer.getId());
        db.flush();
        assertThatThrownBy(() -> deletion.delete(shopper.getId()))
                .isInstanceOf(com.stockup.backend.common.exceptions.model.ConflictException.class)
                .hasMessageContaining("active or pending pickups");
    }

    @Test
    void merchantCanCompleteAnActivePickupOnlyOnce() {
        MerchantOffer offer = offer(MerchantOfferItemStatus.AVAILABLE);
        UUID id = reservations.reserveMerchantOffer(offer.getId()).id();
        reservations.activateReservation(id);
        Reservation reservation = db.find(Reservation.class, id);
        when(currentUser.getCurrentUser()).thenReturn(reservation.getMerchant().getUser());

        var request = new CompleteReservationRequest(reservation.getOtp());
        assertThat(reservations.completeReservation(id, request).status())
                .isEqualTo(ReservationStatus.COMPLETED);
        assertThatThrownBy(() -> reservations.completeReservation(id, request))
                .isInstanceOf(InvalidReservationStateException.class);
        assertThat(reservation.getStatus()).isEqualTo(ReservationStatus.COMPLETED);
    }

    @Test
    void pickupCodeIsVisibleOnlyToTheReservationShopper() {
        UUID id = reservations.reserveMerchantOffer(offer(MerchantOfferItemStatus.AVAILABLE).getId()).id();
        reservations.activateReservation(id);
        Reservation reservation = db.find(Reservation.class, id);
        assertThat(reservations.getReservation(id).otp()).isEqualTo(reservation.getOtp());

        when(currentUser.getCurrentUser()).thenReturn(reservation.getMerchant().getUser());
        assertThat(reservations.getReservation(id).otp()).isNull();

        when(currentUser.getCurrentUser()).thenReturn(user());
        assertThatThrownBy(() -> reservations.getReservation(id))
                .isInstanceOf(com.stockup.backend.domain.reservation.exception.ReservationAccessDeniedException.class);

        when(currentUser.getCurrentUser()).thenReturn(store().getMerchant().getUser());
        assertThatThrownBy(() -> reservations.getReservation(id))
                .isInstanceOf(com.stockup.backend.domain.reservation.exception.ReservationAccessDeniedException.class);
    }

    @Test
    void repeatedWrongPickupCodesTemporarilyLimitVerification() {
        UUID id = reservations.reserveMerchantOffer(offer(MerchantOfferItemStatus.AVAILABLE).getId()).id();
        reservations.activateReservation(id);
        Reservation reservation = db.find(Reservation.class, id);
        when(currentUser.getCurrentUser()).thenReturn(reservation.getMerchant().getUser());
        String wrongCode = reservation.getOtp().equals("999999") ? "000000" : "999999";

        for (int attempt = 0; attempt < 5; attempt++) {
            assertThatThrownBy(() -> reservations.completeReservation(id, new CompleteReservationRequest(wrongCode)))
                    .isInstanceOf(com.stockup.backend.domain.reservation.exception.InvalidOtpException.class);
        }
        assertThatThrownBy(() -> reservations.completeReservation(id, new CompleteReservationRequest(reservation.getOtp())))
                .isInstanceOf(com.stockup.backend.domain.auth.exception.OtpRateLimitedException.class);
        assertThat(reservation.getStatus()).isEqualTo(ReservationStatus.ACTIVE);
    }

    @Test
    void aPausedShopReceivesNoBroadcastUntilItReopens() {
        Store target = store();
        target.setAvailability(Store.Availability.PAUSE_UNTIL_REOPENED);
        basket.addTargetStore(target);
        publishing.publish(basket.getId());
        assertThat(basket.getStatus()).isEqualTo(BasketStatus.NO_MATCHING_STORES);
        target.setAvailability(Store.Availability.OPEN);
        assertThat(target.isAcceptingRequests()).isTrue();
    }

    @Test
    void unmatchedBasketAndMatchedBasketReachIndependentOutcomes() {
        publishing.publish(basket.getId());
        assertThat(basket.getStatus()).isEqualTo(BasketStatus.NO_MATCHING_STORES);
        Basket matched = Basket.create(shopper, BasketCategory.GROCERY, BasketTargetMode.SELECTED_STORES,
                null, BigDecimal.ZERO, BigDecimal.ZERO);
        matched.addTargetStore(store());
        db.persist(matched);
        publishing.publish(matched.getId());
        publishing.publish(matched.getId());
        db.flush();
        assertThat(matched.getStatus()).isEqualTo(BasketStatus.ACTIVE);
    }
}
