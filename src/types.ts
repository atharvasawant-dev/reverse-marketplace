export type UserRole = 'buyer' | 'vendor';

export type BountyStatus = 'ACTIVE' | 'LOCKED' | 'EXPIRED';

export type OfferStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'DISMISSED';

export type SortMode = 'best_value' | 'lowest_price' | 'newest';

export interface MarketPressure {
  offerCount: number;
  lowestOfferPrice: number | null;
  averageOfferPrice: number | null;
  savingsVsBudget: number | null;
  perkCountTotal: number;
}

export interface BuyerOffer {
  id: string;
  bountyId: string;
  vendorId: string;
  vendorName: string;
  vendorHandle: string;
  neighborhood: string;
  rating: number;
  completedDeals: number;
  price: number;
  perks: string[];
  pitch: string;
  createdAt: number;
  status: OfferStatus;
  phone?: string;
  email?: string;
}

export interface VendorOwnOffer {
  id: string;
  price: number;
  perks: string[];
  pitch: string;
  status: OfferStatus;
  createdAt: number;
  vendorName: string;
  vendorHandle: string;
}

export interface DealPass {
  bookingCode: string;
  bountyId: string;
  bountyTitle: string;
  category: string;
  location: string;
  deadline: string;
  maxBudget: number;
  lockedPrice: number;
  savings: number;
  offerId: string;
  vendorId: string;
  vendorName: string;
  vendorHandle: string;
  neighborhood: string;
  rating: number;
  completedDeals: number;
  perks: string[];
  pitch: string;
  vendorPhone: string;
  vendorEmail: string;
  lockedAt: number;
}

export interface BountyTicket {
  id: string;
  prompt: string;
  title: string;
  category: string;
  maxBudget: number;
  location: string;
  deadline: string;
  mustHaves: string[];
  status: BountyStatus;
  createdAt: number;
  expiresAt: number;
  lockedAt: number | null;
  market: MarketPressure;
  offers?: BuyerOffer[];
  ownOffers?: VendorOwnOffer[];
  dealPass: DealPass | null;
}

export interface ParsedDraft {
  prompt: string;
  title: string;
  category: string;
  maxBudget: number;
  location: string;
  deadline: string;
  mustHaves: string[];
}

export interface ServerMessage {
  type:
    | 'SNAPSHOT'
    | 'BOUNTY_CREATED'
    | 'OFFER_RECEIVED'
    | 'OFFER_DISMISSED'
    | 'BOUNTY_LOCKED'
    | 'BOUNTY_EXPIRED'
    | 'META'
    | 'PONG';
  reason?: string;
  serverNow?: number;
  simulationEnabled?: boolean;
  simulationTargetBountyId?: string | null;
  connectedClients?: number;
  bounties?: BountyTicket[];
  bounty?: BountyTicket;
  offerId?: string;
  acceptedOfferId?: string;
  simulated?: boolean;
}
