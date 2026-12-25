-- ============================================================================
-- KORE BASE PLATFORM — CANONICAL POSTGRESQL SCHEMA (v2.1 Wave 1)
-- Default Relational Database Engine: PostgreSQL 16+
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 0. AUTOMATIC SQL MIGRATION REGISTRY & STATE SNAPSHOT
CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) PRIMARY KEY,
  checksum VARCHAR(64) NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kore_state_snapshots (
  id VARCHAR(32) PRIMARY KEY DEFAULT 'primary',
  payload JSONB NOT NULL,
  version BIGINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE kore_state_snapshots
  ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;

-- 1. USERS TABLE (RBAC, TOTP 2FA, OAuth PKCE Account Linking, Email Verification, Avatar)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'client' CHECK (role IN ('admin', 'client')),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  locale VARCHAR(10) NOT NULL DEFAULT 'pt-BR' CHECK (locale IN ('pt-BR', 'es', 'en')),
  department VARCHAR(120) NOT NULL DEFAULT 'General',
  token_version INTEGER NOT NULL DEFAULT 0,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  two_factor_secret_enc TEXT,
  two_factor_backup_hashes JSONB NOT NULL DEFAULT '[]'::jsonb,
  two_factor_last_step BIGINT,
  oauth_providers JSONB NOT NULL DEFAULT '[]'::jsonb,
  avatar_url TEXT,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);

-- 2. PASSWORD RESETS & ONE-TIME AUTH TOKENS (Password Reset, Email Verification, Magic Link)
CREATE TABLE IF NOT EXISTS password_resets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  purpose VARCHAR(32) NOT NULL DEFAULT 'password_reset'
    CHECK (purpose IN ('password_reset', 'email_verification', 'magic_link')),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_resets_token_hash ON password_resets (token_hash);

-- 3. OBJECT STORAGE METADATA (S3 / Cloudflare R2 / Local Fallback)
CREATE TABLE IF NOT EXISTS storage_objects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  owner_email VARCHAR(255) NOT NULL,
  scope VARCHAR(24) NOT NULL DEFAULT 'attachment' CHECK (scope IN ('avatar', 'attachment')),
  original_name VARCHAR(255) NOT NULL,
  storage_key VARCHAR(255) NOT NULL UNIQUE,
  mime_type VARCHAR(120) NOT NULL,
  size_bytes INTEGER NOT NULL,
  driver VARCHAR(16) NOT NULL CHECK (driver IN ('local', 's3')),
  public_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_storage_objects_owner ON storage_objects (owner_id);

