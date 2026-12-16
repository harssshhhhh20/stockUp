ALTER TABLE merchants ADD COLUMN bharosa_adjustment INTEGER NOT NULL DEFAULT 0;

CREATE TABLE admin_bharosa_adjustments (
    id UUID PRIMARY KEY,
    merchant_id UUID NOT NULL REFERENCES merchants(id),
    admin_user_id UUID NOT NULL REFERENCES users(id),
    requested_delta INTEGER NOT NULL,
    previous_score INTEGER NOT NULL,
    new_score INTEGER NOT NULL,
    reason VARCHAR(240) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_admin_bharosa_merchant_time
    ON admin_bharosa_adjustments (merchant_id, created_at DESC);
