-- Add shipping column to items table
-- Values: 'shipping' (Versand möglich), 'pickup' (Nur Abholung), 'both'
ALTER TABLE items
  ADD COLUMN IF NOT EXISTS shipping TEXT NOT NULL DEFAULT 'shipping'
    CHECK (shipping IN ('shipping', 'pickup', 'both'));
