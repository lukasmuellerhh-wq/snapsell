ALTER TABLE user_settings
  ADD COLUMN IF NOT EXISTS extension_token    VARCHAR(64),
  ADD COLUMN IF NOT EXISTS extension_draft_item_id UUID REFERENCES items(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS user_settings_extension_token_idx
  ON user_settings (extension_token)
  WHERE extension_token IS NOT NULL;
