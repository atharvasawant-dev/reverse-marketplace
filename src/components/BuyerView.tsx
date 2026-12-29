import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  IndianRupee,
  Lock,
  MapPin,
  Plus,
  Radio,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import type { BountyTicket, BuyerOffer, BuyerStatus, SortMode } from '../types';
import {
  BOUNTY_TOTAL_MS,
  URGENT_THRESHOLD_MS,
  formatINR,
  formatRelativeTime,
  sortOffers,
} from '../utils';
import { BuyerComposer } from './BuyerComposer';
import { DealPassCard } from './DealPassCard';
import { TicketTimer } from './TicketTimer';
import { TokenConfirmSheet } from './TokenConfirmSheet';

interface BuyerViewProps {
  bounties: BountyTicket[];
  buyerId: string;
  buyerStatus: BuyerStatus | null;
  onBuyerStatusUpdated: (status: BuyerStatus) => void;
  selectedBountyId: string | null;
  onSelectBounty: (id: string) => void;
  showComposer: boolean;
  onToggleComposer: (open: boolean) => void;
  now: number;
  simulationEnabled: boolean;
  onToggleSimulation: (enabled: boolean, targetBountyId: string | null) => void;
  newlyArrivedOfferIds: Set<string>;
  onBountyLaunched: (bounty: BountyTicket) => void;
  onBountyUpdated: (bounty: BountyTicket) => void;
  onDismissOffer: (bountyId: string, offerId: string) => Promise<void>;
  onAcceptOffer: (bountyId: string, offerId: string, paymentMethod: string) => Promise<void>;
  onSwitchToVendor: () => void;
  onResetDemo: () => Promise<void>;
}

