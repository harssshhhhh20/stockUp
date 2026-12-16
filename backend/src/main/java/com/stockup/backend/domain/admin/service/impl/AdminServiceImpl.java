package com.stockup.backend.domain.admin.service.impl;

import com.stockup.backend.domain.admin.dto.AdjustBharosaScoreRequest;
import com.stockup.backend.domain.admin.dto.MerchantSummaryResponse;
import com.stockup.backend.domain.admin.dto.StoreSummaryResponse;
import com.stockup.backend.domain.admin.exception.UserNotFoundException;
import com.stockup.backend.domain.admin.service.AdminService;
import com.stockup.backend.domain.merchant.entity.Merchant;
import com.stockup.backend.domain.merchant.exception.MerchantNotFoundException;
import com.stockup.backend.domain.merchant.repository.MerchantRepository;
import com.stockup.backend.domain.bharosa.BharosaEngine;
import com.stockup.backend.common.security.CurrentUserService;
import com.stockup.backend.common.exceptions.model.BadRequestException;
import org.springframework.jdbc.core.simple.JdbcClient;
import com.stockup.backend.domain.reservation.dto.ReservationResponse;
import com.stockup.backend.domain.reservation.entity.enums.ReservationStatus;
import com.stockup.backend.domain.reservation.mapper.ReservationMapper;
import com.stockup.backend.domain.reservation.repository.ReservationRepository;
import com.stockup.backend.domain.store.entity.Store;
import com.stockup.backend.domain.store.repository.StoreRepository;
import com.stockup.backend.domain.user.entity.User;
import com.stockup.backend.domain.user.entity.enums.AccountStatus;
import com.stockup.backend.domain.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class AdminServiceImpl implements AdminService {

    private final MerchantRepository merchantRepository;
    private final StoreRepository storeRepository;
    private final ReservationRepository reservationRepository;
    private final ReservationMapper reservationMapper;
    private final UserRepository userRepository;
    private final BharosaEngine bharosaEngine;
    private final CurrentUserService currentUserService;
    private final JdbcClient jdbc;

    @Override
    @Transactional(readOnly = true)
    public Page<MerchantSummaryResponse> getMerchants(Pageable pageable) {
        return merchantRepository.findAll(pageable)
                .map(merchant -> new MerchantSummaryResponse(
                        merchant.getId(),
                        merchant.getUser().getEmail(),
                        merchant.getBharosaScore(),
                        merchant.getCreatedAt()
                ));
    }

    @Override
    @Transactional(readOnly = true)
    public Page<StoreSummaryResponse> getStores(Pageable pageable) {
        return storeRepository.findAll(pageable)
                .map(store -> new StoreSummaryResponse(
                        store.getId(),
                        store.getName(),
                        store.getBusinessType(),
                        store.getMerchant().getUser().getEmail(),
                        store.getCity()
                ));
    }

    @Override
    @Transactional(readOnly = true)
    public Page<ReservationResponse> getReservations(ReservationStatus status, Pageable pageable) {

        ReservationStatus effectiveStatus =
                status == null ? ReservationStatus.ACTIVE : status;

        return reservationRepository
                .findAllByStatus(effectiveStatus, pageable)
                .map(reservationMapper::toResponse);
    }

    @Override
    public void adjustBharosaScore(UUID merchantId, AdjustBharosaScoreRequest request) {

        if (request.delta() == 0) throw new BadRequestException("Score change must be non-zero.");
        int base = bharosaEngine.scoreFor(merchantId);
        int changed = jdbc.sql("""
                WITH target AS (
                    SELECT m.id, greatest(0, least(100, :base + m.bharosa_adjustment)) AS previous
                    FROM merchants m JOIN users u ON u.id = m.user_id
                    WHERE m.id = :merchantId AND u.account_status <> 'DEACTIVATED'
                    FOR UPDATE OF m
                ), adjusted AS (
                    UPDATE merchants m
                    SET bharosa_score = greatest(0, least(100, target.previous + :delta)),
                        bharosa_adjustment = greatest(0, least(100, target.previous + :delta)) - :base,
                        updated_at = now()
                    FROM target WHERE m.id = target.id
                    RETURNING m.id, target.previous, m.bharosa_score
                )
                INSERT INTO admin_bharosa_adjustments
                    (id, merchant_id, admin_user_id, requested_delta, previous_score, new_score, reason)
                SELECT :id, id, :actor, :delta, previous, bharosa_score, :reason FROM adjusted
                """)
                .param("base", base)
                .param("delta", request.delta())
                .param("merchantId", merchantId)
                .param("id", UUID.randomUUID())
                .param("actor", currentUserService.getCurrentUser().getId())
                .param("reason", request.reason().strip())
                .update();
        if (changed == 0) throw new MerchantNotFoundException();
    }

    @Override
    public void suspendUser(UUID userId) {

        User user = userRepository.findLockedById(userId)
                .filter(account -> account.getAccountStatus() != AccountStatus.DEACTIVATED)
                .orElseThrow(() -> new UserNotFoundException("User not found."));

        user.suspend();

        userRepository.save(user);
    }
}
