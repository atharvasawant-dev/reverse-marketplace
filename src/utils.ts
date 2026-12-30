import type { BuyerOffer, SortMode } from './types';

export const BOUNTY_TOTAL_MS = 15 * 60 * 1000;
export const URGENT_THRESHOLD_MS = 2 * 60 * 1000;

export const BOUNTY_CATEGORIES = [
  'Bakery & Catering',
  'Weekend Stay',
  'Freelance / Tech',
  'Events',
  'Custom',
] as const;

export const DEADLINE_OPTIONS = ['Today', 'Tomorrow', 'This Weekend'] as const;

export const QUICK_FILL_PRESETS = [
  {
    label: 'Cake & Desserts',
    category: 'Bakery & Catering',
    title: 'Eggless birthday cake for 15 people',
    maxBudget: 3500,
    location: 'Borivali West, Mumbai',
    deadline: 'This Weekend',
    mustHaves: ['Eggless', 'Free Delivery'],
  },
  {
    label: 'Weekend Villa',
    category: 'Weekend Stay',
    title: 'Boutique weekend homestay for 4 guests',
    maxBudget: 14000,
    location: 'Alibaug, Maharashtra',
    deadline: 'This Weekend',
    mustHaves: ['Private Pool', 'Breakfast'],
  },
  {
    label: '1-Week MVP',
    category: 'Freelance / Tech',
    title: 'React MVP sprint with auth & responsive UI',
    maxBudget: 45000,
    location: 'Remote, Bengaluru',
    deadline: 'This Weekend',
    mustHaves: ['React', 'Auth Flow', 'Deployed Live'],
  },
];

export const PERK_SUGGESTIONS: Record<string, string[]> = {
  'Bakery & Catering': [
    'Free Delivery',
    'Custom Topper',
    'Table Styling',
    'Free Candles',
    'Extra Cupcakes',
    'Photo Approval',
  ],
  'Weekend Stay': [
    'Late Checkout',
    'Home Breakfast',
    'Private Pool',
    'BBQ Grill Free',
    'Jetty Pickup',
    'Early Check-In',
  ],
  'Boutique Stay': [
    'Late Checkout',
    'Home Breakfast',
    'Private Pool',
    'BBQ Grill Free',
    'Jetty Pickup',
    'Early Check-In',
  ],
  'Freelance / Tech': [
    'Daily Looms',
    '14-Day Bug Fix',
    'Deploy Setup',
    'Source Handover',
    'Figma + React',
    '48h Prototype',
  ],
  'Tech & Design': [
    'Daily Looms',
    '14-Day Bug Fix',
    'Deploy Setup',
    'Source Handover',
    'Figma + React',
    '48h Prototype',
  ],
  Photography: [
    '48h Delivery',
    '1 Edited Reel',
    'RAW Files Incl.',
    'Same-Night Sneaks',
    '2 Outfits OK',
    '60 Color Photos',
  ],
  Events: [
    'Full Teardown',
    'Warm LED Rig',
    'Custom Sign',
    'Fresh Florals',
    'On-Time Setup',
    'Photo Corner',
  ],
  'Events & Decor': [
    'Full Teardown',
    'Warm LED Rig',
    'Custom Sign',
    'Fresh Florals',
    'On-Time Setup',
    'Photo Corner',
  ],
  'Home & Repairs': [
    'Eco Supplies',
    '48h Guarantee',
    'Same-Day Slot',
    '3-Person Team',
    'Zero Advance',
    'Free Inspection',
  ],
  Custom: [
    'Zero Advance',
    'Fast Turnaround',
    'Quality Check',
    'Free Revisions',
    'Same-Day Start',
    'Direct Support',
  ],
  'Custom Service': [
    'Zero Advance',
    'Fast Turnaround',
    'Quality Check',
    'Free Revisions',
    'Same-Day Start',
    'Direct Support',
  ],
};

