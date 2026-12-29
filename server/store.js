import crypto from 'node:crypto';
import { BOUNTY_DURATION_MS, VENDOR_DIRECTORY, createSeedBounties } from './seed.js';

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

export class FlipbidStore {
  constructor() {
    this.bounties = new Map();
    this.simulationEnabled = false;
    this.simulationTargetBountyId = null;
    this.lastSimTickAt = 0;
    this.seed();
  }

  seed() {
    this.bounties.clear();
    const initial = createSeedBounties(Date.now());
    for (const bounty of initial) {
      this.bounties.set(bounty.id, bounty);
    }
    this.lastSimTickAt = 0;
  }

  reset() {
    this.simulationEnabled = false;
    this.simulationTargetBountyId = null;
    this.seed();
  }

  serializeBounty(bounty, role = 'buyer', vendorId = '') {
    const market = computeMarketPressure(bounty);
    const base = {
      id: bounty.id,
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
        ownOffers,
        dealPass: won ? bounty.dealPass : null,
      };
    }

    // Buyer view: sees all structured offers (including dismissed flag so UI can filter or count)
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
        // Keep contact details hidden until this specific offer wins & locks the Deal Pass
        phone: bounty.dealPass?.offerId === o.id ? o.phone : undefined,
        email: bounty.dealPass?.offerId === o.id ? o.email : undefined,
      })),
      dealPass: bounty.dealPass || null,
    };
  }

  getAllBounties(role = 'buyer', vendorId = '') {
    const list = Array.from(this.bounties.values()).sort((a, b) => {
      // Active first (newest first, with urgent ones accessible), then locked, then expired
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
    const mustHaves = Array.isArray(payload.mustHaves)
      ? payload.mustHaves
          .map((t) => String(t || '').trim())
          .filter(Boolean)
          .slice(0, 6)
      : [];

    if (!title || title.length < 3) {
      return { error: 'Please provide a clear title for your bounty ticket.' };
    }
    if (!Number.isFinite(maxBudget) || maxBudget < 100 || maxBudget > 5000000) {
      return { error: 'Max budget must be between ₹100 and ₹50,00,000.' };
    }
    if (!location) {
      return { error: 'Location is required so local vendors know where to fulfill.' };
    }
    if (!deadline) {
      return { error: 'Deadline is required before launching the 15-minute clock.' };
    }

    const now = Date.now();
    const id = makeId('BNT');
    const bounty = {
      id,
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
    return { bounty, offer };
  }

  acceptOffer(bountyId, offerId) {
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
    };

    return { bounty, dealPass: bounty.dealPass };
  }

  expireStaleBounties(now = Date.now()) {
    const expiredIds = [];
    for (const bounty of this.bounties.values()) {
      if (bounty.status === 'ACTIVE' && now >= bounty.expiresAt) {
        bounty.status = 'EXPIRED';
        expiredIds.push(bounty.id);
      }
    }
    return expiredIds;
  }

  generateSimulatedOffer(preferredBountyId = null) {
    const active = Array.from(this.bounties.values()).filter((b) => b.status === 'ACTIVE');
    if (active.length === 0) return null;

    let target = null;
    if (preferredBountyId) {
      const candidate = this.bounties.get(preferredBountyId);
      if (candidate && candidate.status === 'ACTIVE' && candidate.offers.filter((o) => o.status === 'PENDING').length < 9) {
        target = candidate;
      }
    }
    if (!target) {
      // Pick the active bounty with fewest pending offers so all feel lively
      const sorted = [...active].sort(
        (a, b) =>
          a.offers.filter((o) => o.status === 'PENDING').length -
          b.offers.filter((o) => o.status === 'PENDING').length
      );
      target = sorted[0];
    }

    if (!target) return null;
    if (target.offers.length >= 10) return null;

    const pool =
      VENDOR_DIRECTORY[target.category] ||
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
      // Competitive undercut: 2% to 8% below current lowest, never below 62% of budget
      const stepFactor = 0.02 + Math.random() * 0.06;
      const undercut = Math.round(market.lowestOfferPrice * (1 - stepFactor));
      const floor = Math.round(maxBudget * 0.62);
      price = Math.max(floor, undercut);
    } else {
      // Value-focused bid closer to budget with extra perks
      const ratio = 0.8 + Math.random() * 0.16;
      price = Math.round(maxBudget * ratio);
    }

    // Round cleanly to nearest ₹50 or ₹100 for authentic pricing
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
