package com.stockup.backend.domain.basket.repository;

import org.springframework.data.jpa.repository.Query;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import com.stockup.backend.domain.basket.entity.Basket;
import com.stockup.backend.domain.basket.enums.BasketStatus;
import com.stockup.backend.domain.user.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface BasketRepository extends JpaRepository<Basket, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Basket> findLockedById(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select b from Basket b where b.customer = :customer and b.id = (
                select o.broadcastRecipient.broadcast.basket.id from MerchantOffer o where o.id = :offerId
            )
            """)
    Optional<Basket> findOwnedBasketForOffer(UUID offerId, User customer);

    boolean existsByCustomerAndStatus(User customer, BasketStatus status);

    Optional<Basket> findByIdAndCustomer(UUID basketId, User customer);

    List<Basket> findAllByCustomerOrderByCreatedAtDesc(User customer);

    List<Basket> findAllByStatusAndExpiresAtBefore(
            BasketStatus status,
            Instant expiresAt
    );
    List<Basket> findByStatusAndBroadcastAtLessThanEqual(
            BasketStatus status,
            Instant broadcastAt
    );
}