package com.stockup.backend.domain.reservation.service.impl;

import com.stockup.backend.domain.merchantoffer.enums.MerchantOfferItemStatus;
import com.stockup.backend.domain.basket.repository.BasketRepository;
import com.stockup.backend.common.security.CurrentUserService;
import com.stockup.backend.domain.basket.entity.Basket;
import com.stockup.backend.domain.basket.enums.BasketStatus;
import com.stockup.backend.domain.merchant.entity.Merchant;
import com.stockup.backend.domain.merchant.exception.MerchantNotFoundException;
import com.stockup.backend.domain.merchant.repository.MerchantRepository;
import com.stockup.backend.domain.merchant.service.BharosaScoreService;
import com.stockup.backend.domain.merchantoffer.entity.MerchantOffer;
import com.stockup.backend.domain.merchantoffer.enums.MerchantOfferStatus;
import com.stockup.backend.domain.merchantoffer.repository.MerchantOfferRepository;
import com.stockup.backend.domain.notification.entity.enums.NotificationType;
import com.stockup.backend.domain.notification.service.NotificationService;
import com.stockup.backend.domain.reservation.dto.CancelReservationRequest;
import com.stockup.backend.domain.reservation.dto.CompleteReservationRequest;
import com.stockup.backend.domain.reservation.dto.ReservationResponse;
import com.stockup.backend.domain.reservation.entity.Reservation;
import com.stockup.backend.domain.reservation.entity.enums.ReservationStatus;
import com.stockup.backend.domain.reservation.event.EventActor;
import com.stockup.backend.domain.reservation.event.ReservationEventRecorder;
import com.stockup.backend.domain.reservation.event.ReservationEventType;
import com.stockup.backend.domain.reservation.exception.*;
import com.stockup.backend.domain.reservation.mapper.ReservationMapper;
import com.stockup.backend.domain.reservation.otp.ReservationOtpGenerator;
import com.stockup.backend.infrastructure.cache.redis.PickupAttemptLimiter;
import com.stockup.backend.domain.reservation.repository.ReservationRepository;
import com.stockup.backend.domain.reservation.service.ReservationService;
import com.stockup.backend.domain.store.entity.Store;
import com.stockup.backend.domain.user.entity.User;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class ReservationServiceImpl implements ReservationService {

    private final BasketRepository basketRepository;
    private final ReservationRepository reservationRepository;
    private final MerchantOfferRepository merchantOfferRepository;
    private final ReservationMapper reservationMapper;
    private final ReservationOtpGenerator reservationOtpGenerator;
    private final PickupAttemptLimiter pickupAttempts;
    private final CurrentUserService currentUserService;
    private final MerchantRepository merchantRepository;
    private final com.stockup.backend.domain.user.repository.UserRepository userRepository;
    private final NotificationService notificationService;
    private final BharosaScoreService bharosaScoreService;
    private final ReservationEventRecorder eventRecorder;

    @Override
    public ReservationResponse reserveMerchantOffer(UUID merchantOfferId) {

        String customerEmail = currentUserService.getCurrentUserEmail();
        Basket basket = basketRepository.findOwnedBasketForOffer(merchantOfferId, customerEmail)
                .orElseThrow(() -> new MerchantOfferNotFoundException("Merchant offer not found."));

        // A list is reserved at exactly one shop. Guarding only the offer let a
        // customer accept every reply they got, leaving three shopkeepers each
        // holding stock for one basket that only one of them would ever hand
        // over — and the two who lost took the Bharosa hit for it.
        if (basket.getStatus() != BasketStatus.ACTIVE) {
            throw new ReservationAlreadyExistsException(
                    "You've already reserved this list at a shop."
            );
        }
        MerchantOffer merchantOffer = merchantOfferRepository.findForReservation(merchantOfferId)
                .orElseThrow(() -> new MerchantOfferNotFoundException("Merchant offer not found."));
        Store store = merchantOffer.getBroadcastRecipient().getStore();
        Merchant merchant = store.getMerchant();
        if (userRepository.lockActiveAccounts(java.util.List.of(basket.getCustomer().getId(), merchant.getUser().getId())).size() != 2) {
            throw new InvalidReservationStateException("This account is no longer available for reservations.");
        }
        if (!Instant.now().isBefore(basket.getExpiresAt()) || merchantOffer.getStatus() != MerchantOfferStatus.SUBMITTED) {
            throw new InvalidReservationStateException("This offer is no longer open for reservations.");
        }
        if (merchantOffer.getOfferItems().stream().noneMatch(item ->
                item.getStatus() != MerchantOfferItemStatus.NOT_AVAILABLE)) {
            throw new InvalidReservationStateException("This shop has none of the requested items.");
        }

        Reservation reservation = Reservation.create(
                basket,
                merchantOffer,
                basket.getCustomer(),
                merchant,
                store
        );

        reservationRepository.save(reservation);

        // Hold the list and the chosen offer so neither can be promised twice.
        // These transitions existed on the entities but were never invoked,
        // which is why the button stayed live after a successful reservation.
        //
        // The other shops are deliberately left alone until activation: for the
        // next two minutes nothing is settled, and marking them as passed over
        // would be recording a decision the customer can still take back.
        merchantOffer.markReserved();
        basket.reserve();

        eventRecorder.recordReservationStage(
                reservation, ReservationEventType.CUSTOMER_RESERVED, EventActor.CUSTOMER, null);

        // The shop is told at activation, not here. Notifying now would have a
        // shopkeeper pulling stock off shelves during the very window the
        // customer is still free to walk away from — the grace period would
        // cost the one person it was never meant to cost.

        return reservationMapper.toResponse(reservation);
    }

    @Override
    public void activateReservation(UUID reservationId) {

        Reservation reservation = reservationRepository.findLockedById(reservationId)
                .orElseThrow(() -> new ReservationNotFoundException(
                        "Reservation not found."
                ));
        if (reservation.getStatus() != ReservationStatus.PENDING_NOTIFICATION) return;
        String otp = reservationOtpGenerator.generate();
        reservation.activate(otp);

        reservationRepository.save(reservation);

        eventRecorder.recordReservationStage(
                reservation, ReservationEventType.RESERVATION_ACTIVATED, EventActor.SYSTEM, null);

        // The grace window has closed, so the other shops have genuinely been
        // passed over now — and only now is that safe to write down.
        merchantOfferRepository
                .findAllByBroadcastRecipient_Broadcast_Basket(reservation.getBasket())
                .stream()
                .filter(other -> !other.getId().equals(reservation.getMerchantOffer().getId()))
                .filter(other -> other.getStatus() == MerchantOfferStatus.SUBMITTED)
                .forEach(MerchantOffer::markNotSelected);

        notificationService.notify(
                reservation.getMerchant().getUser(),
                NotificationType.RESERVATION_ACTIVATED,
                "Reservation is now active",
                "The reservation is confirmed. Ask the customer for their handover OTP.",
                reservation.getId()
        );

        notificationService.notify(
                reservation.getCustomer(),
                NotificationType.RESERVATION_ACTIVATED,
                "Your reservation is active",
                "Open your reservation to see the pickup code to show the merchant.",
                reservation.getId()
        );
    }

    @Override
    public void expireReservation(UUID reservationId) {

        Reservation reservation = reservationRepository.findLockedById(reservationId)
                .orElseThrow(() -> new ReservationNotFoundException(
                        "Reservation not found."
                ));

        if (reservation.getStatus() != ReservationStatus.ACTIVE) return;
        reservation.expire();

        reservationRepository.save(reservation);

        eventRecorder.recordReservationStage(
                reservation, ReservationEventType.RESERVATION_EXPIRED, EventActor.SYSTEM, null);

        releaseHold(reservation);

        notificationService.notify(
                reservation.getCustomer(),
                NotificationType.RESERVATION_EXPIRED,
                "Reservation expired",
                "Your reservation was not fulfilled in time and has expired.",
                reservation.getId()
        );

        notificationService.notify(
                reservation.getMerchant().getUser(),
                NotificationType.RESERVATION_EXPIRED,
                "Reservation expired",
                "The pickup window ended. You can report what happened from the order.",
                reservation.getId()
        );
    }

    @Override
    public void updatePreparation(UUID id, int minutes) {
        Reservation reservation = reservationRepository.findLockedById(id)
                .orElseThrow(() -> new ReservationNotFoundException("Reservation not found."));
        reservation.validateMerchant(merchantRepository.findByUser(currentUserService.getCurrentUser())
                .orElseThrow(MerchantNotFoundException::new));
        if (minutes == 0 && reservation.getReadyAt() != null) return;
        reservation.updatePreparation(minutes);
        if (minutes == 0) eventRecorder.recordReservationStage(reservation, ReservationEventType.MERCHANT_READY, EventActor.MERCHANT, null);
        notificationService.notify(reservation.getCustomer(), NotificationType.PICKUP_UPDATE,
                minutes == 0 ? "Ready for pickup" : "Pickup estimate updated",
                minutes == 0 ? "Your order is ready to collect." : "Your shop expects to be ready in " + minutes + " minutes.", id);
    }

    @Override
    public void reportMissedPickup(UUID id, Reservation.MissedPickup report) {
        Reservation reservation = reservationRepository.findLockedById(id)
                .orElseThrow(() -> new ReservationNotFoundException("Reservation not found."));
        User user = currentUserService.getCurrentUser();
        boolean customer = reservation.getCustomer().getId().equals(user.getId());
        if (!customer) reservation.validateMerchant(merchantRepository.findByUser(user).orElseThrow(MerchantNotFoundException::new));
        if (reservation.recordMissedPickup(customer, report)) {
            eventRecorder.recordReservationStage(reservation, ReservationEventType.SHOP_FAILURE_CONFIRMED, EventActor.SYSTEM, null);
            bharosaScoreService.adjust(reservation.getMerchant(), BharosaScoreService.MERCHANT_NO_SHOW_DELTA,
                    "Both participants confirmed the shop could not fulfil reservation " + id);
        }
    }

    @Override
    public ReservationResponse completeReservation(
            UUID reservationId,
            CompleteReservationRequest request
    ) {

        Reservation reservation = reservationRepository.findLockedById(reservationId)
                .orElseThrow(() -> new ReservationNotFoundException(
                        "Reservation not found."
                ));

        User currentUser = currentUserService.getCurrentUser();

        Merchant merchant = merchantRepository.findByUser(currentUser)
                .orElseThrow(() -> new MerchantNotFoundException());
        reservation.validateMerchant(merchant);
        if (reservation.getStatus() == ReservationStatus.ACTIVE) pickupAttempts.checkAndRecord(reservationId);

        reservation.complete(request.otp());

        Reservation updatedReservation = reservationRepository.save(reservation);

        eventRecorder.recordReservationStage(
                reservation, ReservationEventType.HANDOVER_COMPLETED, EventActor.MERCHANT, null);

        bharosaScoreService.adjust(
                merchant,
                BharosaScoreService.RESERVATION_COMPLETED_DELTA,
                "Reservation " + reservation.getId() + " completed successfully."
        );

        notificationService.notify(
                reservation.getCustomer(),
                NotificationType.RESERVATION_COMPLETED,
                "Order collected",
                "Your reservation has been completed. Enjoy!",
                reservation.getId()
        );

        return reservationMapper.toResponse(updatedReservation);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<ReservationResponse> getReservations(
            ReservationStatus status,
            Pageable pageable
    ) {

        User currentUser = currentUserService.getCurrentUser();

        Optional<Merchant> merchant =
                merchantRepository.findByUser(currentUser);

        if (merchant.isPresent()) {
            Page<Reservation> reservations = status == null
                    ? reservationRepository.findByMerchant(merchant.get(), pageable)
                    : reservationRepository.findByMerchantAndStatus(
                            merchant.get(), status, pageable);

            return reservations.map(reservationMapper::toResponse);
        }

        Page<Reservation> reservations = status == null
                ? reservationRepository.findByCustomer(currentUser, pageable)
                : reservationRepository.findByCustomerAndStatus(
                        currentUser, status, pageable);

        return reservations.map(reservationMapper::toResponse);
    }

    @Override
    public ReservationResponse getReservation(UUID reservationId){
        Reservation reservation = reservationRepository.findLockedById(reservationId).orElseThrow(
                () -> new ReservationNotFoundException("No reservation under this id")
        );

        User currUser = currentUserService.getCurrentUser();
        Optional<Merchant> merchant = merchantRepository.findByUser(currUser);

        boolean viewingAsCustomer = reservation.getCustomer().getId().equals(currUser.getId());
        if (viewingAsCustomer || merchant.isEmpty()) {
            reservation.validateCustomer(currUser);
        } else {
            reservation.validateMerchant(merchant.get());
        }

        // Activate on read once the grace window has passed, rather than making
        // the customer wait for the next scheduler tick. The scheduler polls
        // once a minute, so the pickup code could arrive up to a minute after
        // the countdown on screen had already hit zero — the app looked broken
        // at exactly the moment it mattered most. The scheduler stays as the
        // backstop for reservations nobody happens to be looking at.
        //
        // Deliberately after the access check: an unauthorised read must not be
        // able to move someone else's reservation along.
        activateIfDue(reservation);

        // Only the person collecting the order gets to see the code for it.
        return reservationMapper.toResponse(reservation, viewingAsCustomer);

    }

    @Override
    public ReservationResponse cancelReservation(
            UUID reservationId,
            CancelReservationRequest request
    ){
        Reservation reservation = reservationRepository.findLockedById(reservationId)
                .orElseThrow(() -> new ReservationNotFoundException("Reservation Not found"));
        User currUser = currentUserService.getCurrentUser();
        Optional<Merchant> merchant = merchantRepository.findByUser(currUser);

        boolean ownReservation = reservation.getCustomer().getId().equals(currUser.getId());

        if (merchant.isPresent() && !ownReservation) {
            reservation.validateMerchant(merchant.get());
            reservation.cancelByMerchant(request.reason());

            eventRecorder.recordReservationStage(
                    reservation, ReservationEventType.MERCHANT_CANCELLED, EventActor.MERCHANT, null);

            releaseHold(reservation);

            bharosaScoreService.adjust(
                    merchant.get(),
                    BharosaScoreService.MERCHANT_CANCELLED_DELTA,
                    "Merchant cancelled reservation " + reservation.getId() + ": " + request.reason()
            );

            notificationService.notify(
                    reservation.getCustomer(),
                    NotificationType.RESERVATION_CANCELLED,
                    "Reservation cancelled by merchant",
                    "The merchant cancelled your reservation: " + request.reason(),
                    reservation.getId()
            );
        }else{
            reservation.validateCustomer(currUser);
            reservation.cancelByCustomer(request.reason());

            eventRecorder.recordReservationStage(
                    reservation, ReservationEventType.CUSTOMER_CANCELLED, EventActor.CUSTOMER, null);

            // Put the list back the way it was. A customer cancellation can only
            // happen before activation, so the shop was never told and the other
            // replies were never touched — undoing the hold leaves the shopper
            // free to choose again instead of stranded with a dead list.
            releaseHold(reservation);

            // Deliberately no merchant notification: they never heard about this
            // reservation, and "cancelled" is a confusing first thing to learn
            // about an order you never knew you had.
        }
        Reservation updatedReservation = reservationRepository.save(reservation);
        return reservationMapper.toResponse(updatedReservation);
    }

    private void releaseHold(Reservation reservation) {
        Basket basket = reservation.getBasket();
        if (basket.getStatus() == BasketStatus.RESERVED) basket.reopen();
        MerchantOffer chosen = reservation.getMerchantOffer();
        if (chosen.getStatus() == MerchantOfferStatus.RESERVED) chosen.unreserve();
        if (basket.getStatus() != BasketStatus.ACTIVE) return;
        if (!Instant.now().isBefore(basket.getExpiresAt())) {
            basket.expire();
            return;
        }
        if (reservation.getStatus() == ReservationStatus.MERCHANT_CANCELLED) {
            if (chosen.getStatus() == MerchantOfferStatus.SUBMITTED) chosen.withdraw();
            merchantOfferRepository.findAllByBroadcastRecipient_Broadcast_Basket(basket).stream()
                    .filter(offer -> offer.getStatus() == MerchantOfferStatus.NOT_SELECTED)
                    .forEach(MerchantOffer::reopen);
        }
    }

    private void activateIfDue(Reservation reservation) {
        if (reservation.getStatus() != ReservationStatus.PENDING_NOTIFICATION) {
            return;
        }
        Instant dueAt = reservation.getCreatedAt().plus(Reservation.ACTIVATION_DELAY);
        if (Instant.now().isBefore(dueAt)) {
            return;
        }

        activateReservation(reservation.getId());
    }
}
