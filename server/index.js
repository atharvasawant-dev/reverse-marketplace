import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { validateBountySanity } from './sanity.js';
import { FlipbidStore } from './store.js';
import { closeDatabase } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

const PORT = Number(process.env.PORT || 3001);
const store = new FlipbidStore();
const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));

// Track WebSocket client metadata so every broadcast is strictly role-scoped
const clients = new Map();

function sendJson(ws, payload) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastBountyEvent(type, bounty, extra = {}) {
  const serverNow = Date.now();
  for (const [ws, meta] of clients.entries()) {
    const serialized = store.serializeBounty(bounty, meta.role, meta.vendorId);
    sendJson(ws, {
      type,
      serverNow,
      bounty: serialized,
      ...extra,
    });
  }
}

function broadcastBuyerStatus(buyerId) {
  const status = store.getBuyerStatus(buyerId);
  const serverNow = Date.now();
  for (const [ws, meta] of clients.entries()) {
    if (meta.role === 'buyer' && meta.buyerId === buyerId) {
      sendJson(ws, {
        type: 'BUYER_STATUS',
        serverNow,
        buyerStatus: status,
      });
    }
  }
}

function broadcastSnapshot(reason = 'SYNC') {
  const serverNow = Date.now();
  for (const [ws, meta] of clients.entries()) {
    sendJson(ws, {
      type: 'SNAPSHOT',
      reason,
      serverNow,
      simulationEnabled: store.simulationEnabled,
      simulationTargetBountyId: store.simulationTargetBountyId,
      bounties: store.getAllBounties(meta.role, meta.vendorId),
      buyerStatus: meta.buyerId ? store.getBuyerStatus(meta.buyerId) : null,
      connectedClients: clients.size,
    });
  }
}

function broadcastMeta() {
  const serverNow = Date.now();
  for (const [ws] of clients.entries()) {
    sendJson(ws, {
      type: 'META',
      serverNow,
      simulationEnabled: store.simulationEnabled,
      simulationTargetBountyId: store.simulationTargetBountyId,
      connectedClients: clients.size,
    });
  }
}

// REST API
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    persistence: store.persistenceMode,
    serverNow: Date.now(),
    bounties: store.bounties.size,
    connectedClients: clients.size,
    simulationEnabled: store.simulationEnabled,
  });
});

app.get('/api/buyer/status', (req, res) => {
  const buyerId = String(req.query.buyerId || 'default-buyer');
  res.json({
    serverNow: Date.now(),
    buyerStatus: store.getBuyerStatus(buyerId),
  });
});

app.post('/api/buyer/verify-otp', (req, res) => {
  const { buyerId, phone, otp } = req.body || {};
  const result = store.verifyBuyerOtp(buyerId, phone, otp);
  if (result.error) {
    res.status(result.status || 400).json({ error: result.error });
    return;
  }
  broadcastBuyerStatus(result.buyer.id);
  res.json({
    serverNow: Date.now(),
    buyerStatus: result.buyer,
  });
});

app.post('/api/sanity-check', (req, res) => {
  const sanity = validateBountySanity(req.body || {});
  res.json({ sanity });
});

app.get('/api/bounties', (req, res) => {
  const role = req.query.role === 'vendor' ? 'vendor' : 'buyer';
  const vendorId = String(req.query.vendorId || '');
  res.json({
    serverNow: Date.now(),
    simulationEnabled: store.simulationEnabled,
    simulationTargetBountyId: store.simulationTargetBountyId,
    connectedClients: clients.size,
    bounties: store.getAllBounties(role, vendorId),
  });
});

app.get('/api/bounties/:id', (req, res) => {
  const role = req.query.role === 'vendor' ? 'vendor' : 'buyer';
  const vendorId = String(req.query.vendorId || '');
  const bounty = store.getBountyById(req.params.id, role, vendorId);
  if (!bounty) {
    res.status(404).json({ error: 'Bounty ticket not found.' });
    return;
  }
  res.json({ serverNow: Date.now(), bounty });
});

app.post('/api/bounties', (req, res) => {
  const result = store.createBounty(req.body || {});
  if (result.error) {
    res.status(result.status || 400).json({
      error: result.error,
      code: result.code,
      sanity: result.sanity,
    });
    return;
  }
  if (store.simulationEnabled) {
    store.simulationTargetBountyId = result.bounty.id;
  }
  broadcastBountyEvent('BOUNTY_CREATED', result.bounty);
  res.status(201).json({
    serverNow: Date.now(),
    bounty: store.serializeBounty(result.bounty, 'buyer'),
  });
});

