import { useMemo, useState } from 'react';
import { Check, Copy, Mail, MapPin, Phone, ShieldCheck, Star, Calendar } from 'lucide-react';
import type { DealPass } from '../types';
import { formatINR } from '../utils';

interface DealPassCardProps {
  dealPass: DealPass;
  onNewBounty?: () => void;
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
  onNewBounty,
  perspective = 'buyer',
}: DealPassCardProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const bars = useMemo(() => buildBarcode(dealPass.bookingCode), [dealPass.bookingCode]);

  const lockedDate = new Date(dealPass.lockedAt).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  async function copyValue(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // Clipboard may be restricted in some environments
    }
  }

  return (
    <article className="deal-pass" id={`deal-pass-${dealPass.bookingCode}`}>
      <div className="deal-pass-band">
        <div className="deal-pass-title">
          <ShieldCheck size={16} strokeWidth={2.5} color="#0EA5E9" />
          <span>{perspective === 'vendor' ? 'Winning Deal Pass' : 'Confirmed Deal Pass'}</span>
        </div>
        <button
          type="button"
          className="deal-pass-code"
          onClick={() => copyValue('code', dealPass.bookingCode)}
          title="Copy booking code"
        >
          {copiedField === 'code' ? 'COPIED' : dealPass.bookingCode}
        </button>
      </div>

      <div className="ticket-section stack-sm">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <span className="chip chip-sky">{dealPass.category}</span>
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

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 4, fontSize: 13, color: 'var(--ink-secondary)' }}>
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

      <div className="ticket-section stack-sm">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div>
            <div className="section-label">Fulfilling Business</div>
            <div className="offer-vendor-name" style={{ marginTop: 2 }}>
              {dealPass.vendorName}
            </div>
            <div className="offer-meta">
              <span>@{dealPass.vendorHandle}</span>
              <span>•</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <Star size={12} fill="#0B1220" stroke="#0B1220" />
                {dealPass.rating.toFixed(1)}
              </span>
              <span>•</span>
              <span className="tabular">{dealPass.completedDeals} deals</span>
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

        <div className="deal-contact-box" style={{ marginTop: 6 }}>
          <div className="section-label" style={{ color: 'var(--sky-dark)' }}>
            Unlocked Vendor Contact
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
              onClick={() => copyValue('phone', dealPass.vendorPhone)}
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
              onClick={() => copyValue('email', dealPass.vendorEmail)}
            >
              {dealPass.vendorEmail}
              {copiedField === 'email' ? <Check size={13} color="#0284C7" /> : <Copy size={13} color="#5B6475" />}
            </button>
          </div>
        </div>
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
          {onNewBounty ? (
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
