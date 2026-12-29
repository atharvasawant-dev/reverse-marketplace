import { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Edit3,
  IndianRupee,
  MapPin,
  RotateCcw,
  Send,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { BountyTicket } from '../types';
import { BOUNTY_TOTAL_MS, URGENT_THRESHOLD_MS, formatINR } from '../utils';
import { DealPassCard } from './DealPassCard';
import { OfferSheet } from './OfferSheet';
import { TicketTimer } from './TicketTimer';

interface VendorArenaProps {
  bounties: BountyTicket[];
  now: number;
  vendorIdentity: {
    id: string;
    name: string;
    handle: string;
    neighborhood: string;
  };
  onUpdateVendorName: (name: string) => void;
  onOfferSubmitted: (bounty: BountyTicket) => void;
  onBountyUpdated: (bounty: BountyTicket) => void;
  onReportNoShow: (bountyId: string) => Promise<void>;
  onResetDemo: () => Promise<void>;
}

export function VendorArena({
  bounties,
  now,
  vendorIdentity,
  onUpdateVendorName,
  onOfferSubmitted,
  onBountyUpdated,
  onReportNoShow,
  onResetDemo,
}: VendorArenaProps) {
  const [activeTicket, setActiveTicket] = useState<BountyTicket | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState(vendorIdentity.name);

  const activeBounties = bounties.filter((b) => b.status === 'ACTIVE');
  const wonBounties = bounties.filter((b) => b.status === 'LOCKED' && b.dealPass);
  const closedCount = bounties.length - activeBounties.length;

  function saveVendorName() {
    const cleaned = draftName.trim().slice(0, 40);
    if (cleaned) {
      onUpdateVendorName(cleaned);
    }
    setEditingProfile(false);
  }

  return (
    <div className="stack-md">
      {/* Header Row */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Vendor arena</h1>
          <p className="page-subtitle">
            {activeBounties.length} live {activeBounties.length === 1 ? 'bounty' : 'bounties'} ready
            for structured bids.
          </p>
        </div>
        {!editingProfile ? (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setDraftName(vendorIdentity.name);
              setEditingProfile(true);
            }}
          >
            <Edit3 size={13} />
            {vendorIdentity.name}
          </button>
        ) : (
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              className="text-input"
              style={{ width: 148, padding: '6px 9px', fontSize: 13 }}
              value={draftName}
              maxLength={40}
              onChange={(e) => setDraftName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') saveVendorName();
              }}
              autoFocus
            />
            <button type="button" className="btn btn-ink btn-sm" onClick={saveVendorName}>
              Save
            </button>
          </div>
        )}
      </div>

      {/* Zero-Spam Privacy Guarantee Strip */}
      <div className="privacy-strip">
        <ShieldCheck size={16} />
        <span>
          <strong>Zero-spam arena:</strong> Buyer identity &amp; phone remain hidden. Check each
          ticket&apos;s reliability badge before bidding.
        </span>
      </div>

      {/* Won Deal Passes (with Live 10:00 Handshake Chat + Report No-Show) */}
      {wonBounties.map((b) =>
        b.dealPass ? (
          <DealPassCard
            key={b.id}
            dealPass={b.dealPass}
            buyerTrust={b.buyerTrust}
            now={now}
            vendorId={vendorIdentity.id}
            perspective="vendor"
            onReportNoShow={onReportNoShow}
            onBountyUpdated={onBountyUpdated}
          />
        ) : null
      )}

      {/* Live Feed of Active Bounty Tickets */}
      {activeBounties.length === 0 ? (
        <div className="empty-box">
          <div className="empty-title">No active bounties right now</div>
          <p className="empty-sub">
            Switch to Buyer mode to launch a new 15-minute bounty ticket or reset the seeded live
            feed.
          </p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void onResetDemo()}>
            <RotateCcw size={14} />
            Restore Live Seed Bounties
          </button>
        </div>
      ) : (
        <div className="stack-md">
          {activeBounties.map((bounty) => {
            const remainingMs = Math.max(0, bounty.expiresAt - now);
            const progressPct = Math.max(0, Math.min(100, (remainingMs / BOUNTY_TOTAL_MS) * 100));
            const isUrgent = remainingMs < URGENT_THRESHOLD_MS;
            const latestOwnOffer =
              bounty.ownOffers && bounty.ownOffers.length > 0
                ? bounty.ownOffers[bounty.ownOffers.length - 1]
                : null;
            const trust = bounty.buyerTrust;

            return (
              <article
                key={bounty.id}
                className={`ticket${isUrgent ? ' urgent' : ''}`}
                id={`vendor-ticket-${bounty.id}`}
              >
                <div className="ticket-progress-track">
                  <div className="ticket-progress-fill" style={{ width: `${progressPct}%` }} />
                </div>

                <div className="ticket-section">
                  <div className="ticket-top-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                      <span className={`chip${isUrgent ? ' chip-coral' : ' chip-sky'}`}>
                        {bounty.category}
                      </span>
                      <span className="ticket-id">#{bounty.id}</span>
                    </div>
                    <TicketTimer
                      status={bounty.status}
                      expiresAt={bounty.expiresAt}
                      now={now}
                    />
                  </div>

                  {/* Crisp Buyer Reliability Trust Pill */}
                  <div style={{ marginBottom: 8 }}>
                    <span
                      className={`trust-pill tier-${trust.tier}`}
                      id={`trust-pill-${bounty.id}`}
                    >
                      {trust.tier === 'warning' || trust.tier === 'blocked' ? (
                        <AlertTriangle size={11} strokeWidth={2.5} />
                      ) : trust.tier === 'verified' ? (
                        <ShieldCheck size={11} strokeWidth={2.5} />
                      ) : (
                        <UserCheck size={11} strokeWidth={2.3} />
                      )}
                      <span>{trust.label}</span>
                    </span>
                  </div>

                  <h2 className="ticket-title">{bounty.title}</h2>

                  <div className="spec-grid" style={{ marginTop: 12 }}>
                    <div className="spec-cell">
                      <span className="spec-key">
                        <IndianRupee size={10} />
                        Max Budget
                      </span>
                      <div className="spec-val price tabular">{formatINR(bounty.maxBudget)}</div>
                    </div>
                    <div className="spec-cell">
                      <span className="spec-key">
                        <MapPin size={10} />
                        Location
                      </span>
                      <div className="spec-val">{bounty.location}</div>
                    </div>
                    <div className="spec-cell">
                      <span className="spec-key">
                        <Calendar size={10} />
                        Deadline
                      </span>
                      <div className="spec-val">{bounty.deadline}</div>
                    </div>
                  </div>

                  <div className="tag-row">
                    {bounty.mustHaves.map((tag) => (
                      <span key={tag} className="chip-tag">
                        {tag}
                      </span>
                    ))}
                  </div>

                  {latestOwnOffer && (
                    <div
                      style={{
                        marginTop: 12,
                        padding: '9px 11px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1.5px solid var(--sky-border)',
                        background: 'var(--sky-tint)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        fontSize: 12.5,
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600, color: 'var(--sky-dark)' }}>
                        <Check size={14} strokeWidth={2.8} />
                        Your offer live: <strong className="tabular">{formatINR(latestOwnOffer.price)}</strong>
                        {latestOwnOffer.perks.length > 0 && ` • ${latestOwnOffer.perks.length} perks`}
                      </span>
                      <span className="kicker" style={{ color: 'var(--ink)' }}>
                        {latestOwnOffer.status}
                      </span>
                    </div>
                  )}
                </div>

                <div className="ticket-perforation" />

                <div className="ticket-section-tight pressure-bar">
                  <div className="pressure-stats tabular">
                    <span>
                      {bounty.market.offerCount}{' '}
                      {bounty.market.offerCount === 1 ? 'offer' : 'offers'} in
                    </span>
                    {bounty.market.lowestOfferPrice !== null ? (
                      <>
                        <span className="pressure-sep">•</span>
                        <span>
                          Current lowest:{' '}
                          <span className="pressure-highlight">
                            {formatINR(bounty.market.lowestOfferPrice)}
                          </span>
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="pressure-sep">•</span>
                        <span style={{ color: 'var(--muted)', fontSize: 12.5 }}>Open field</span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    className={`btn btn-sm ${isUrgent ? 'btn-ink' : 'btn-primary'}`}
                    onClick={() => setActiveTicket(bounty)}
                  >
                    <Send size={13} />
                    {latestOwnOffer ? 'Outbid' : 'Submit Offer'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {closedCount > 0 && (
        <div style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'center', paddingTop: 4 }} className="tabular">
          {closedCount} closed or expired {closedCount === 1 ? 'ticket' : 'tickets'} hidden from the live arena.
        </div>
      )}

      {activeTicket && (
        <OfferSheet
          bounty={bounties.find((b) => b.id === activeTicket.id) || activeTicket}
          vendorIdentity={vendorIdentity}
          now={now}
          onClose={() => setActiveTicket(null)}
          onSubmitted={(updated) => {
            onOfferSubmitted(updated);
            setActiveTicket(null);
          }}
        />
      )}
    </div>
  );
}