app.post('/api/bounties/:id/offers', (req, res) => {
  const result = store.submitOffer(req.params.id, req.body || {});
  if (result.error) {
    res.status(result.status || 400).json({ error: result.error });
    return;
  }
  broadcastBountyEvent('OFFER_RECEIVED', result.bounty, {
    offerId: result.offer.id,
  });
  const vendorId = String(req.body?.vendorId || '');
  res.status(201).json({
    serverNow: Date.now(),
    bounty: store.serializeBounty(result.bounty, 'vendor', vendorId),
    offer: {
      id: result.offer.id,
      price: result.offer.price,
      perks: result.offer.perks,
      pitch: result.offer.pitch,
      status: result.offer.status,
      createdAt: result.offer.createdAt,
    },
  });
});

app.post('/api/bounties/:id/offers/:offerId/dismiss', (req, res) => {
  const result = store.dismissOffer(req.params.id, req.params.offerId);
  if (result.error) {
    res.status(result.status || 400).json({ error: result.error });
    return;
  }
  broadcastBountyEvent('OFFER_DISMISSED', result.bounty, {
    offerId: req.params.offerId,
  });
  res.json({
    serverNow: Date.now(),
    bounty: store.serializeBounty(result.bounty, 'buyer'),
  });
});

app.post('/api/bounties/:id/offers/:offerId/accept', (req, res) => {
  const result = store.acceptOffer(req.params.id, req.params.offerId, req.body || {});
  if (result.error) {
    res.status(result.status || 400).json({
      error: result.error,
      code: result.code,
    });
    return;
  }
  broadcastBountyEvent('BOUNTY_LOCKED', result.bounty, {
    acceptedOfferId: req.params.offerId,
  });
  broadcastBuyerStatus(result.bounty.buyerId);
  res.json({
    serverNow: Date.now(),
    bounty: store.serializeBounty(result.bounty, 'buyer'),
    dealPass: store.serializeDealPass(result.dealPass),
  });
});

app.post('/api/bounties/:id/chat', (req, res) => {
  const { sender, text } = req.body || {};
  const result = store.postChatMessage(req.params.id, { sender, text });
  if (result.error) {
    res.status(result.status || 400).json({
      error: result.error,
      code: result.code,
    });
    return;
  }
  broadcastBountyEvent('CHAT_MESSAGE', result.bounty, {
    message: result.message,
    confirmedNow: result.confirmedNow,
  });
  if (result.confirmedNow) {
    broadcastBuyerStatus(result.bounty.buyerId);
  }
  const role = sender === 'vendor' ? 'vendor' : 'buyer';
  const vendorId = String(req.body?.vendorId || '');
  res.status(201).json({
    serverNow: Date.now(),
    bounty: store.serializeBounty(result.bounty, role, vendorId),
    message: result.message,
    confirmedNow: result.confirmedNow,
  });
});

app.post('/api/bounties/:id/no-show', (req, res) => {
  const vendorId = String(req.body?.vendorId || '');
  const result = store.reportNoShow(req.params.id, vendorId);
  if (result.error) {
    res.status(result.status || 400).json({ error: result.error });
    return;
  }
  broadcastBountyEvent('NO_SHOW_REPORTED', result.bounty, {
    buyerBlocked: result.buyerStatus.blocked,
    strikes: result.buyerStatus.noShowStrikes,
  });
  broadcastBuyerStatus(result.buyerId);
  res.json({
    serverNow: Date.now(),
    bounty: store.serializeBounty(result.bounty, 'vendor', vendorId),
    buyerStatus: result.buyerStatus,
  });
});

app.get('/api/simulation', (_req, res) => {
  res.json({
    simulationEnabled: store.simulationEnabled,
    simulationTargetBountyId: store.simulationTargetBountyId,
  });
});

app.post('/api/simulation', (req, res) => {
  const enabled = Boolean(req.body?.enabled);
  const targetBountyId = req.body?.targetBountyId ? String(req.body.targetBountyId) : null;
  store.simulationEnabled = enabled;
  store.simulationTargetBountyId = targetBountyId;
  if (enabled) {
    store.lastSimTickAt = Date.now() - 2800;
  }
  broadcastMeta();
  res.json({
    simulationEnabled: store.simulationEnabled,
    simulationTargetBountyId: store.simulationTargetBountyId,
  });
});

