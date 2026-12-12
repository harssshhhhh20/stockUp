CREATE TABLE push_notification_outbox (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
    push_token_id UUID NOT NULL REFERENCES push_tokens(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    published_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    UNIQUE (notification_id, push_token_id)
);

CREATE INDEX push_notification_outbox_pending
    ON push_notification_outbox (created_at, id)
    WHERE published_at IS NULL;
