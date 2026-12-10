ALTER TABLE stores ADD COLUMN requests_paused boolean NOT NULL DEFAULT false,
                   ADD COLUMN paused_until timestamptz;
ALTER TABLE reservations ADD COLUMN estimated_ready_at timestamptz,
                         ADD COLUMN ready_at timestamptz,
                         ADD COLUMN customer_report varchar(32),
                         ADD COLUMN merchant_report varchar(32);

UPDATE notifications n SET reference_id = b.basket_id
FROM merchant_offers o JOIN broadcast_recipients r ON r.id = o.broadcast_recipient_id
JOIN broadcasts b ON b.id = r.broadcast_id
WHERE n.type = 'OFFER_SUBMITTED' AND n.reference_id = o.id;

UPDATE notifications n SET reference_id = r.id
FROM broadcasts b JOIN broadcast_recipients r ON r.broadcast_id = b.id
JOIN stores s ON s.id = r.store_id JOIN merchants m ON m.id = s.merchant_id
WHERE n.type = 'BASKET_BROADCASTED' AND n.reference_id = b.basket_id AND n.recipient_id = m.user_id;
