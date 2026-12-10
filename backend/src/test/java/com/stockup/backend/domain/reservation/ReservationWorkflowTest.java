package com.stockup.backend.domain.reservation;

import com.stockup.backend.common.security.CurrentUserService;
import com.stockup.backend.domain.basket.entity.Basket;
import com.stockup.backend.domain.basket.enums.*;
import com.stockup.backend.domain.basket.service.BasketPublishingService;
import com.stockup.backend.domain.broadcast.entity.Broadcast;
import com.stockup.backend.domain.discovery.DiscoveryService;
import com.stockup.backend.domain.merchant.entity.Merchant;
import com.stockup.backend.domain.merchantoffer.entity.MerchantOffer;
import com.stockup.backend.domain.merchantoffer.enums.MerchantOfferItemStatus;
import com.stockup.backend.domain.merchantoffer.value.MerchantOfferResponse;
import com.stockup.backend.domain.reservation.dto.CancelReservationRequest;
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
    @MockitoBean CurrentUserService currentUser;
    private User shopper;
    private Basket basket;

    @BeforeEach
    void createList() {
        shopper = user();
        when(currentUser.getCurrentUser()).thenReturn(shopper);
        basket = Basket.create(shopper, BasketCategory.GROCERY, BasketTargetMode.SELECTED_STORES,
                null, BigDecimal.ZERO, BigDecimal.ZERO);
        basket.addItem("Rice", BigDecimal.ONE, BasketItemUnit.KG, null, null, null);
        db.persist(basket);
    }

    private User user() {
        User user = new User(UUID.randomUUID() + "@example.test");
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
        when(currentUser.getCurrentUser()).thenReturn(user());
        assertThatThrownBy(() -> reservations.reserveMerchantOffer(offer.getId()))
                .isInstanceOf(MerchantOfferNotFoundException.class);
        assertThat(basket.getStatus()).isEqualTo(BasketStatus.ACTIVE);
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
