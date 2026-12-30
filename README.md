# FLIPBID — 15-Minute Reverse Marketplace

FLIPBID flips local and custom buying upside down: instead of buyers hunting through listings or leaking their phone number to 20 vendors, buyers post **one structured Bounty Ticket** with hard constraints (max budget, location, deadline, must-haves). Verified businesses compete live for **15 minutes** with strictly structured offer cards, while the buyer watches offers roll in over WebSockets and locks one winner into a crisp **Deal Pass**.

## Features

- **Structured Bounty Form**: Fast, tactile form with quick-select category pills, 1-line requirement input, tabular max budget cap, deadline chips, optional must-have tags (up to 4), 1-tap quick-fill presets, and manual or privacy-safe GPS location auto-detect (OpenStreetMap Nominatim — neighborhood & city only, no API key).
- **Rule-Based Sanity Check** (`POST /api/sanity-check`): Blocks gibberish titles, prank/free keywords, and unrealistic budgets with an inline Coral warning and 1-tap suggested budget fix.
- **Server-Synced 15:00 Countdown**: Drift-free countdown synchronized via server clock offset; transitions to Coral (`#F43F5E`) under 2:00 and cleanly expires at `00:00`.
- **Anti-Spam Vendor Arena**:
  - Buyer contact info is never stored or exposed to vendors.
  - WebSocket broadcasts are strictly **role-scoped** on the server — Vendor clients never receive competitor vendor names, pitches, perks, or individual offer objects, only anonymized market pressure (`offerCount`, `lowestOfferPrice`, `savingsVsBudget`).
  - Strictly structured Offer Sheet: price hard-capped at `maxBudget`, up to **3 Value Perks**, and a **1-line pitch capped at 80 characters**.
- **Real-Time Multi-Tab Sync**: Built-in `ws` WebSocket server broadcasts live bounties, offers, dismissals, locks, and expirations across open Buyer and Vendor tabs instantaneously.
- **Instant Deal Pass Receipt**: Locking an offer freezes the bounty, rejects remaining bids, stops the countdown, and generates a ticket-style Deal Pass with a unique `FB-XXXX` booking code, visual barcode, locked price, savings, perks, and unlocked vendor contact details.
- **Simulate Live Vendors Toggle**: Toggle live simulated competitor bids on any active bounty to test the auction solo.
- **Pre-Seeded In-Memory Store**: Ships with 4 realistic bounties (Cake & Dessert Table, Weekend Boutique Homestay, 1-Week Freelance MVP Sprint, and an urgent Sunset Couple Shoot) with zero external database setup required.

## Run Locally

```bash
npm install
npm run dev
```

- Frontend dev server (Vite with `/api` and `/ws` proxy): `http://localhost:5173`
- Backend API + WebSocket server: `http://localhost:3001`

### Production Build & Start

```bash
npm run build
npm start
```

Serves both the built frontend and real-time backend on `http://localhost:3001` (or `PORT`).

## Testing Multi-Tab Sync

1. Open `http://localhost:3001` in Tab 1 (**Buyer** mode).
2. Open `http://localhost:3001?mode=vendor` in Tab 2 (**Vendor** mode).
3. Submit a structured bid from Tab 2 and watch it slide into Tab 1 in real time.
4. Click **Accept & Lock** in Tab 1 to issue the Deal Pass and freeze both tabs simultaneously.
5. Click **Reset Demo** in the footer anytime to restore the initial seeded tickets.

## Persistence (Supabase PostgreSQL) & Railway Deploy

FLIPBID automatically persists buyers, OTP verification, trust stats, no-show strikes, bounties, offers, Deal Passes, and handshake chat messages to PostgreSQL whenever `DATABASE_URL` is set (and runs in memory when omitted for quick local testing).

- Schema: [`supabase/schema.sql`](supabase/schema.sql) — auto-applied on server startup (`server/db.js`).
- Railway config: [`railway.json`](railway.json) — configured with:
  - Build command: `npm run build`
  - Start command: `npm start`
  - Healthcheck: `/api/health` (returns `"persistence": "postgres"` when connected)
- WebSockets: Client uses `wss://` automatically on HTTPS (`window.location.protocol === 'https:'`), and the server runs a 25s ping/pong heartbeat over `/ws` with `trust proxy` enabled and `0.0.0.0` binding.

### Steps
1. Create a project on [Supabase](https://supabase.com), open **Connect → Session pooler** (recommended for IPv4 compatibility on Railway), and copy the PostgreSQL URI.
2. On [Railway](https://railway.app), deploy this GitHub repo (`atharvasawant-dev/reverse-marketplace`).
3. Add environment variable `DATABASE_URL` with your Supabase connection string.
4. Railway will build (`npm run build`), start (`npm start`), auto-create the tables, and seed the 4 initial bounties on first boot.
