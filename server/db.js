import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCHEMA_PATH = path.resolve(__dirname, '..', 'supabase', 'schema.sql');

let pool = null;

function shouldUseSsl(connectionString) {
  if (!connectionString) return false;
  if (process.env.DATABASE_SSL === 'false') return false;
  if (process.env.DATABASE_SSL === 'true') return true;
  try {
    const parsed = new URL(connectionString);
    return !['localhost', '127.0.0.1', '::1'].includes(parsed.hostname);
  } catch {
    return true;
  }
}

export function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
}

export function getPool() {
  if (!isDatabaseConfigured()) return null;
  if (!pool) {
    const connectionString = process.env.DATABASE_URL.trim();
    pool = new Pool({
      connectionString,
      ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: false } : false,
      max: Number(process.env.PG_POOL_MAX || 10),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
    pool.on('error', (err) => {
      console.error('[FLIPBID DB] Unexpected pool error:', err.message);
    });
  }
  return pool;
}

export async function initDatabaseSchema() {
  const db = getPool();
  if (!db) return false;
  const sql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  await db.query(sql);
  return true;
}

export async function closeDatabase() {
  if (pool) {
    const current = pool;
    pool = null;
    await current.end();
  }
}

export async function upsertBuyer(buyer) {
  const db = getPool();
  if (!db || !buyer) return;
  await db.query(
    `INSERT INTO buyers (id, otp_verified, completed_deals, total_deals, no_show_strikes, blocked, phone_masked, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
     ON CONFLICT (id) DO UPDATE SET
       otp_verified = EXCLUDED.otp_verified,
       completed_deals = EXCLUDED.completed_deals,
       total_deals = EXCLUDED.total_deals,
       no_show_strikes = EXCLUDED.no_show_strikes,
       blocked = EXCLUDED.blocked,
       phone_masked = EXCLUDED.phone_masked,
       updated_at = NOW()`,
    [
      buyer.id,
      Boolean(buyer.otpVerified),
      Number(buyer.completedDeals || 0),
      Number(buyer.totalDeals || 0),
      Number(buyer.noShowStrikes || 0),
      Boolean(buyer.blocked),
      buyer.phoneMasked || null,
    ]
  );
}

export async function upsertBounty(bounty) {
  const db = getPool();
  if (!db || !bounty) return;
  await db.query(
    `INSERT INTO bounties (id, buyer_id, prompt, title, category, max_budget, location, deadline, must_haves, status, created_at, expires_at, locked_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13)
     ON CONFLICT (id) DO UPDATE SET
       status = EXCLUDED.status,
       locked_at = EXCLUDED.locked_at,
       expires_at = EXCLUDED.expires_at,
       must_haves = EXCLUDED.must_haves`,
    [
      bounty.id,
      bounty.buyerId,
      bounty.prompt || bounty.title,
      bounty.title,
      bounty.category,
      Number(bounty.maxBudget),
      bounty.location,
      bounty.deadline,
      JSON.stringify(bounty.mustHaves || []),
      bounty.status,
      Number(bounty.createdAt),
      Number(bounty.expiresAt),
      bounty.lockedAt != null ? Number(bounty.lockedAt) : null,
    ]
  );
}

export async function upsertOffer(offer) {
  const db = getPool();
  if (!db || !offer) return;
  await db.query(
    `INSERT INTO offers (id, bounty_id, vendor_id, vendor_name, vendor_handle, neighborhood, rating, completed_deals, phone, email, price, perks, pitch, created_at, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14, $15)
     ON CONFLICT (id) DO UPDATE SET
       status = EXCLUDED.status`,
    [
      offer.id,
      offer.bountyId,
      offer.vendorId,
      offer.vendorName,
      offer.vendorHandle,
      offer.neighborhood,
      Number(offer.rating || 4.8),
      Number(offer.completedDeals || 0),
      offer.phone,
      offer.email,
      Number(offer.price),
      JSON.stringify(offer.perks || []),
      offer.pitch,
      Number(offer.createdAt),
      offer.status,
    ]
  );
}

export async function upsertDealPass(dp) {
  const db = getPool();
  if (!db || !dp) return;
  await db.query(
    `INSERT INTO deal_passes (
       bounty_id, booking_code, bounty_title, category, location, deadline,
       max_budget, locked_price, balance_due, savings, offer_id, vendor_id,
       vendor_name, vendor_handle, neighborhood, rating, completed_deals,
       perks, pitch, vendor_phone, vendor_email, locked_at,
       token_amount, token_status, token_method, token_paid_at,
       handshake_expires_at, handshake_confirmed, handshake_status,
       no_show_reported_at, cancelled_at
     )
     VALUES (
       $1, $2, $3, $4, $5, $6,
       $7, $8, $9, $10, $11, $12,
       $13, $14, $15, $16, $17,
       $18::jsonb, $19, $20, $21, $22,
       $23, $24, $25, $26,
       $27, $28, $29,
       $30, $31
     )
     ON CONFLICT (bounty_id) DO UPDATE SET
       token_status = EXCLUDED.token_status,
       handshake_confirmed = EXCLUDED.handshake_confirmed,
       handshake_status = EXCLUDED.handshake_status,
       no_show_reported_at = EXCLUDED.no_show_reported_at,
       cancelled_at = EXCLUDED.cancelled_at`,
    [
      dp.bountyId,
      dp.bookingCode,
      dp.bountyTitle,
      dp.category,
      dp.location,
      dp.deadline,
      Number(dp.maxBudget),
      Number(dp.lockedPrice),
      Number(dp.balanceDue),
      Number(dp.savings),
      dp.offerId,
      dp.vendorId,
      dp.vendorName,
      dp.vendorHandle,
      dp.neighborhood,
      Number(dp.rating || 4.8),
      Number(dp.completedDeals || 0),
      JSON.stringify(dp.perks || []),
      dp.pitch,
      dp.vendorPhone,
      dp.vendorEmail,
      Number(dp.lockedAt),
      Number(dp.token?.amount ?? 49),
      dp.token?.status || 'HELD',
      dp.token?.method || 'UPI',
      Number(dp.token?.paidAt ?? dp.lockedAt),
      Number(dp.handshakeExpiresAt),
      Boolean(dp.handshakeConfirmed),
      dp.handshakeStatus,
      dp.noShowReportedAt != null ? Number(dp.noShowReportedAt) : null,
      dp.cancelledAt != null ? Number(dp.cancelledAt) : null,
    ]
  );
}

export async function insertHandshakeMessage(bountyId, msg) {
  const db = getPool();
  if (!db || !msg) return;
  await db.query(
    `INSERT INTO handshake_messages (id, bounty_id, sender, text, created_at)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (id) DO NOTHING`,
    [msg.id, bountyId, msg.sender, msg.text, Number(msg.createdAt)]
  );
}

export async function clearAllTables() {
  const db = getPool();
  if (!db) return;
  await db.query('TRUNCATE TABLE handshake_messages, deal_passes, offers, bounties, buyers CASCADE');
}

export async function loadAllStateFromDb() {
  const db = getPool();
  if (!db) return null;

  const [buyersRes, bountiesRes, offersRes, dealPassesRes, messagesRes] = await Promise.all([
    db.query('SELECT * FROM buyers'),
    db.query('SELECT * FROM bounties ORDER BY created_at DESC'),
    db.query('SELECT * FROM offers ORDER BY created_at ASC'),
    db.query('SELECT * FROM deal_passes'),
    db.query('SELECT * FROM handshake_messages ORDER BY created_at ASC'),
  ]);

  const buyers = buyersRes.rows.map((r) => ({
    id: r.id,
    otpVerified: Boolean(r.otp_verified),
    completedDeals: Number(r.completed_deals),
    totalDeals: Number(r.total_deals),
    noShowStrikes: Number(r.no_show_strikes),
    blocked: Boolean(r.blocked),
    phoneMasked: r.phone_masked || null,
  }));

  const offersByBounty = new Map();
  for (const r of offersRes.rows) {
    const offer = {
      id: r.id,
      bountyId: r.bounty_id,
      vendorId: r.vendor_id,
      vendorName: r.vendor_name,
      vendorHandle: r.vendor_handle,
      neighborhood: r.neighborhood,
      rating: Number(r.rating),
      completedDeals: Number(r.completed_deals),
      phone: r.phone,
      email: r.email,
      price: Number(r.price),
      perks: Array.isArray(r.perks) ? r.perks : [],
      pitch: r.pitch,
      createdAt: Number(r.created_at),
      status: r.status,
    };
    const arr = offersByBounty.get(r.bounty_id) || [];
    arr.push(offer);
    offersByBounty.set(r.bounty_id, arr);
  }

  const messagesByBounty = new Map();
  for (const r of messagesRes.rows) {
    const msg = {
      id: r.id,
      sender: r.sender,
      text: r.text,
      createdAt: Number(r.created_at),
    };
    const arr = messagesByBounty.get(r.bounty_id) || [];
    arr.push(msg);
    messagesByBounty.set(r.bounty_id, arr);
  }

  const dealPassByBounty = new Map();
  for (const r of dealPassesRes.rows) {
    dealPassByBounty.set(r.bounty_id, {
      bookingCode: r.booking_code,
      bountyId: r.bounty_id,
      bountyTitle: r.bounty_title,
      category: r.category,
      location: r.location,
      deadline: r.deadline,
      maxBudget: Number(r.max_budget),
      lockedPrice: Number(r.locked_price),
      balanceDue: Number(r.balance_due),
      savings: Number(r.savings),
      offerId: r.offer_id,
      vendorId: r.vendor_id,
      vendorName: r.vendor_name,
      vendorHandle: r.vendor_handle,
      neighborhood: r.neighborhood,
      rating: Number(r.rating),
      completedDeals: Number(r.completed_deals),
      perks: Array.isArray(r.perks) ? r.perks : [],
      pitch: r.pitch,
      vendorPhone: r.vendor_phone,
      vendorEmail: r.vendor_email,
      lockedAt: Number(r.locked_at),
      token: {
        amount: Number(r.token_amount),
        status: r.token_status,
        method: r.token_method,
        paidAt: Number(r.token_paid_at),
      },
      handshakeExpiresAt: Number(r.handshake_expires_at),
      handshakeConfirmed: Boolean(r.handshake_confirmed),
      handshakeStatus: r.handshake_status,
      noShowReportedAt: r.no_show_reported_at != null ? Number(r.no_show_reported_at) : null,
      cancelledAt: r.cancelled_at != null ? Number(r.cancelled_at) : null,
      messages: messagesByBounty.get(r.bounty_id) || [],
    });
  }

  const bounties = bountiesRes.rows.map((r) => ({
    id: r.id,
    buyerId: r.buyer_id,
    prompt: r.prompt,
    title: r.title,
    category: r.category,
    maxBudget: Number(r.max_budget),
    location: r.location,
    deadline: r.deadline,
    mustHaves: Array.isArray(r.must_haves) ? r.must_haves : [],
    status: r.status,
    createdAt: Number(r.created_at),
    expiresAt: Number(r.expires_at),
    lockedAt: r.locked_at != null ? Number(r.locked_at) : null,
    offers: offersByBounty.get(r.id) || [],
    dealPass: dealPassByBounty.get(r.id) || null,
  }));

  return { buyers, bounties };
}
