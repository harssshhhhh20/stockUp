package com.stockup.backend.domain.basket.repository;

import org.springframework.data.jpa.repository.Query;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import com.stockup.backend.domain.basket.entity.Basket;
import com.stockup.backend.domain.basket.enums.BasketStatus;
import com.stockup.backend.domain.user.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface BasketRepository extends JpaRepository<Basket, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Basket> findLockedById(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select b from Basket b where b.customer.id = (
                select u.id from User u where u.email = :customerEmail
            ) and b.id = (
                select o.broadcastRecipient.broadcast.basket.id from MerchantOffer o where o.id = :offerId
            )
            """)
    Optional<Basket> findOwnedBasketForOffer(UUID offerId, String customerEmail);

    boolean existsByCustomerAndStatus(User customer, BasketStatus status);

    Optional<Basket> findByIdAndCustomer(UUID basketId, User customer);

    List<Basket> findAllByCustomerOrderByCreatedAtDesc(User customer);

    List<Basket> findAllByStatusAndExpiresAtBefore(
            BasketStatus status,
            Instant expiresAt
    );
    @Query("""
            select b.id from Basket b
            where b.status = com.stockup.backend.domain.basket.enums.BasketStatus.PENDING_BROADCAST
              and b.broadcastAt <= :due
              and (:includeRetries = true or b.id not in :deferred)
            order by b.broadcastAt, b.id
            """)
    List<UUID> findDueBroadcastIds(Instant due, boolean includeRetries, Collection<UUID> deferred, Pageable limit);
}