-- 4. DYNAMIC SITE SETTINGS & FEATURE FLAGS (Singleton Row id = 'global')
CREATE TABLE IF NOT EXISTS site_settings (
  id VARCHAR(32) PRIMARY KEY DEFAULT 'global',
  flags JSONB NOT NULL DEFAULT '{"registrationEnabled":true,"socialLoginEnabled":true,"magicLinkEnabled":true,"requireAdminMfa":false,"maintenanceMode":false}'::jsonb,
  announcement_banner VARCHAR(280) NOT NULL DEFAULT '',
  public_headline_pt VARCHAR(200) NOT NULL DEFAULT '',
  public_headline_es VARCHAR(200) NOT NULL DEFAULT '',
  public_headline_en VARCHAR(200) NOT NULL DEFAULT '',
  support_email VARCHAR(160) NOT NULL DEFAULT 'support@kore.dev',
  updated_by VARCHAR(255) NOT NULL DEFAULT 'system',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. AUDIT LOGS TABLE (Immutable System Trail)
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_email VARCHAR(255) NOT NULL,
  actor_role VARCHAR(32) NOT NULL,
  action VARCHAR(120) NOT NULL,
  category VARCHAR(32) NOT NULL,
  resource VARCHAR(255) NOT NULL,
  status VARCHAR(16) NOT NULL CHECK (status IN ('success', 'warning', 'error')),
  ip_address VARCHAR(64) NOT NULL,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_category ON audit_logs (category);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_email ON audit_logs (actor_email);

-- 6. DAILY TELEMETRY METRICS TABLE (Dashboard Time-Series)
CREATE TABLE IF NOT EXISTS metrics_daily (
  metric_date DATE PRIMARY KEY,
  users_count INTEGER NOT NULL DEFAULT 0,
  logins_count INTEGER NOT NULL DEFAULT 0,
  actions_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. DEVICE SESSIONS & ROTATING REFRESH TOKENS
CREATE TABLE IF NOT EXISTS user_sessions (
  id VARCHAR(48) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash VARCHAR(64) NOT NULL UNIQUE,
  previous_refresh_hash VARCHAR(64),
  device_label VARCHAR(120) NOT NULL,
  user_agent VARCHAR(280) NOT NULL,
  ip_address VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions (user_id);

-- 8. MULTI-TENANT ORGANIZATIONS, MEMBERS & INVITATIONS
CREATE TABLE IF NOT EXISTS organizations (
  id VARCHAR(48) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  plan VARCHAR(24) NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'enterprise')),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organization_members (
  organization_id VARCHAR(48) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(24) NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member', 'seller')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, user_id)
);

CREATE TABLE IF NOT EXISTS organization_invites (
  id VARCHAR(48) PRIMARY KEY,
  organization_id VARCHAR(48) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  role VARCHAR(24) NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member', 'seller')),
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  invited_by_email VARCHAR(255) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. SCOPED MACHINE / INTEGRATION API KEYS (kb_live_...)
CREATE TABLE IF NOT EXISTS api_keys (
  id VARCHAR(48) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  key_prefix VARCHAR(28) NOT NULL,
  key_hash VARCHAR(64) NOT NULL UNIQUE,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  owner_email VARCHAR(255) NOT NULL,
  organization_id VARCHAR(48) REFERENCES organizations(id) ON DELETE CASCADE,
  scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
  expires_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_keys_owner ON api_keys (owner_id);

-- ============================================================================
-- CRM ALTO NIVEL — MULTI-TENANT FOUNDATION SCHEMA (SPRINT 01)
-- Strict Agency -> Sub-Account (Location) Isolation
-- ============================================================================

CREATE TABLE IF NOT EXISTS agencies (
  id VARCHAR(48) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  owner_user_id VARCHAR(64) NOT NULL,
  logo_url TEXT,
  white_label_domain VARCHAR(255),
  api_domain VARCHAR(255),
  custom_css TEXT NOT NULL DEFAULT '',
  custom_js TEXT NOT NULL DEFAULT '',
  plan_tier VARCHAR(32) NOT NULL DEFAULT 'saas_pro_497'
    CHECK (plan_tier IN ('starter_97', 'unlimited_297', 'saas_pro_497')),
  stripe_connect_encrypted TEXT,
  reselling_config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  compliance_flags_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  desktop_app_config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  mobile_app_config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agency_members (
  id VARCHAR(48) PRIMARY KEY,
  agency_id VARCHAR(48) NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  user_id VARCHAR(64) NOT NULL,
  role VARCHAR(24) NOT NULL DEFAULT 'agency_user'
    CHECK (role IN ('agency_owner', 'agency_admin', 'agency_user')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (agency_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_agency_members_user ON agency_members (user_id);

CREATE TABLE IF NOT EXISTS locations (
  id VARCHAR(48) PRIMARY KEY,
  agency_id VARCHAR(48) NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  friendly_name VARCHAR(180) NOT NULL,
  legal_name VARCHAR(200) NOT NULL DEFAULT '',
  email VARCHAR(255) NOT NULL DEFAULT '',
  phone VARCHAR(64) NOT NULL DEFAULT '',
  website VARCHAR(255) NOT NULL DEFAULT '',
  niche VARCHAR(160) NOT NULL DEFAULT '',
  currency VARCHAR(8) NOT NULL DEFAULT 'USD',
  timezone VARCHAR(64) NOT NULL DEFAULT 'America/Sao_Paulo',
  platform_locale VARCHAR(10) NOT NULL DEFAULT 'pt-BR'
    CHECK (platform_locale IN ('pt-BR', 'es', 'en')),
  outbound_locale VARCHAR(10) NOT NULL DEFAULT 'pt-BR'
    CHECK (outbound_locale IN ('pt-BR', 'es', 'en')),
  logo_url TEXT,
  address_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  authorized_rep_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  general_flags_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  call_voicemail_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  missed_call_textback_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  turbo_static_site_id VARCHAR(80),
  status VARCHAR(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'deleted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_locations_agency_status ON locations (agency_id, status);

CREATE TABLE IF NOT EXISTS location_members (
  id VARCHAR(48) PRIMARY KEY,
  location_id VARCHAR(48) NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  user_id VARCHAR(64) NOT NULL,
  role VARCHAR(24) NOT NULL DEFAULT 'ACCOUNT_USER'
    CHECK (role IN ('ACCOUNT_ADMIN', 'ACCOUNT_USER')),
  permissions_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  only_assigned_data BOOLEAN NOT NULL DEFAULT FALSE,
  extension VARCHAR(24),
  working_hours_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  email_signature TEXT NOT NULL DEFAULT '',
  is_default_location BOOLEAN NOT NULL DEFAULT FALSE,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (location_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_location_members_user ON location_members (user_id);

CREATE TABLE IF NOT EXISTS wallets (
  id VARCHAR(48) PRIMARY KEY,
  agency_id VARCHAR(48) NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  location_id VARCHAR(48) REFERENCES locations(id) ON DELETE CASCADE,
  balance_cents INTEGER NOT NULL DEFAULT 0,
  currency VARCHAR(8) NOT NULL DEFAULT 'USD',
  auto_recharge_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  auto_recharge_threshold_cents INTEGER NOT NULL DEFAULT 1000,
  auto_recharge_amount_cents INTEGER NOT NULL DEFAULT 2500,
  ai_spending_limit_cents INTEGER NOT NULL DEFAULT 15000,
  ai_spent_month_cents INTEGER NOT NULL DEFAULT 0,
  ai_plan VARCHAR(24) NOT NULL DEFAULT 'pay_per_use'
    CHECK (ai_plan IN ('pay_per_use', 'unlimited')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallets_agency_location ON wallets (agency_id, location_id);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id VARCHAR(48) PRIMARY KEY,
  wallet_id VARCHAR(48) NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
  agency_id VARCHAR(48) NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  location_id VARCHAR(48) REFERENCES locations(id) ON DELETE CASCADE,
  type VARCHAR(32) NOT NULL CHECK (
    type IN (
      'welcome_credit',
      'quick_win_bonus',
      'onboarding_call_bonus',
      'trial_skip_bonus',
      'topup',
      'sms_usage',
      'voice_usage',
      'email_usage',
      'ai_usage',
      'workflow_pro',
      'refund'
    )
  ),
  amount_cents INTEGER NOT NULL,
  markup_cents INTEGER NOT NULL DEFAULT 0,
  description VARCHAR(240) NOT NULL DEFAULT '',
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_tx_wallet_created ON wallet_transactions (wallet_id, created_at DESC);

CREATE TABLE IF NOT EXISTS location_onboarding_states (
  location_id VARCHAR(48) PRIMARY KEY REFERENCES locations(id) ON DELETE CASCADE,
  answers_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  provisioned_assets_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  quick_wins_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS snapshots (
  id VARCHAR(48) PRIMARY KEY,
  agency_id VARCHAR(48) NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  name VARCHAR(180) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  category VARCHAR(80) NOT NULL DEFAULT 'general',
  assets_manifest_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  turbo_static_manifest_json JSONB,
  checksum_sha256 VARCHAR(64) NOT NULL,
  share_token_hash VARCHAR(64),
  created_by_user_id VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_snapshots_agency ON snapshots (agency_id, created_at DESC);

CREATE TABLE IF NOT EXISTS snapshot_deployments (
  id VARCHAR(48) PRIMARY KEY,
  snapshot_id VARCHAR(48) NOT NULL REFERENCES snapshots(id) ON DELETE CASCADE,
  agency_id VARCHAR(48) NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  target_location_id VARCHAR(48) NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  deployed_by_user_id VARCHAR(64) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'completed', 'failed')),
  summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_snapshot_deployments_loc ON snapshot_deployments (target_location_id, created_at DESC);

CREATE TABLE IF NOT EXISTS turbo_static_webhook_events (
  event_id VARCHAR(120) PRIMARY KEY,
  event_type VARCHAR(64) NOT NULL,
  site_id VARCHAR(80) NOT NULL,
  location_id VARCHAR(80) NOT NULL,
  signature VARCHAR(160) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'received'
    CHECK (status IN ('received', 'queued', 'processed', 'failed')),
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_turbo_events_location ON turbo_static_webhook_events (location_id, received_at DESC);

-- ============================================================================
-- UNIFIED CRM MODULE STATE (QA-08 — S04 through S12 PostgreSQL Persistence)
-- Automatic migration from env.DATA_DIR/*.json on first boot when PG is active
-- ============================================================================

CREATE TABLE IF NOT EXISTS crm_module_state (
  store_key VARCHAR(48) PRIMARY KEY,
  payload JSONB NOT NULL,
  byte_size INTEGER NOT NULL DEFAULT 0,
  source VARCHAR(32) NOT NULL DEFAULT 'postgres'
    CHECK (source IN ('postgres', 'migrated_from_json', 'seeded')),
  schema_version VARCHAR(32) NOT NULL DEFAULT 'v2.2',
  version BIGINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE crm_module_state
  ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_crm_module_state_updated ON crm_module_state (updated_at DESC);