export const PITCH_PLACEHOLDERS: Record<string, string> = {
  'Bakery & Catering': 'Fresh eggless Belgian cake + 12 shooters delivered chilled by 5 PM.',
  'Weekend Stay': 'Sunlit 2BHK courtyard 6 mins from beach — 2 PM late checkout incl.',
  'Boutique Stay': 'Sunlit 2BHK courtyard 6 mins from beach — 2 PM late checkout incl.',
  'Freelance / Tech': 'Senior duo ready Monday — ship deployed MVP + clean repo in 6 days.',
  'Tech & Design': 'Senior duo ready Monday — ship deployed MVP + clean repo in 6 days.',
  Photography: 'Golden-hour session — 60 graded shots + 1 vertical reel in 48h.',
  Events: 'Editorial floral + balloon rig installed 2h prior, full teardown incl.',
  'Events & Decor': 'Editorial floral + balloon rig installed 2h prior, full teardown incl.',
  'Home & Repairs': 'Verified 3-person crew with HEPA gear — zero residue in 4 hours.',
  Custom: 'Slot open this week — all-inclusive quote with zero hidden extras.',
  'Custom Service': 'Slot open this week — all-inclusive quote with zero hidden extras.',
};

export async function safeFetchJson<T = Record<string, unknown>>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T; error: string | null }> {
  let res: Response;
  try {
    res = await fetch(input, init);
  } catch {
    return {
      ok: false,
      status: 0,
      data: {} as T,
      error: 'Network error — could not reach the FLIPBID server.',
    };
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      const json = (await res.json()) as T & { error?: string };
      return {
        ok: res.ok,
        status: res.status,
        data: json,
        error: res.ok ? null : json.error || `Request failed (${res.status}).`,
      };
    } catch {
      return {
        ok: false,
        status: res.status,
        data: {} as T,
        error: `Unexpected server response (${res.status}).`,
      };
    }
  }

  return {
    ok: false,
    status: res.status,
    data: {} as T,
    error: `Server returned status ${res.status} (${res.statusText || 'non-JSON response'}).`,
  };
}

export function formatINR(amount: number): string {
  const safe = Math.max(0, Math.round(amount));
  return `₹${safe.toLocaleString('en-IN')}`;
}

export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatRelativeTime(timestamp: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h ago`;
}

export function computeBestValueScore(offer: BuyerOffer, maxBudget: number): number {
  const savingsRatio = Math.max(0, (maxBudget - offer.price) / Math.max(1, maxBudget));
  const perkBonus = Math.min(3, offer.perks.length) * 0.085;
  const ratingBonus = Math.max(0, (offer.rating - 4.0) * 0.14);
  const expBonus = Math.min(0.08, offer.completedDeals / 2000);
  return savingsRatio + perkBonus + ratingBonus + expBonus;
}

export function sortOffers(offers: BuyerOffer[], mode: SortMode, maxBudget: number): BuyerOffer[] {
  const copy = [...offers];
  if (mode === 'lowest_price') {
    return copy.sort((a, b) => a.price - b.price || b.perks.length - a.perks.length);
  }
  if (mode === 'newest') {
    return copy.sort((a, b) => b.createdAt - a.createdAt);
  }
  return copy.sort(
    (a, b) => computeBestValueScore(b, maxBudget) - computeBestValueScore(a, maxBudget)
  );
}

export function getOrCreateVendorIdentity(): {
  id: string;
  name: string;
  handle: string;
  neighborhood: string;
} {
  try {
    const raw = localStorage.getItem('flipbid_vendor_identity');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.id && parsed?.name) return parsed;
    }
  } catch {
    // Ignore storage issues
  }
  const suffix = Math.floor(100 + Math.random() * 899);
  const identity = {
    id: `vendor-${Date.now().toString(36)}-${suffix}`,
    name: 'Studio Meridian',
    handle: 'studiomeridian.in',
    neighborhood: 'Borivali West',
  };
  try {
    localStorage.setItem('flipbid_vendor_identity', JSON.stringify(identity));
  } catch {
    // Ignore storage issues
  }
  return identity;
}

export const TOKEN_AMOUNT_INR = 49;
export const HANDSHAKE_TOTAL_MS = 10 * 60 * 1000;

export function getOrCreateBuyerId(): string {
  try {
    const existing = localStorage.getItem('flipbid_buyer_id');
    if (existing && existing.trim()) return existing.trim();
  } catch {
    // Ignore storage issues
  }
  const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
  const id = `buyer-${Date.now().toString(36)}-${suffix}`;
  try {
    localStorage.setItem('flipbid_buyer_id', id);
  } catch {
    // Ignore storage issues
  }
  return id;
}
