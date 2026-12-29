export type UserRole = 'buyer' | 'vendor';

export type BountyStatus = 'ACTIVE' | 'LOCKED' | 'EXPIRED';

export type OfferStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'DISMISSED' | 'RELEASED';

export type SortMode = 'best_value' | 'lowest_price' | 'newest';

export type HandshakeStatus = 'AWAITING_BUYER' | 'CONFIRMED' | 'AUTO_CANCELLED' | 'NO_SHOW';

export type TokenStatus = 'HELD' | 'FORFEITED' | 'REFUNDED';

export interface BuyerTrust {
  label: string;
  verified: boolean;
  completedDeals: number;
  totalDeals: number;
  noShowStrikes: number;
  blocked: boolean;
  tier: 'verified' | 'new' | 'warning' | 'blocked';
}

export interface BuyerStatus {
  id: string;
  otpVerified: boolean;
  blocked: boolean;
  noShowStrikes: number;
  maxStrikes: number;
  trust: BuyerTrust;
}

export interface SanityResult {
  ok: boolean;
  code: string;
  reason: string | null;
  suggestion: string | null;
  suggestedMinBudget: number | null;
}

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

export interface TokenInfo {
  amount: number;
  status: TokenStatus;
  method: string;
  paidAt: number;
}

export interface ChatMessage {
  id: string;
  sender: 'buyer' | 'vendor' | 'system';
  text: string;
  createdAt: number;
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
  balanceDue: number;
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
  vendorPhone?: string;
  vendorEmail?: string;
  lockedAt: number;
  token: TokenInfo;
  handshakeExpiresAt: number;
  handshakeConfirmed: boolean;
  handshakeStatus: HandshakeStatus;
  noShowReportedAt: number | null;
  cancelledAt: number | null;
  messages: ChatMessage[];
}

export interface BountyTicket {
  id: string;
  buyerId?: string;
  buyerTrust: BuyerTrust;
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
    | 'CHAT_MESSAGE'
    | 'NO_SHOW_REPORTED'
    | 'DEAL_CANCELLED'
    | 'BUYER_STATUS'
    | 'META'
    | 'PONG';
  reason?: string;
  serverNow?: number;
  simulationEnabled?: boolean;
  simulationTargetBountyId?: string | null;
  connectedClients?: number;
  bounties?: BountyTicket[];
  bounty?: BountyTicket;
  buyerStatus?: BuyerStatus | null;
  offerId?: string;
  acceptedOfferId?: string;
  simulated?: boolean;
  confirmedNow?: boolean;
  buyerBlocked?: boolean;
  strikes?: number;
}
