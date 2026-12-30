-- FLIPBID PostgreSQL Schema (Supabase-compatible)
-- Run manually in Supabase SQL Editor OR let server/db.js auto-apply on startup.

CREATE TABLE IF NOT EXISTS buyers (
  id TEXT PRIMARY KEY,
  otp_verified BOOLEAN NOT NULL DEFAULT FALSE,
  completed_deals INTEGER NOT NULL DEFAULT 0,
  total_deals INTEGER NOT NULL DEFAULT 0,
  no_show_strikes INTEGER NOT NULL DEFAULT 0,
  blocked BOOLEAN NOT NULL DEFAULT FALSE,
  phone_masked TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bounties (
  id TEXT PRIMARY KEY,
  buyer_id TEXT NOT NULL REFERENCES buyers(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  max_budget INTEGER NOT NULL,
  location TEXT NOT NULL,
  deadline TEXT NOT NULL,
  must_haves JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'LOCKED', 'EXPIRED')),
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  locked_at BIGINT
);

CREATE INDEX IF NOT EXISTS idx_bounties_status_created ON bounties(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bounties_buyer ON bounties(buyer_id);

CREATE TABLE IF NOT EXISTS offers (
  id TEXT PRIMARY KEY,
  bounty_id TEXT NOT NULL REFERENCES bounties(id) ON DELETE CASCADE,
  vendor_id TEXT NOT NULL,
  vendor_name TEXT NOT NULL,
  vendor_handle TEXT NOT NULL,
  neighborhood TEXT NOT NULL,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 4.8,
  completed_deals INTEGER NOT NULL DEFAULT 0,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  price INTEGER NOT NULL,
  perks JSONB NOT NULL DEFAULT '[]'::jsonb,
  pitch TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'DISMISSED', 'RELEASED'))
);

CREATE INDEX IF NOT EXISTS idx_offers_bounty ON offers(bounty_id, created_at ASC);

CREATE TABLE IF NOT EXISTS deal_passes (
  bounty_id TEXT PRIMARY KEY REFERENCES bounties(id) ON DELETE CASCADE,
  booking_code TEXT UNIQUE NOT NULL,
  bounty_title TEXT NOT NULL,
  category TEXT NOT NULL,
  location TEXT NOT NULL,
  deadline TEXT NOT NULL,
  max_budget INTEGER NOT NULL,
  locked_price INTEGER NOT NULL,
  balance_due INTEGER NOT NULL,
  savings INTEGER NOT NULL,
  offer_id TEXT NOT NULL,
  vendor_id TEXT NOT NULL,
  vendor_name TEXT NOT NULL,
  vendor_handle TEXT NOT NULL,
  neighborhood TEXT NOT NULL,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 4.8,
  completed_deals INTEGER NOT NULL DEFAULT 0,
  perks JSONB NOT NULL DEFAULT '[]'::jsonb,
  pitch TEXT NOT NULL,
  vendor_phone TEXT NOT NULL,
  vendor_email TEXT NOT NULL,
  locked_at BIGINT NOT NULL,
  token_amount INTEGER NOT NULL DEFAULT 49,
  token_status TEXT NOT NULL CHECK (token_status IN ('HELD', 'FORFEITED', 'REFUNDED')),
  token_method TEXT NOT NULL DEFAULT 'UPI',
  token_paid_at BIGINT NOT NULL,
  handshake_expires_at BIGINT NOT NULL,
  handshake_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  handshake_status TEXT NOT NULL CHECK (handshake_status IN ('AWAITING_BUYER', 'CONFIRMED', 'AUTO_CANCELLED', 'NO_SHOW')),
  no_show_reported_at BIGINT,
  cancelled_at BIGINT
);

CREATE TABLE IF NOT EXISTS handshake_messages (
  id TEXT PRIMARY KEY,
  bounty_id TEXT NOT NULL REFERENCES bounties(id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK (sender IN ('buyer', 'vendor', 'system')),
  text TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_handshake_messages_bounty ON handshake_messages(bounty_id, created_at ASC);
