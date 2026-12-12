CREATE INDEX idx_baskets_due_broadcast
    ON baskets (broadcast_at, id)
    WHERE status = 'PENDING_BROADCAST';