app.post('/api/reset', async (_req, res) => {
  try {
    await store.reset();
    broadcastSnapshot('RESET');
    res.json({
      ok: true,
      persistence: store.persistenceMode,
      serverNow: Date.now(),
      bounties: store.getAllBounties('buyer'),
    });
  } catch (err) {
    console.error('[FLIPBID DB] Reset failed:', err?.message || err);
    res.status(500).json({ error: 'Failed to reset database state.' });
  }
});

// Serve production frontend bundle if built
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
      next();
      return;
    }
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  const url = new URL(req.url || '/ws', `http://${req.headers.host || 'localhost'}`);
  const role = url.searchParams.get('role') === 'vendor' ? 'vendor' : 'buyer';
  const vendorId = String(url.searchParams.get('vendorId') || '');
  const buyerId = String(url.searchParams.get('buyerId') || 'default-buyer');

  clients.set(ws, { role, vendorId, buyerId });
  broadcastMeta();

  sendJson(ws, {
    type: 'SNAPSHOT',
    reason: 'CONNECT',
    serverNow: Date.now(),
    simulationEnabled: store.simulationEnabled,
    simulationTargetBountyId: store.simulationTargetBountyId,
    bounties: store.getAllBounties(role, vendorId),
    buyerStatus: store.getBuyerStatus(buyerId),
    connectedClients: clients.size,
  });

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'SET_ROLE') {
        const nextRole = msg.role === 'vendor' ? 'vendor' : 'buyer';
        const nextVendorId = String(msg.vendorId || '');
        const nextBuyerId = String(msg.buyerId || 'default-buyer');
        clients.set(ws, { role: nextRole, vendorId: nextVendorId, buyerId: nextBuyerId });
        sendJson(ws, {
          type: 'SNAPSHOT',
          reason: 'ROLE_SWITCH',
          serverNow: Date.now(),
          simulationEnabled: store.simulationEnabled,
          simulationTargetBountyId: store.simulationTargetBountyId,
          bounties: store.getAllBounties(nextRole, nextVendorId),
          buyerStatus: store.getBuyerStatus(nextBuyerId),
          connectedClients: clients.size,
        });
      } else if (msg.type === 'PING') {
        sendJson(ws, { type: 'PONG', serverNow: Date.now() });
      }
    } catch {
      // Ignore malformed client messages
    }
  });

  ws.on('close', () => {
    clients.delete(ws);
    broadcastMeta();
  });

  ws.on('error', () => {
    clients.delete(ws);
  });
});

// Keep wss:// connections alive through Railway's reverse proxy idle timeout
const heartbeatTimer = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      clients.delete(ws);
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 25000);

// Server-authoritative 1-second tick for countdown expiry, handshake auto-cancel, & live vendor simulation
const SIM_INTERVAL_MS = 4000;
const tickTimer = setInterval(() => {
  const now = Date.now();
  const expiredIds = store.expireStaleBounties(now);
  for (const id of expiredIds) {
    const bounty = store.bounties.get(id);
    if (bounty) {
      broadcastBountyEvent('BOUNTY_EXPIRED', bounty);
    }
  }

  const cancelledIds = store.expireStaleHandshakes(now);
  for (const id of cancelledIds) {
    const bounty = store.bounties.get(id);
    if (bounty) {
      broadcastBountyEvent('DEAL_CANCELLED', bounty);
    }
  }

  if (store.simulationEnabled && now - store.lastSimTickAt >= SIM_INTERVAL_MS) {
    store.lastSimTickAt = now;
    const simulated = store.generateSimulatedOffer(store.simulationTargetBountyId);
    if (simulated && !simulated.error) {
      broadcastBountyEvent('OFFER_RECEIVED', simulated.bounty, {
        offerId: simulated.offer.id,
        simulated: true,
      });
    }
  }
}, 1000);

async function shutdown(signal) {
  console.log(`[FLIPBID] Received ${signal} — shutting down gracefully.`);
  clearInterval(heartbeatTimer);
  clearInterval(tickTimer);
  wss.close();
  server.close(async () => {
    await closeDatabase().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

async function start() {
  try {
    await store.init();
  } catch (err) {
    console.error('[FLIPBID DB] Startup connection failed:', err?.message || err);
    if (process.env.DATABASE_URL) {
      process.exit(1);
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `FLIPBID server running on http://0.0.0.0:${PORT} (ws/wss /ws) • persistence=${store.persistenceMode}`
    );
  });
}

void start();
