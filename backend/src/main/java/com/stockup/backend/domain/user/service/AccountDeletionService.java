package com.stockup.backend.domain.user.service;

import com.stockup.backend.common.exceptions.model.ConflictException;
import com.stockup.backend.domain.admin.exception.UserNotFoundException;
import com.stockup.backend.domain.merchant.repository.MerchantRepository;
import com.stockup.backend.domain.reservation.entity.enums.ReservationStatus;
import com.stockup.backend.domain.reservation.repository.ReservationRepository;
import com.stockup.backend.domain.store.entity.Store;
import com.stockup.backend.domain.store.repository.StoreRepository;
import com.stockup.backend.domain.user.entity.enums.AccountStatus;
import com.stockup.backend.domain.user.repository.UserRepository;
import com.stockup.backend.infrastructure.notification.push.PushTokenRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AccountDeletionService {
    private static final List<ReservationStatus> OPEN_RESERVATIONS =
            List.of(ReservationStatus.ACTIVE, ReservationStatus.PENDING_NOTIFICATION);

    private final UserRepository users;
    private final MerchantRepository merchants;
    private final StoreRepository stores;
    private final ReservationRepository reservations;
    private final PushTokenRepository pushTokens;

    @Transactional
    public void delete(UUID id) {
        var user = users.findLockedById(id)
                .orElseThrow(() -> new UserNotFoundException("User not found."));
        if (user.getAccountStatus() == AccountStatus.DEACTIVATED) return;

        var merchant = merchants.findByUser(user);
        if (reservations.existsByCustomerAndStatusIn(user, OPEN_RESERVATIONS)
                || merchant.filter(shop -> reservations.existsByMerchantAndStatusIn(shop, OPEN_RESERVATIONS)).isPresent()) {
            throw new ConflictException("Resolve active or pending pickups before deleting this account.");
        }
        merchant.flatMap(stores::findByMerchant)
                .ifPresent(store -> store.setAvailability(Store.Availability.PAUSE_UNTIL_REOPENED));
        pushTokens.removeByUserId(id);
        // Keep the account ID as a reference for historical commerce records.
        user.deleteProfile();
    }
}
