-- Add price_type column to items table
-- Values: 'VB' (Verhandlungsbasis/negotiable), 'Festpreis' (fixed), 'Zu verschenken' (free)
ALTER TABLE items
  ADD COLUMN IF NOT EXISTS price_type TEXT NOT NULL DEFAULT 'VB'
    CHECK (price_type IN ('VB', 'Festpreis', 'Zu verschenken'));
