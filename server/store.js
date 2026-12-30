import crypto from 'node:crypto';
import {
  BOUNTY_DURATION_MS,
  VENDOR_DIRECTORY,
  createSeedBounties,
  createSeedBuyers,
} from './seed.js';
import { validateBountySanity } from './sanity.js';
import {
  clearAllTables,
  initDatabaseSchema,
  insertHandshakeMessage,
  isDatabaseConfigured,
  loadAllStateFromDb,
  upsertBounty,
  upsertBuyer,
  upsertDealPass,
  upsertOffer,
} from './db.js';

export const TOKEN_AMOUNT_INR = 49;
export const HANDSHAKE_DURATION_MS = 10 * 60 * 1000; // 10:00 handshake window
export const MAX_NO_SHOW_STRIKES = 2;

const BOOKING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeBookingCode() {
  const bytes = crypto.randomBytes(4);
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += BOOKING_ALPHABET[bytes[i] % BOOKING_ALPHABET.length];
  }
  return `FB-${code}`;
}

function makeId(prefix) {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function maskPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  const tail = digits.slice(-4) || '0000';
  return `+91 ••••• •${tail}`;
}

function containsPhoneNumber(text) {
  // Detect 10-digit Indian mobile numbers (with optional +91/spaces/dashes)
  return /(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/.test(text) || /\b\d{10}\b/.test(text.replace(/[\s-]/g, ''));
}

function computeMarketPressure(bounty) {
  const liveOffers = bounty.offers.filter((o) => o.status !== 'DISMISSED');
  const count = liveOffers.length;
  if (count === 0) {
    return {
      offerCount: 0,
      lowestOfferPrice: null,
      averageOfferPrice: null,
      savingsVsBudget: null,
      perkCountTotal: 0,
    };
  }
  const prices = liveOffers.map((o) => o.price);
  const lowestOfferPrice = Math.min(...prices);
  const averageOfferPrice = Math.round(prices.reduce((a, b) => a + b, 0) / count);
  const perkCountTotal = liveOffers.reduce((acc, o) => acc + o.perks.length, 0);
  return {
    offerCount: count,
    lowestOfferPrice,
    averageOfferPrice,
    savingsVsBudget: Math.max(0, bounty.maxBudget - lowestOfferPrice),
    perkCountTotal,
  };
}

function formatTrustSummary(buyer) {
  if (!buyer) {
    return {
      label: 'New Buyer',
      verified: false,
      completedDeals: 0,
      totalDeals: 0,
      noShowStrikes: 0,
      blocked: false,
      tier: 'new',
    };
  }

  if (buyer.blocked || buyer.noShowStrikes >= MAX_NO_SHOW_STRIKES) {
    return {
      label: `Blocked • ${buyer.noShowStrikes} Strikes`,
      verified: buyer.otpVerified,
      completedDeals: buyer.completedDeals,
      totalDeals: buyer.totalDeals,
      noShowStrikes: buyer.noShowStrikes,
      blocked: true,
      tier: 'blocked',
    };
  }

  if (buyer.noShowStrikes === 1) {
    return {
      label: `1 Strike • ${buyer.completedDeals}/${buyer.totalDeals} Done`,
      verified: buyer.otpVerified,
      completedDeals: buyer.completedDeals,
      totalDeals: buyer.totalDeals,
      noShowStrikes: 1,
      blocked: false,
      tier: 'warning',
    };
  }

  if (buyer.totalDeals > 0 && buyer.completedDeals > 0) {
    return {
      label: `Verified • ${buyer.completedDeals}/${buyer.totalDeals} Completed`,
      verified: buyer.otpVerified,
      completedDeals: buyer.completedDeals,
      totalDeals: buyer.totalDeals,
      noShowStrikes: buyer.noShowStrikes,
      blocked: false,
      tier: 'verified',
    };
  }

  return {
    label: buyer.otpVerified ? 'New Buyer • OTP Verified' : 'New Buyer',
    verified: buyer.otpVerified,
    completedDeals: buyer.completedDeals,
    totalDeals: buyer.totalDeals,
    noShowStrikes: buyer.noShowStrikes,
    blocked: false,
    tier: 'new',
  };
}

export class FlipbidStore {
  constructor() {
    this.bounties = new Map();
    this.buyers = new Map();
    this.simulationEnabled = false;
    this.simulationTargetBountyId = null;
    this.lastSimTickAt = 0;
    this.persistenceMode = 'memory';
    this.seed();
  }

  persist(label, task) {
    if (this.persistenceMode !== 'postgres') return;
    Promise.resolve()
      .then(task)
      .catch((err) => {
        console.error(`[FLIPBID DB] Failed to persist ${label}:`, err?.message || err);
      });
  }

  async init() {
    if (!isDatabaseConfigured()) {
      this.persistenceMode = 'memory';
      console.log('[FLIPBID DB] DATABASE_URL not set — running in in-memory mode.');
      return 'memory';
    }

    await initDatabaseSchema();
    const loaded = await loadAllStateFromDb();
    this.persistenceMode = 'postgres';

    if (loaded && loaded.bounties.length > 0) {
      this.buyers.clear();
      this.bounties.clear();
      for (const buyer of loaded.buyers) {
        this.buyers.set(buyer.id, buyer);
      }
      for (const bounty of loaded.bounties) {
        this.bounties.set(bounty.id, bounty);
      }
      console.log(
        `[FLIPBID DB] Hydrated ${this.bounties.size} bounties and ${this.buyers.size} buyers from PostgreSQL.`
      );
    } else {
      this.seed();
      await this.persistSeedToDb();
      console.log(
        `[FLIPBID DB] Database empty — seeded ${this.bounties.size} initial bounties into PostgreSQL.`
      );
    }

    return 'postgres';
  }

  async persistSeedToDb() {
    if (this.persistenceMode !== 'postgres') return;
    for (const buyer of this.buyers.values()) {
      await upsertBuyer(buyer);
    }
    for (const bounty of this.bounties.values()) {
      await upsertBounty(bounty);
      for (const offer of bounty.offers) {
        await upsertOffer(offer);
      }
      if (bounty.dealPass) {
        await upsertDealPass(bounty.dealPass);
        for (const msg of bounty.dealPass.messages) {
          await insertHandshakeMessage(bounty.id, msg);
        }
      }
    }
  }

  seed() {
    this.bounties.clear();
    this.buyers.clear();
    for (const buyer of createSeedBuyers()) {
      this.buyers.set(buyer.id, buyer);
    }
    const initial = createSeedBounties(Date.now());
    for (const bounty of initial) {
      this.bounties.set(bounty.id, bounty);
    }
    this.lastSimTickAt = 0;
  }

  async reset() {
    this.simulationEnabled = false;
    this.simulationTargetBountyId = null;
    this.seed();
    if (this.persistenceMode === 'postgres') {
      await clearAllTables();
      await this.persistSeedToDb();
    }
  }

  getOrCreateBuyer(buyerId) {
    const cleanId = String(buyerId || 'default-buyer').trim().slice(0, 64) || 'default-buyer';
    let buyer = this.buyers.get(cleanId);
    if (!buyer) {
      buyer = {
        id: cleanId,
        otpVerified: false,
        completedDeals: 0,
        totalDeals: 0,
        noShowStrikes: 0,
        blocked: false,
        phoneMasked: null,
      };
      this.buyers.set(cleanId, buyer);
      const snapshot = { ...buyer };
      this.persist('createBuyer', () => upsertBuyer(snapshot));
    }
    return buyer;
  }

  getBuyerStatus(buyerId) {
    const buyer = this.getOrCreateBuyer(buyerId);
    return {
      id: buyer.id,
      otpVerified: buyer.otpVerified,
      blocked: buyer.blocked,
      noShowStrikes: buyer.noShowStrikes,
      maxStrikes: MAX_NO_SHOW_STRIKES,
      trust: formatTrustSummary(buyer),
    };
  }

  verifyBuyerOtp(buyerId, phone, otp) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length < 10) {
      return { error: 'Enter a valid 10-digit mobile number.', status: 400 };
    }
    const code = String(otp || '').replace(/\D/g, '');
    if (code.length !== 4) {
      return { error: 'Enter any 4-digit verification code.', status: 400 };
    }
    const buyer = this.getOrCreateBuyer(buyerId);
    if (buyer.blocked) {
      return {
        error: 'This account is blocked due to 2 no-show strikes and cannot post new bounties.',
        status: 403,
      };
    }
    buyer.otpVerified = true;
    buyer.phoneMasked = maskPhone(digits);
    const snapshot = { ...buyer };
    this.persist('verifyBuyerOtp', () => upsertBuyer(snapshot));
    return { buyer: this.getBuyerStatus(buyer.id) };
  }

  serializeDealPass(dealPass) {
    if (!dealPass) return null;
    return {
      ...dealPass,
      // Keep vendor phone/email hidden until the buyer completes the in-app handshake
      vendorPhone: dealPass.handshakeConfirmed ? dealPass.vendorPhone : undefined,
      vendorEmail: dealPass.handshakeConfirmed ? dealPass.vendorEmail : undefined,
      messages: [...dealPass.messages],
      token: { ...dealPass.token },
    };
  }

  serializeBounty(bounty, role = 'buyer', vendorId = '') {
    const market = computeMarketPressure(bounty);
    const buyer = this.buyers.get(bounty.buyerId);
    const buyerTrust = formatTrustSummary(buyer);

    const base = {
      id: bounty.id,
      buyerId: bounty.buyerId,
      buyerTrust,
      prompt: bounty.prompt,
      title: bounty.title,
      category: bounty.category,
      maxBudget: bounty.maxBudget,
      location: bounty.location,
      deadline: bounty.deadline,
      mustHaves: bounty.mustHaves,
      status: bounty.status,
      createdAt: bounty.createdAt,
      expiresAt: bounty.expiresAt,
      market,
      lockedAt: bounty.lockedAt || null,
    };

    if (role === 'vendor') {
      const ownOffers = vendorId
        ? bounty.offers
            .filter((o) => o.vendorId === vendorId)
            .map((o) => ({
              id: o.id,
              price: o.price,
              perks: o.perks,
              pitch: o.pitch,
              status: o.status,
              createdAt: o.createdAt,
              vendorName: o.vendorName,
              vendorHandle: o.vendorHandle,
            }))
        : [];

      const won =
        bounty.status === 'LOCKED' &&
        bounty.dealPass &&
        vendorId &&
        bounty.dealPass.vendorId === vendorId;

      return {
        ...base,
        // Never leak buyerId to vendors — keep buyer strictly anonymous
        buyerId: undefined,
        ownOffers,
        dealPass: won ? this.serializeDealPass(bounty.dealPass) : null,
      };
    }

    // Buyer view: sees all structured offers (contact stays hidden until handshake completes)
    return {
      ...base,
      offers: bounty.offers.map((o) => ({
        id: o.id,
        bountyId: o.bountyId,
        vendorId: o.vendorId,
        vendorName: o.vendorName,
        vendorHandle: o.vendorHandle,
        neighborhood: o.neighborhood,
        rating: o.rating,
        completedDeals: o.completedDeals,
        price: o.price,
        perks: o.perks,
        pitch: o.pitch,
        createdAt: o.createdAt,
        status: o.status,
        phone:
          bounty.dealPass?.offerId === o.id && bounty.dealPass?.handshakeConfirmed
            ? o.phone
            : undefined,
        email:
          bounty.dealPass?.offerId === o.id && bounty.dealPass?.handshakeConfirmed
            ? o.email
            : undefined,
      })),
      dealPass: this.serializeDealPass(bounty.dealPass),
    };
  }

  getAllBounties(role = 'buyer', vendorId = '') {
    const list = Array.from(this.bounties.values()).sort((a, b) => {
      const rank = { ACTIVE: 0, LOCKED: 1, EXPIRED: 2 };
      const rDiff = (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
      if (rDiff !== 0) return rDiff;
      return b.createdAt - a.createdAt;
    });
    return list.map((b) => this.serializeBounty(b, role, vendorId));
  }

  getBountyById(id, role = 'buyer', vendorId = '') {
    const bounty = this.bounties.get(id);
    if (!bounty) return null;
    return this.serializeBounty(bounty, role, vendorId);
  }

  createBounty(payload) {
    const title = String(payload.title || '').trim();
    const category = String(payload.category || 'Custom Service').trim();
    const location = String(payload.location || '').trim();
    const deadline = String(payload.deadline || '').trim();
    const prompt = String(payload.prompt || title).trim();
    const maxBudget = Math.round(Number(payload.maxBudget));
    const buyerId = String(payload.buyerId || 'default-buyer').trim().slice(0, 64);
    const mustHaves = Array.isArray(payload.mustHaves)
      ? payload.mustHaves
          .map((t) => String(t || '').trim())
          .filter(Boolean)
          .slice(0, 6)
      : [];

    const buyer = this.getOrCreateBuyer(buyerId);
    if (buyer.blocked || buyer.noShowStrikes >= MAX_NO_SHOW_STRIKES) {
      return {
        error: 'Your account is blocked after 2 no-show strikes and cannot post new bounties.',
        code: 'BUYER_BLOCKED',
        status: 403,
      };
    }

    // 1. AI Sanity Check — block gibberish, jokes, and impossible budgets before OTP or launch
    const sanity = validateBountySanity({ prompt, title, category, maxBudget, mustHaves });
    if (!sanity.ok) {
      return {
        error: sanity.reason,
        sanity,
        code: sanity.code,
        status: 400,
      };
    }

    // 2. Hidden OTP gate for first-time unverified buyers
    if (payload.requireOtp !== false && !buyer.otpVerified) {
      return {
        error: 'Quick phone verification required before launching your first bounty.',
        code: 'OTP_REQUIRED',
        status: 403,
      };
    }

    if (!title || title.length < 3) {
      return { error: 'Please provide a clear title for your bounty ticket.', status: 400 };
    }
    if (!Number.isFinite(maxBudget) || maxBudget < 100 || maxBudget > 5000000) {
      return { error: 'Max budget must be between ₹100 and ₹50,00,000.', status: 400 };
    }
    if (!location) {
      return { error: 'Location is required so local vendors know where to fulfill.', status: 400 };
    }
    if (!deadline) {
      return { error: 'Deadline is required before launching the 15-minute clock.', status: 400 };
    }

    const now = Date.now();
    const id = makeId('BNT');
    const bounty = {
      id,
      buyerId: buyer.id,
      prompt,
      title: title.slice(0, 72),
      category: category.slice(0, 32),
      maxBudget,
      location: location.slice(0, 48),
      deadline: deadline.slice(0, 40),
      mustHaves: mustHaves.length > 0 ? mustHaves : ['Fixed Quote', 'Zero Spam'],
      status: 'ACTIVE',
      createdAt: now,
      expiresAt: now + BOUNTY_DURATION_MS,
      lockedAt: null,
      dealPass: null,
      offers: [],
    };

    this.bounties.set(id, bounty);
    const snapshot = { ...bounty, mustHaves: [...bounty.mustHaves] };
    this.persist('createBounty', () => upsertBounty(snapshot));
    return { bounty };
  }

  submitOffer(bountyId, payload) {
    const bounty = this.bounties.get(bountyId);
    if (!bounty) return { error: 'Bounty ticket not found.', status: 404 };

    const now = Date.now();
    if (bounty.status === 'ACTIVE' && now >= bounty.expiresAt) {
      bounty.status = 'EXPIRED';
    }
    if (bounty.status !== 'ACTIVE') {
      return {
        error:
          bounty.status === 'LOCKED'
            ? 'This bounty has already been locked with a winning offer.'
            : 'This bounty has expired. No new offers can be submitted.',
        status: 409,
      };
    }

    const price = Math.round(Number(payload.price));
    if (!Number.isFinite(price) || price <= 0) {
      return { error: 'Offer price must be a valid amount greater than ₹0.', status: 400 };
    }
    if (price > bounty.maxBudget) {
      return {
        error: `Offer price cannot exceed the buyer's max budget of ₹${bounty.maxBudget.toLocaleString('en-IN')}.`,
        status: 400,
      };
    }

    const perks = Array.isArray(payload.perks)
      ? payload.perks
          .map((p) => String(p || '').trim())
          .filter(Boolean)
          .slice(0, 3)
          .map((p) => p.slice(0, 28))
      : [];

    if (perks.length > 3) {
      return { error: 'You can include at most 3 value perks per offer.', status: 400 };
    }

    const pitch = String(payload.pitch || '').replace(/\s+/g, ' ').trim();
    if (!pitch) {
      return { error: 'Include a crisp 1-line pitch (max 80 characters).', status: 400 };
    }
    if (pitch.length > 80) {
      return { error: `Pitch must be 80 characters or fewer (currently ${pitch.length}).`, status: 400 };
    }

    const vendorName = String(payload.vendorName || 'Independent Studio').trim().slice(0, 40);
    const vendorHandle = String(
      payload.vendorHandle || vendorName.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '')
    )
      .trim()
      .slice(0, 28);
    const vendorId = String(payload.vendorId || makeId('VND')).trim().slice(0, 48);
    const neighborhood = String(payload.neighborhood || bounty.location).trim().slice(0, 36);
    const phone = String(payload.phone || '+91 98204 77100').trim().slice(0, 24);
    const email = String(payload.email || `hello@${vendorHandle.replace(/[^a-z0-9]/g, '') || 'studio'}.in`)
      .trim()
      .slice(0, 64);

    const offer = {
      id: makeId('OFR'),
      bountyId,
      vendorId,
      vendorName,
      vendorHandle,
      neighborhood,
      rating: typeof payload.rating === 'number' ? payload.rating : 4.8,
      completedDeals: typeof payload.completedDeals === 'number' ? payload.completedDeals : 34,
      phone,
      email,
      price,
      perks,
      pitch,
      createdAt: now,
      status: 'PENDING',
    };

    bounty.offers.push(offer);
    const offerSnapshot = { ...offer, perks: [...offer.perks] };
    this.persist('submitOffer', () => upsertOffer(offerSnapshot));
    return { bounty, offer };
  }

  dismissOffer(bountyId, offerId) {
    const bounty = this.bounties.get(bountyId);
    if (!bounty) return { error: 'Bounty ticket not found.', status: 404 };
    if (bounty.status !== 'ACTIVE') {
      return { error: 'Cannot modify offers on a closed bounty.', status: 409 };
    }
    const offer = bounty.offers.find((o) => o.id === offerId);
    if (!offer) return { error: 'Offer not found.', status: 404 };
    if (offer.status === 'DISMISSED') return { bounty, offer };

    offer.status = 'DISMISSED';
    const offerSnapshot = { ...offer, perks: [...offer.perks] };
    this.persist('dismissOffer', () => upsertOffer(offerSnapshot));
    return { bounty, offer };
  }

  acceptOffer(bountyId, offerId, options = {}) {
    const bounty = this.bounties.get(bountyId);
    if (!bounty) return { error: 'Bounty ticket not found.', status: 404 };

    const now = Date.now();
    if (bounty.status === 'ACTIVE' && now >= bounty.expiresAt) {
      bounty.status = 'EXPIRED';
    }
    if (bounty.status !== 'ACTIVE') {
      return {
        error:
          bounty.status === 'LOCKED'
            ? 'A winning offer is already locked for this bounty.'
            : 'This bounty has expired and can no longer be locked.',
        status: 409,
      };
    }

    if (options.tokenPaid !== true) {
      return {
        error: `Confirm the ₹${TOKEN_AMOUNT_INR} refundable token via UPI to lock this deal.`,
        code: 'TOKEN_REQUIRED',
        status: 400,
      };
    }

    const winner = bounty.offers.find((o) => o.id === offerId);
    if (!winner) return { error: 'Selected offer not found.', status: 404 };
    if (winner.status === 'DISMISSED') {
      return { error: 'This offer was dismissed and cannot be accepted.', status: 409 };
    }

    for (const offer of bounty.offers) {
      if (offer.id === offerId) {
        offer.status = 'ACCEPTED';
      } else if (offer.status === 'PENDING') {
        offer.status = 'REJECTED';
      }
    }

    const paymentMethod = String(options.paymentMethod || 'UPI').trim().slice(0, 24);
    const balanceDue = Math.max(0, winner.price - TOKEN_AMOUNT_INR);

    // Track deal on buyer profile
    const buyer = this.buyers.get(bounty.buyerId);
    if (buyer) {
      buyer.totalDeals += 1;
    }

    bounty.status = 'LOCKED';
    bounty.lockedAt = now;
    bounty.dealPass = {
      bookingCode: makeBookingCode(),
      bountyId: bounty.id,
      bountyTitle: bounty.title,
      category: bounty.category,
      location: bounty.location,
      deadline: bounty.deadline,
      maxBudget: bounty.maxBudget,
      lockedPrice: winner.price,
      balanceDue,
      savings: Math.max(0, bounty.maxBudget - winner.price),
      offerId: winner.id,
      vendorId: winner.vendorId,
      vendorName: winner.vendorName,
      vendorHandle: winner.vendorHandle,
      neighborhood: winner.neighborhood,
      rating: winner.rating,
      completedDeals: winner.completedDeals,
      perks: [...winner.perks],
      pitch: winner.pitch,
      vendorPhone: winner.phone,
      vendorEmail: winner.email,
      lockedAt: now,
      token: {
        amount: TOKEN_AMOUNT_INR,
        status: 'HELD', // HELD | FORFEITED | REFUNDED
        method: paymentMethod,
        paidAt: now,
      },
      handshakeExpiresAt: now + HANDSHAKE_DURATION_MS,
      handshakeConfirmed: false,
      handshakeStatus: 'AWAITING_BUYER', // AWAITING_BUYER | CONFIRMED | AUTO_CANCELLED | NO_SHOW
      noShowReportedAt: null,
      cancelledAt: null,
      messages: [
        {
          id: makeId('MSG'),
          sender: 'system',
          text: `Deal locked with ₹${TOKEN_AMOUNT_INR} token held. Buyer: send a confirmation message within 10:00 to confirm details — phone numbers stay hidden.`,
          createdAt: now,
        },
      ],
    };

    const bountySnap = { ...bounty, mustHaves: [...bounty.mustHaves] };
    const offersSnap = bounty.offers.map((o) => ({ ...o, perks: [...o.perks] }));
    const buyerSnap = buyer ? { ...buyer } : null;
    const dpSnap = {
      ...bounty.dealPass,
      perks: [...bounty.dealPass.perks],
      token: { ...bounty.dealPass.token },
    };
    const msgSnap = { ...bounty.dealPass.messages[0] };
    this.persist('acceptOffer', async () => {
      if (buyerSnap) await upsertBuyer(buyerSnap);
      await upsertBounty(bountySnap);
      for (const o of offersSnap) {
        await upsertOffer(o);
      }
      await upsertDealPass(dpSnap);
      await insertHandshakeMessage(bountySnap.id, msgSnap);
    });

    return { bounty, dealPass: bounty.dealPass };
  }

  postChatMessage(bountyId, { sender, text }) {
    const bounty = this.bounties.get(bountyId);
    if (!bounty || !bounty.dealPass) {
      return { error: 'Locked Deal Pass not found.', status: 404 };
    }

    const dp = bounty.dealPass;
    if (dp.handshakeStatus === 'AUTO_CANCELLED') {
      return {
        error: 'This Deal Pass auto-cancelled because the 10-minute handshake timed out.',
        status: 409,
      };
    }
    if (dp.handshakeStatus === 'NO_SHOW') {
      return {
        error: 'Chat is closed because a no-show was reported on this deal.',
        status: 409,
      };
    }

    const role = sender === 'vendor' ? 'vendor' : 'buyer';
    const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
    if (!cleaned) {
      return { error: 'Message cannot be empty.', status: 400 };
    }
    if (cleaned.length > 240) {
      return { error: 'Messages must be 240 characters or fewer.', status: 400 };
    }
    if (containsPhoneNumber(cleaned)) {
      return {
        error: 'Keep it in-app: phone numbers are blocked inside Handshake Chat to protect privacy.',
        code: 'PHONE_BLOCKED',
        status: 400,
      };
    }

    const now = Date.now();
    const message = {
      id: makeId('MSG'),
      sender: role,
      text: cleaned,
      createdAt: now,
    };
    dp.messages.push(message);

    let confirmedNow = false;
    let sysMsg = null;
    let buyerSnap = null;
    if (role === 'buyer' && !dp.handshakeConfirmed) {
      dp.handshakeConfirmed = true;
      dp.handshakeStatus = 'CONFIRMED';
      confirmedNow = true;
      const buyer = this.buyers.get(bounty.buyerId);
      if (buyer) {
        buyer.completedDeals += 1;
        buyerSnap = { ...buyer };
      }
      sysMsg = {
        id: makeId('MSG'),
        sender: 'system',
        text: 'Handshake confirmed! Auto-cancel stopped and partner details are ready.',
        createdAt: now + 1,
      };
      dp.messages.push(sysMsg);
    }

    const msgSnap = { ...message };
    const sysMsgSnap = sysMsg ? { ...sysMsg } : null;
    const dpSnap = confirmedNow
      ? { ...dp, perks: [...dp.perks], token: { ...dp.token } }
      : null;
    this.persist('postChatMessage', async () => {
      await insertHandshakeMessage(bounty.id, msgSnap);
      if (buyerSnap) await upsertBuyer(buyerSnap);
      if (dpSnap) await upsertDealPass(dpSnap);
      if (sysMsgSnap) await insertHandshakeMessage(bounty.id, sysMsgSnap);
    });

    return { bounty, message, confirmedNow };
  }

  reportNoShow(bountyId, vendorId = '') {
    const bounty = this.bounties.get(bountyId);
    if (!bounty || !bounty.dealPass) {
      return { error: 'Locked Deal Pass not found.', status: 404 };
    }

    const dp = bounty.dealPass;
    if (vendorId && dp.vendorId !== vendorId) {
      return { error: 'Only the fulfilling vendor on this deal can report a no-show.', status: 403 };
    }
    if (dp.handshakeStatus === 'NO_SHOW') {
      return { error: 'A no-show has already been reported for this deal.', status: 409 };
    }
    if (dp.handshakeStatus === 'AUTO_CANCELLED') {
      return { error: 'This deal was already auto-cancelled and the token refunded.', status: 409 };
    }

    const now = Date.now();
    dp.handshakeStatus = 'NO_SHOW';
    dp.noShowReportedAt = now;
    dp.token.status = 'FORFEITED';

    const buyer = this.getOrCreateBuyer(bounty.buyerId);
    buyer.noShowStrikes += 1;
    // Revert optimistic completion credit if handshake had bumped it
    if (dp.handshakeConfirmed && buyer.completedDeals > 0) {
      buyer.completedDeals -= 1;
    }
    if (buyer.noShowStrikes >= MAX_NO_SHOW_STRIKES) {
      buyer.blocked = true;
    }

    const sysMsg = {
      id: makeId('MSG'),
      sender: 'system',
      text: buyer.blocked
        ? `No-show reported. ₹${TOKEN_AMOUNT_INR} token forfeited to vendor. Buyer reached ${buyer.noShowStrikes} strikes and is now blocked from posting.`
        : `No-show reported. ₹${TOKEN_AMOUNT_INR} token forfeited to vendor. Strike ${buyer.noShowStrikes}/${MAX_NO_SHOW_STRIKES} logged on buyer.`,
      createdAt: now,
    };
    dp.messages.push(sysMsg);

    const buyerSnap = { ...buyer };
    const dpSnap = { ...dp, perks: [...dp.perks], token: { ...dp.token } };
    const msgSnap = { ...sysMsg };
    this.persist('reportNoShow', async () => {
      await upsertBuyer(buyerSnap);
      await upsertDealPass(dpSnap);
      await insertHandshakeMessage(bounty.id, msgSnap);
    });

    return {
      bounty,
      buyerStatus: this.getBuyerStatus(buyer.id),
      buyerId: buyer.id,
    };
  }

  expireStaleBounties(now = Date.now()) {
    const expiredIds = [];
    for (const bounty of this.bounties.values()) {
      if (bounty.status === 'ACTIVE' && now >= bounty.expiresAt) {
        bounty.status = 'EXPIRED';
        expiredIds.push(bounty.id);
        const snap = { ...bounty, mustHaves: [...bounty.mustHaves] };
        this.persist('expireBounty', () => upsertBounty(snap));
      }
    }
    return expiredIds;
  }

  expireStaleHandshakes(now = Date.now()) {
    const cancelledIds = [];
    for (const bounty of this.bounties.values()) {
      const dp = bounty.dealPass;
      if (
        bounty.status === 'LOCKED' &&
        dp &&
        !dp.handshakeConfirmed &&
        dp.handshakeStatus === 'AWAITING_BUYER' &&
        now >= dp.handshakeExpiresAt
      ) {
        dp.handshakeStatus = 'AUTO_CANCELLED';
        dp.cancelledAt = now;
        dp.token.status = 'REFUNDED';
        const winOffer = bounty.offers.find((o) => o.id === dp.offerId);
        let offerSnap = null;
        if (winOffer) {
          winOffer.status = 'RELEASED';
          offerSnap = { ...winOffer, perks: [...winOffer.perks] };
        }
        const sysMsg = {
          id: makeId('MSG'),
          sender: 'system',
          text: 'Auto-cancelled: buyer did not confirm within 10:00. Vendor slot released & ₹49 token refunded.',
          createdAt: now,
        };
        dp.messages.push(sysMsg);
        const dpSnap = { ...dp, perks: [...dp.perks], token: { ...dp.token } };
        const msgSnap = { ...sysMsg };
        this.persist('expireHandshake', async () => {
          await upsertDealPass(dpSnap);
          if (offerSnap) await upsertOffer(offerSnap);
          await insertHandshakeMessage(bounty.id, msgSnap);
        });
        cancelledIds.push(bounty.id);
      }
    }
    return cancelledIds;
  }

  generateSimulatedOffer(preferredBountyId = null) {
    const active = Array.from(this.bounties.values()).filter((b) => b.status === 'ACTIVE');
    if (active.length === 0) return null;

    let target = null;
    if (preferredBountyId) {
      const candidate = this.bounties.get(preferredBountyId);
      if (
        candidate &&
        candidate.status === 'ACTIVE' &&
        candidate.offers.filter((o) => o.status === 'PENDING').length < 9
      ) {
        target = candidate;
      }
    }
    if (!target) {
      const sorted = [...active].sort(
        (a, b) =>
          a.offers.filter((o) => o.status === 'PENDING').length -
          b.offers.filter((o) => o.status === 'PENDING').length
      );
      target = sorted[0];
    }

    if (!target) return null;
    if (target.offers.length >= 10) return null;

    const categoryAlias = {
      'Weekend Stay': 'Boutique Stay',
      'Freelance / Tech': 'Tech & Design',
      Events: 'Events & Decor',
      Custom: 'Custom Service',
    };
    const resolvedCategory = categoryAlias[target.category] || target.category;
    const pool =
      VENDOR_DIRECTORY[resolvedCategory] ||
      VENDOR_DIRECTORY['Custom Service'] ||
      VENDOR_DIRECTORY['Bakery & Catering'];

    const usedNames = new Set(target.offers.map((o) => o.vendorName));
    let profile = pool.find((p) => !usedNames.has(p.name));

    let syntheticSuffix = '';
    if (!profile) {
      profile = pool[Math.floor(Math.random() * pool.length)];
      syntheticSuffix = ` #${target.offers.length + 1}`;
    }

    const market = computeMarketPressure(target);
    const maxBudget = target.maxBudget;
    let price;

    if (market.lowestOfferPrice !== null && Math.random() < 0.72) {
      const stepFactor = 0.02 + Math.random() * 0.06;
      const undercut = Math.round(market.lowestOfferPrice * (1 - stepFactor));
      const floor = Math.round(maxBudget * 0.62);
      price = Math.max(floor, undercut);
    } else {
      const ratio = 0.8 + Math.random() * 0.16;
      price = Math.round(maxBudget * ratio);
    }

    const roundTo = maxBudget >= 10000 ? 100 : 50;
    price = Math.max(roundTo, Math.min(maxBudget, Math.round(price / roundTo) * roundTo));

    const pitch = profile.pitches[Math.floor(Math.random() * profile.pitches.length)].slice(0, 80);
    const shuffledPerks = [...profile.perks].sort(() => Math.random() - 0.5);
    const perkCount = Math.random() < 0.75 ? 3 : 2;
    const perks = shuffledPerks.slice(0, Math.min(perkCount, shuffledPerks.length));

    return this.submitOffer(target.id, {
      vendorId: `sim-${profile.handle}-${target.offers.length}`,
      vendorName: `${profile.name}${syntheticSuffix}`,
      vendorHandle: profile.handle,
      neighborhood: profile.neighborhood,
      rating: profile.rating,
      completedDeals: profile.completedDeals,
      phone: profile.phone,
      email: profile.email,
      price,
      perks,
      pitch,
    });
  }
}
