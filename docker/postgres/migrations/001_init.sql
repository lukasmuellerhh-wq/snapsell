-- SnapSell initial schema
-- Runs automatically when the postgres container starts for the first time

CREATE TABLE IF NOT EXISTS users (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT        NOT NULL UNIQUE,
  password_hash TEXT        NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id                UUID        PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  postcode               TEXT,
  city                   TEXT,
  ka_email               TEXT,
  ka_password_encrypted  TEXT,
  ka_iv                  TEXT,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS items (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         TEXT        NOT NULL DEFAULT '',
  description   TEXT        NOT NULL DEFAULT '',
  category      TEXT        NOT NULL DEFAULT '',
  condition     TEXT        NOT NULL DEFAULT 'good'
                            CHECK (condition IN ('new','like-new','good','fair','poor')),
  tags          TEXT[]      NOT NULL DEFAULT '{}',
  price         NUMERIC(10,2),
  currency      TEXT        NOT NULL DEFAULT 'EUR',
  status        TEXT        NOT NULL DEFAULT 'draft'
                            CHECK (status IN ('draft','published','sold')),
  photo_keys    TEXT[]      NOT NULL DEFAULT '{}',
  published_url TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_items_user_id   ON items(user_id);
CREATE INDEX IF NOT EXISTS idx_items_status    ON items(status);
CREATE INDEX IF NOT EXISTS idx_items_created_at ON items(created_at DESC);
