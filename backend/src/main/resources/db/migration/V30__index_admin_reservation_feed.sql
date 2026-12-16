CREATE INDEX idx_reservation_events_admin_feed
    ON reservation_events (occurred_at DESC, id DESC)
    WHERE reservation_id IS NOT NULL;
