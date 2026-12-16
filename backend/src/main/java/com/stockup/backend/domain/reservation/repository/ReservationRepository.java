package com.stockup.backend.domain.reservation.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import com.stockup.backend.domain.merchant.entity.Merchant;
import com.stockup.backend.domain.reservation.entity.Reservation;
import com.stockup.backend.domain.reservation.entity.enums.ReservationStatus;
import com.stockup.backend.domain.user.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ReservationRepository extends JpaRepository<Reservation, UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Reservation> findLockedById(UUID id);

    boolean existsByCustomerAndStatusIn(User customer, List<ReservationStatus> statuses);

    boolean existsByMerchantAndStatusIn(Merchant merchant, List<ReservationStatus> statuses);

    List<Reservation> findByStatusAndCreatedAtBefore(ReservationStatus status, Instant createdBefore);

    List<Reservation> findAllByStatusAndActiveAtBefore(ReservationStatus status, Instant activeBefore);

    Page<Reservation> findByMerchantAndStatus(
            Merchant merchant,
            ReservationStatus status,
            Pageable pageable
    );

    Page<Reservation> findByCustomerAndStatus(
            User customer,
            ReservationStatus status,
            Pageable pageable
    );

    /** Every reservation on this side of the marketplace — the "All" filter. */
    Page<Reservation> findByMerchant(Merchant merchant, Pageable pageable);

    Page<Reservation> findByCustomer(User customer, Pageable pageable);

    Page<Reservation> findAllByStatus(
            ReservationStatus status,
            Pageable pageable
    );

    /**
     * How many orders this shopper has actually collected from this shop.
     *
     * The basis of relationship pricing: the shopkeeper sees who is a regular
     * at HIS counter and decides for himself what to charge them. Counts
     * completed handovers only, so it can't be farmed by placing orders.
     */
    int countByCustomerAndStoreAndStatus(
            com.stockup.backend.domain.user.entity.User customer,
            com.stockup.backend.domain.store.entity.Store store,
            com.stockup.backend.domain.reservation.entity.enums.ReservationStatus status);
}
