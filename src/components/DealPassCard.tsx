import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Copy,
  Flag,
  IndianRupee,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Star,
} from 'lucide-react';
import type { BountyTicket, BuyerTrust, DealPass } from '../types';
import { formatINR } from '../utils';
import { HandshakeChat } from './HandshakeChat';

interface DealPassCardProps {
  dealPass: DealPass;
  buyerTrust?: BuyerTrust;
  now: number;
  vendorId?: string;
  onNewBounty?: () => void;
  onReportNoShow?: (bountyId: string) => Promise<void>;
  onBountyUpdated?: (bounty: BountyTicket) => void;
  perspective?: 'buyer' | 'vendor';
}

function buildBarcode(seed: string): number[] {
  const widths: number[] = [];
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let i = 0; i < 32; i++) {
    hash ^= i * 2654435761;
    hash = Math.imul(hash, 16777619);
    const val = Math.abs(hash) % 4;
    widths.push(val === 0 ? 1.5 : val === 1 ? 2.5 : val === 2 ? 3.5 : 1.5);
  }
  return widths;
}

export function DealPassCard({
  dealPass,
  buyerTrust,
  now,
  vendorId = '',
  onNewBounty,
  onReportNoShow,
  onBountyUpdated,
  perspective = 'buyer',
}: DealPassCardProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [reportingNoShow, setReportingNoShow] = useState(false);
  const bars = useMemo(() => buildBarcode(dealPass.bookingCode), [dealPass.bookingCode]);

  const lockedDate = new Date(dealPass.lockedAt).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const isNoShow = dealPass.handshakeStatus === 'NO_SHOW';
  const isCancelled = dealPass.handshakeStatus === 'AUTO_CANCELLED';
  const token = dealPass.token || {
    amount: 49,
    status: 'HELD' as const,
    method: 'UPI',
    paidAt: dealPass.lockedAt,
  };

  async function copyValue(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // Clipboard may be restricted in some environments
    }
  }

  async function handleNoShow() {
    if (!onReportNoShow || reportingNoShow) return;
    setReportingNoShow(true);
    try {
      await onReportNoShow(dealPass.bountyId);
    } finally {
      setReportingNoShow(false);
    }
  }

  return (
    <article
      className={`deal-pass${isNoShow || isCancelled ? ' flagged' : ''}`}
      id={`deal-pass-${dealPass.bookingCode}`}
    >
      <div className="deal-pass-band">
        <div className="deal-pass-title">
          {isNoShow || isCancelled ? (
            <AlertTriangle size={16} strokeWidth={2.5} color="#F43F5E" />
          ) : (
            <ShieldCheck size={16} strokeWidth={2.5} color="#0EA5E9" />
          )}
          <span>
            {isNoShow
              ? 'No-Show Reported'
              : isCancelled
              ? 'Deal Auto-Cancelled'
              : perspective === 'vendor'
              ? 'Winning Deal Pass'
              : 'Confirmed Deal Pass'}
          </span>
        </div>
        <button
          type="button"
          className={`deal-pass-code${isNoShow || isCancelled ? ' coral' : ''}`}
          onClick={() => copyValue('code', dealPass.bookingCode)}
          title="Copy booking code"
        >
          {copiedField === 'code' ? 'COPIED' : dealPass.bookingCode}
        </button>
      </div>

      <div className="ticket-section stack-sm">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className="chip chip-sky">{dealPass.category}</span>
            {perspective === 'vendor' && buyerTrust && (
              <span
                className={`trust-pill tier-${buyerTrust.tier}`}
                id={`deal-buyer-trust-${dealPass.bookingCode}`}
              >
                <ShieldCheck size={11} />
                {buyerTrust.label}
              </span>
            )}
          </div>
          <span className="kicker tabular">LOCKED AT {lockedDate.toUpperCase()}</span>
        </div>

        <h2 className="ticket-title" style={{ marginTop: 4 }}>{dealPass.bountyTitle}</h2>

        <div className="deal-price-row" style={{ marginTop: 6 }}>
          <div>
            <div className="section-label">Locked Price</div>
            <div className="deal-price-big">{formatINR(dealPass.lockedPrice)}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="section-label">Vs Max Budget</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
              <span style={{ fontSize: 13, color: 'var(--muted)', textDecoration: 'line-through' }} className="tabular">
                {formatINR(dealPass.maxBudget)}
              </span>
              {dealPass.savings > 0 && (
                <span className="chip chip-sky tabular">
                  Saved {formatINR(dealPass.savings)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ₹49 Token Ledger Row */}
        <div className={`token-status-strip${token.status === 'FORFEITED' ? ' coral' : token.status === 'REFUNDED' ? ' muted' : ''}`}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700 }} className="tabular">
            <IndianRupee size={12} strokeWidth={2.5} />
            {token.status === 'FORFEITED'
              ? `₹${token.amount} Token Forfeited to Vendor`
              : token.status === 'REFUNDED'
              ? `₹${token.amount} Token Refunded`
              : `₹${token.amount} Token Held (${token.method})`}
          </span>
          <span className="tabular" style={{ fontSize: 12, fontWeight: 600 }}>
            {token.status === 'HELD'
              ? `Balance due: ${formatINR(dealPass.balanceDue)}`
              : token.status === 'FORFEITED'
              ? 'No-show penalty'
              : 'Slot released'}
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 2, fontSize: 13, color: 'var(--ink-secondary)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <MapPin size={14} strokeWidth={2} />
            {dealPass.location}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Calendar size={14} strokeWidth={2} />
            {dealPass.deadline}
          </span>
        </div>
      </div>

      <div className="ticket-perforation" />

      {/* Live 10:00 Handshake Chat */}
      <div className="ticket-section stack-sm">
        <HandshakeChat
          dealPass={dealPass}
          perspective={perspective}
          now={now}
          vendorId={vendorId}
          onBountyPayload={(b) => {
            if (onBountyUpdated) onBountyUpdated(b as BountyTicket);
          }}
        />
      </div>

      <div className="ticket-perforation" />

      {/* Partner Summary & Post-Handshake Contact */}
      <div className="ticket-section stack-sm">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div>
            <div className="section-label">Fulfilling Business</div>
            <div className="offer-vendor-name" style={{ marginTop: 2 }}>
              {dealPass.vendorName}
            </div>
            <div className="offer-meta">
              <span>@{dealPass.vendorHandle}</span>
              <span style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                • <Star size={12} fill="#0B1220" stroke="#0B1220" />
                {dealPass.rating.toFixed(1)}
              </span>
              <span className="tabular" style={{ whiteSpace: 'nowrap' }}>• {dealPass.completedDeals} deals</span>
            </div>
          </div>
          <span className="chip">{dealPass.neighborhood}</span>
        </div>

        <p className="offer-pitch" style={{ marginTop: 2 }}>“{dealPass.pitch}”</p>

        {dealPass.perks.length > 0 && (
          <div className="offer-perks">
            {dealPass.perks.map((perk) => (
              <span key={perk} className="perk-chip">
                <Check size={12} strokeWidth={2.8} />
                {perk}
              </span>
            ))}
          </div>
        )}

        {dealPass.handshakeConfirmed && dealPass.vendorPhone && dealPass.vendorEmail ? (
          <div className="deal-contact-box" style={{ marginTop: 4 }}>
            <div className="section-label" style={{ color: 'var(--sky-dark)' }}>
              Partner Direct Channel (Buyer Phone Still Hidden)
            </div>
            <div className="deal-contact-row">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--muted)' }}>
                <Phone size={14} />
                Phone
              </span>
              <button
                type="button"
                className="deal-contact-val"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                onClick={() => copyValue('phone', dealPass.vendorPhone!)}
              >
                {dealPass.vendorPhone}
                {copiedField === 'phone' ? <Check size={13} color="#0284C7" /> : <Copy size={13} color="#5B6475" />}
              </button>
            </div>
            <div className="deal-contact-row">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--muted)' }}>
                <Mail size={14} />
                Email
              </span>
              <button
                type="button"
                className="deal-contact-val"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                onClick={() => copyValue('email', dealPass.vendorEmail!)}
              >
                {dealPass.vendorEmail}
                {copiedField === 'email' ? <Check size={13} color="#0284C7" /> : <Copy size={13} color="#5B6475" />}
              </button>
            </div>
          </div>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--muted)', paddingTop: 2 }}>
            Phone numbers remain hidden during the 10-minute handshake. Direct partner contact unlocks once the buyer confirms in chat.
          </div>
        )}
      </div>

      <div className="ticket-perforation" />

      <div className="ticket-section-tight pressure-bar">
        <div className="barcode-strip" style={{ width: '100%' }}>
          <div className="barcode-bars" aria-hidden="true">
            {bars.map((w, idx) => (
              <span
                key={idx}
                className="barcode-bar"
                style={{ width: `${w}px`, opacity: idx % 5 === 0 ? 0.65 : 1 }}
              />
            ))}
          </div>

          {perspective === 'vendor' && onReportNoShow && !isNoShow && !isCancelled ? (
            <button
              type="button"
              id={`report-noshow-btn-${dealPass.bookingCode}`}
              className="btn btn-coral-outline btn-sm"
              disabled={reportingNoShow}
              onClick={() => void handleNoShow()}
            >
              <Flag size={13} />
              {reportingNoShow ? 'Reporting…' : 'Report No-Show'}
            </button>
          ) : onNewBounty ? (
            <button type="button" className="btn btn-ink btn-sm" onClick={onNewBounty}>
              New Bounty
            </button>
          ) : (
            <span className="kicker tabular">{dealPass.bookingCode}</span>
          )}
        </div>
      </div>
    </article>
  );
}
