-- Vinted integration fields for items
ALTER TABLE items
  ADD COLUMN IF NOT EXISTS brand      TEXT,
  ADD COLUMN IF NOT EXISTS size       TEXT,
  ADD COLUMN IF NOT EXISTS color      TEXT,
  ADD COLUMN IF NOT EXISTS vinted_url TEXT;

-- Vinted credentials and default shipping for user_settings
ALTER TABLE user_settings
  ADD COLUMN IF NOT EXISTS vinted_email               TEXT,
  ADD COLUMN IF NOT EXISTS vinted_password_encrypted  TEXT,
  ADD COLUMN IF NOT EXISTS vinted_iv                  TEXT,
  ADD COLUMN IF NOT EXISTS vinted_default_shipping    TEXT;