export function BuyerView({
  bounties,
  buyerId,
  buyerStatus,
  onBuyerStatusUpdated,
  selectedBountyId,
  onSelectBounty,
  showComposer,
  onToggleComposer,
  now,
  simulationEnabled,
  onToggleSimulation,
  newlyArrivedOfferIds,
  onBountyLaunched,
  onBountyUpdated,
  onDismissOffer,
  onAcceptOffer,
  onSwitchToVendor,
  onResetDemo,
}: BuyerViewProps) {
  const [sortMode, setSortMode] = useState<SortMode>('best_value');
  const [busyOfferId, setBusyOfferId] = useState<string | null>(null);
  const [pendingTokenOffer, setPendingTokenOffer] = useState<BuyerOffer | null>(null);

  const selectedBounty = useMemo(() => {
    if (!bounties.length) return null;
    return bounties.find((b) => b.id === selectedBountyId) || bounties[0];
  }, [bounties, selectedBountyId]);

  const visibleOffers = useMemo<BuyerOffer[]>(() => {
    if (!selectedBounty?.offers) return [];
    const activeOnly = selectedBounty.offers.filter((o) => o.status !== 'DISMISSED');
    return sortOffers(activeOnly, sortMode, selectedBounty.maxBudget);
  }, [selectedBounty, sortMode]);

  const dismissedCount = useMemo(() => {
    if (!selectedBounty?.offers) return 0;
    return selectedBounty.offers.filter((o) => o.status === 'DISMISSED').length;
  }, [selectedBounty]);

  if (showComposer || !selectedBounty) {
    return (
      <div className="stack-lg">
        <BuyerComposer
          buyerId={buyerId}
          buyerStatus={buyerStatus}
          onBuyerStatusUpdated={onBuyerStatusUpdated}
          onLaunched={(bounty) => {
            onBountyLaunched(bounty);
            onToggleComposer(false);
          }}
          onCancel={selectedBounty ? () => onToggleComposer(false) : undefined}
        />
      </div>
    );
  }

  const remainingMs = Math.max(0, selectedBounty.expiresAt - now);
  const progressPct =
    selectedBounty.status === 'LOCKED'
      ? 100
      : selectedBounty.status === 'EXPIRED'
      ? 0
      : Math.max(0, Math.min(100, (remainingMs / BOUNTY_TOTAL_MS) * 100));
  const isUrgent = selectedBounty.status === 'ACTIVE' && remainingMs < URGENT_THRESHOLD_MS;
  const ticketClass = `ticket${
    selectedBounty.status === 'LOCKED'
      ? ' locked'
      : selectedBounty.status === 'EXPIRED'
      ? ' expired'
      : isUrgent
      ? ' urgent'
      : ''
  }`;

  const topOfferId = visibleOffers[0]?.id || null;

  async function handleConfirmToken(paymentMethod: string) {
    if (!selectedBounty || !pendingTokenOffer) return;
    const offerId = pendingTokenOffer.id;
    setBusyOfferId(offerId);
    try {
      await onAcceptOffer(selectedBounty.id, offerId, paymentMethod);
      setPendingTokenOffer(null);
    } finally {
      setBusyOfferId(null);
    }
  }

  async function handleDismiss(offerId: string) {
    if (!selectedBounty) return;
    setBusyOfferId(offerId);
    try {
      await onDismissOffer(selectedBounty.id, offerId);
    } finally {
      setBusyOfferId(null);
    }
  }

  return (
    <div className="stack-md">
      {/* Header Row */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Live bounties</h1>
          <p className="page-subtitle">Watch structured offers compete. Lock one winner.</p>
        </div>
        <button
          type="button"
          id="new-bounty-btn"
          className="btn btn-primary btn-sm"
          onClick={() => onToggleComposer(true)}
        >
          <Plus size={15} strokeWidth={2.5} />
          New Bounty
        </button>
      </div>

      {/* Warning / Blocked banner if buyer has strikes */}
      {buyerStatus && buyerStatus.blocked && (
        <div role="alert" className="blocked-banner" id="buyer-view-blocked-banner">
          <AlertTriangle size={17} strokeWidth={2.5} />
          <div>
            <strong>Blocked after {buyerStatus.noShowStrikes} no-show strikes.</strong>{' '}
            <span>New bounties are paused to protect vendors.</span>
          </div>
        </div>
      )}

      {/* Horizontal Ticket Switcher */}
      <div className="ticket-switcher" role="tablist" aria-label="Your bounty tickets">
        {bounties.map((b) => {
          const isSelected = b.id === selectedBounty.id;
          const bRem = Math.max(0, b.expiresAt - now);
          const bUrgent = b.status === 'ACTIVE' && bRem < URGENT_THRESHOLD_MS;
          return (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`switch-pill${isSelected ? ' active' : ''}${bUrgent ? ' urgent' : ''}`}
              onClick={() => onSelectBounty(b.id)}
            >
              <span className="switch-pill-title">{b.title}</span>
              <span className="switch-pill-count">
                {b.status === 'LOCKED' ? '✓' : b.status === 'EXPIRED' ? '0' : b.market.offerCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* Locked State: Full Deal Pass Receipt with Live Handshake Chat */}
      {selectedBounty.status === 'LOCKED' && selectedBounty.dealPass ? (
        <DealPassCard
          dealPass={selectedBounty.dealPass}
          buyerTrust={selectedBounty.buyerTrust}
          now={now}
          perspective="buyer"
          onNewBounty={() => onToggleComposer(true)}
          onBountyUpdated={onBountyUpdated}
        />
      ) : (
        /* Active or Expired Boarding-Pass Bounty Ticket */
        <article className={ticketClass} id={`buyer-ticket-${selectedBounty.id}`}>
          <div className="ticket-progress-track">
            <div className="ticket-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>

          <div className="ticket-section">
            <div className="ticket-top-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                <span className={`chip${isUrgent ? ' chip-coral' : ' chip-sky'}`}>
                  {selectedBounty.category}
                </span>
                <span className="ticket-id">#{selectedBounty.id}</span>
              </div>
              <TicketTimer
                status={selectedBounty.status}
                expiresAt={selectedBounty.expiresAt}
                now={now}
              />
            </div>

            <h2 className="ticket-title">{selectedBounty.title}</h2>

            <div className="spec-grid" style={{ marginTop: 12 }}>
              <div className="spec-cell">
                <span className="spec-key">
                  <IndianRupee size={10} />
                  Max Cap
                </span>
                <div className="spec-val price tabular">{formatINR(selectedBounty.maxBudget)}</div>
              </div>
              <div className="spec-cell">
                <span className="spec-key">
                  <MapPin size={10} />
                  Location
                </span>
                <div className="spec-val">{selectedBounty.location}</div>
              </div>
              <div className="spec-cell">
                <span className="spec-key">
                  <Calendar size={10} />
                  Deadline
                </span>
                <div className="spec-val">{selectedBounty.deadline}</div>
              </div>
            </div>

            <div className="tag-row">
              {selectedBounty.mustHaves.map((tag) => (
                <span key={tag} className="chip-tag">
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className="ticket-perforation" />

          <div className="ticket-section-tight pressure-bar">
            <div className="pressure-stats tabular">
              <span>
                {selectedBounty.market.offerCount}{' '}
                {selectedBounty.market.offerCount === 1 ? 'offer' : 'offers'} in
              </span>
              {selectedBounty.market.lowestOfferPrice !== null && (
                <>
                  <span className="pressure-sep">•</span>
                  <span>
                    Lowest:{' '}
                    <span className="pressure-highlight">
                      {formatINR(selectedBounty.market.lowestOfferPrice)}
                    </span>
                  </span>
                </>
              )}
              {selectedBounty.market.savingsVsBudget !== null &&
                selectedBounty.market.savingsVsBudget > 0 && (
                  <>
                    <span className="pressure-sep">•</span>
                    <span style={{ color: 'var(--muted)', fontSize: 12 }}>
                      {formatINR(selectedBounty.market.savingsVsBudget)} under cap
                    </span>
                  </>
                )}
            </div>

            {selectedBounty.status === 'ACTIVE' && (
              <button
                type="button"
                id="simulate-vendors-toggle"
                className={`sim-toggle${simulationEnabled ? ' on' : ''}`}
                aria-pressed={simulationEnabled}
                onClick={() => onToggleSimulation(!simulationEnabled, selectedBounty.id)}
              >
                <span className="sim-switch" aria-hidden="true">
                  <span className="sim-knob" />
                </span>
                <span>Simulate Live Vendors</span>
              </button>
            )}
          </div>
        </article>
      )}

      {/* Expired Notice */}
      {selectedBounty.status === 'EXPIRED' && (
        <div className="empty-box">
          <div className="empty-title">Countdown finished — ticket expired</div>
          <p className="empty-sub">
            No offer was locked before 00:00. Launch a fresh 15-minute bounty or restore the demo
            seed tickets.
          </p>
          <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onToggleComposer(true)}>
              <Plus size={14} />
              Launch Fresh Bounty
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void onResetDemo()}>
              <RotateCcw size={14} />
              Reset Seed Data
            </button>
          </div>
        </div>
      )}

      {/* Incoming Offers Live Feed */}
      {selectedBounty.status !== 'LOCKED' && (
        <section className="stack-sm" aria-label="Incoming offers">
          <div className="feed-toolbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="section-label">
                Incoming Offers ({visibleOffers.length})
              </span>
              {dismissedCount > 0 && (
                <span style={{ fontSize: 11.5, color: 'var(--muted)' }} className="tabular">
                  {dismissedCount} dismissed
                </span>
              )}
            </div>

            {visibleOffers.length > 1 && (
              <div className="sort-tabs" role="tablist" aria-label="Sort offers">
                <button
                  type="button"
                  role="tab"
                  aria-selected={sortMode === 'best_value'}
                  className={`sort-tab${sortMode === 'best_value' ? ' active' : ''}`}
                  onClick={() => setSortMode('best_value')}
                >
                  Best Value
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sortMode === 'lowest_price'}
                  className={`sort-tab${sortMode === 'lowest_price' ? ' active' : ''}`}
                  onClick={() => setSortMode('lowest_price')}
                >
                  Lowest Price
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sortMode === 'newest'}
                  className={`sort-tab${sortMode === 'newest' ? ' active' : ''}`}
                  onClick={() => setSortMode('newest')}
                >
                  Newest
                </button>
              </div>
            )}
          </div>

          {visibleOffers.length === 0 ? (
            <div className="empty-box">
              <Radio size={20} color="#0284C7" />
              <div className="empty-title">Waiting for first offer</div>
              <p className="empty-sub">
                Your contact stays hidden. Toggle <strong>Simulate Live Vendors</strong> above or
                switch to Vendor mode in a second tab to bid right now.
              </p>
              <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                {selectedBounty.status === 'ACTIVE' && !simulationEnabled && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onToggleSimulation(true, selectedBounty.id)}
                  >
                    Simulate Live Vendors
                  </button>
                )}
                <button type="button" className="btn btn-secondary btn-sm" onClick={onSwitchToVendor}>
                  Open Vendor Arena
                </button>
              </div>
            </div>
          ) : (
            <div className="stack-sm">
              {visibleOffers.map((offer, index) => {
                const savings = Math.max(0, selectedBounty.maxBudget - offer.price);
                const isTopPick =
                  selectedBounty.status === 'ACTIVE' &&
                  sortMode === 'best_value' &&
                  offer.id === topOfferId &&
                  visibleOffers.length > 1;
                const isNew = newlyArrivedOfferIds.has(offer.id);
                const isBusy = busyOfferId === offer.id;

                return (
                  <article
                    key={offer.id}
                    className={`offer-card${isTopPick ? ' top-pick' : ''}${isNew ? ' is-new' : ''}`}
                    style={{ animationDelay: `${Math.min(index * 40, 160)}ms` }}
                    id={`offer-card-${offer.id}`}
                  >
                    <div className="offer-head">
                      <div>
                        <div className="offer-vendor-name">
                          <span>{offer.vendorName}</span>
                          {isTopPick && <span className="chip chip-sky">Top Value</span>}
                        </div>
                        <div className="offer-meta">
                          <span>{offer.neighborhood}</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap' }}>
                            • <Star size={11} fill="#0B1220" stroke="#0B1220" />
                            <span className="tabular">{offer.rating.toFixed(1)}</span>
                          </span>
                          <span className="tabular" style={{ whiteSpace: 'nowrap' }}>• {offer.completedDeals} deals</span>
                          <span style={{ whiteSpace: 'nowrap' }}>• {formatRelativeTime(offer.createdAt, now)}</span>
                        </div>
                      </div>

                      <div className="offer-price-col">
                        <div className="offer-price">{formatINR(offer.price)}</div>
                        <div className="offer-savings">
                          {savings > 0 ? `${formatINR(savings)} under` : 'At max cap'}
                        </div>
                      </div>
                    </div>

                    <p className="offer-pitch">“{offer.pitch}”</p>

                    {offer.perks.length > 0 && (
                      <div className="offer-perks">
                        {offer.perks.map((perk) => (
                          <span key={perk} className="perk-chip">
                            <Check size={11} strokeWidth={2.8} />
                            {perk}
                          </span>
                        ))}
                      </div>
                    )}

                    {selectedBounty.status === 'ACTIVE' && (
                      <div className="offer-actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={isBusy}
                          onClick={() => void handleDismiss(offer.id)}
                        >
                          <Trash2 size={13} />
                          Dismiss
                        </button>
                        <button
                          type="button"
                          className="btn btn-ink btn-sm"
                          disabled={isBusy}
                          onClick={() => setPendingTokenOffer(offer)}
                        >
                          <Lock size={13} />
                          {isBusy ? 'Locking…' : 'Accept & Lock'}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {pendingTokenOffer && selectedBounty && (
        <TokenConfirmSheet
          bounty={selectedBounty}
          offer={pendingTokenOffer}
          onClose={() => setPendingTokenOffer(null)}
          onConfirm={handleConfirmToken}
        />
      )}
    </div>
  );
}
