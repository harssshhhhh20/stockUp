package com.stockup.backend.domain.merchantoffer.repository;

import com.stockup.backend.domain.basket.entity.Basket;
import com.stockup.backend.domain.broadcast.entity.Broadcast;
import com.stockup.backend.domain.broadcast.entity.BroadcastRecipient;
import com.stockup.backend.domain.merchantoffer.entity.MerchantOffer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MerchantOfferRepository extends JpaRepository<MerchantOffer, UUID> {

    @Query("""
            select offer from MerchantOffer offer
            join fetch offer.broadcastRecipient recipient
            join fetch recipient.store store
            join fetch store.merchant
            left join fetch offer.offerItems
            where offer.id = :offerId
            """)
    Optional<MerchantOffer> findForReservation(UUID offerId);

    boolean existsByBroadcastRecipient(BroadcastRecipient broadcastRecipient);

    Optional<MerchantOffer> findByBroadcastRecipient(BroadcastRecipient broadcastRecipient);

    List<MerchantOffer> findAllByBroadcastRecipient_Broadcast(Broadcast broadcast);

    List<MerchantOffer> findAllByBroadcastRecipient_Broadcast_Basket(Basket basket);
}
