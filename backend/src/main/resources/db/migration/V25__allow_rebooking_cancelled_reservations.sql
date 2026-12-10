ALTER TABLE reservations DROP CONSTRAINT uk_reservation_basket,
                         DROP CONSTRAINT uk_reservation_merchant_offer;

CREATE UNIQUE INDEX uk_reservation_outstanding_basket ON reservations (basket_id)
    WHERE status IN ('PENDING_NOTIFICATION', 'ACTIVE', 'COMPLETED');

CREATE UNIQUE INDEX uk_reservation_outstanding_offer ON reservations (merchant_offer_id)
    WHERE status IN ('PENDING_NOTIFICATION', 'ACTIVE', 'COMPLETED');
