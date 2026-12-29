import { useState } from 'react';
import { Check, Lock, ShieldCheck, X } from 'lucide-react';
import type { BountyTicket, BuyerOffer } from '../types';
import { TOKEN_AMOUNT_INR, formatINR } from '../utils';

interface TokenConfirmSheetProps {
  bounty: BountyTicket;
  offer: BuyerOffer;
  onClose: () => void;
  onConfirm: (paymentMethod: string) => Promise<void>;
}

const UPI_METHODS = [
  { id: 'GPay', label: 'Google Pay' },
  { id: 'PhonePe', label: 'PhonePe' },
  { id: 'UPI', label: 'UPI ID' },
];

export function TokenConfirmSheet({
  bounty,
  offer,
  onClose,
  onConfirm,
}: TokenConfirmSheetProps) {
  const [method, setMethod] = useState('GPay');
  const [isPaying, setIsPaying] = useState(false);

  const balanceDue = Math.max(0, offer.price - TOKEN_AMOUNT_INR);

  async function handlePay() {
    setIsPaying(true);
    try {
      await onConfirm(method);
    } finally {
      setIsPaying(false);
    }
  }

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="token-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isPaying) onClose();
      }}
    >
      <div className="sheet-panel" id="token-confirm-sheet">
        <div className="sheet-header">
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <span className="chip chip-sky tabular">
                ₹{TOKEN_AMOUNT_INR} REFUNDABLE TOKEN
              </span>
            </div>
            <h2 id="token-sheet-title" className="ticket-title" style={{ fontSize: 19 }}>
              Lock {offer.vendorName}
            </h2>
            <p style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 2 }}>
              {bounty.title}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: 6 }}
            onClick={onClose}
            disabled={isPaying}
            aria-label="Close token sheet"
          >
            <X size={18} />
          </button>
        </div>

        <div className="sheet-body">
          {/* Bill Breakdown */}
          <div className="token-summary-box">
            <div className="token-row">
              <span style={{ color: 'var(--muted)' }}>Locked Offer Price</span>
              <span className="tabular" style={{ fontWeight: 700 }}>{formatINR(offer.price)}</span>
            </div>
            <div className="token-row">
              <span style={{ color: 'var(--sky-dark)', fontWeight: 600 }}>Token Held Today (Simulated UPI)</span>
              <span className="tabular" style={{ color: 'var(--sky-dark)', fontWeight: 700 }}>
                −{formatINR(TOKEN_AMOUNT_INR)}
              </span>
            </div>
            <div className="token-row token-total">
              <span>Balance Due to Vendor</span>
              <span className="tabular" style={{ fontSize: 18 }}>{formatINR(balanceDue)}</span>
            </div>
          </div>

          <div className="privacy-strip">
            <ShieldCheck size={17} />
            <span>
              <strong>₹49 is deducted from your final bill. Forfeited to the vendor if you no-show.</strong>
            </span>
          </div>

          <div>
            <span className="section-label" style={{ display: 'block', marginBottom: 8 }}>
              1-Tap UPI Method (Demo)
            </span>
            <div className="upi-grid" role="radiogroup" aria-label="Select UPI method">
              {UPI_METHODS.map((m) => {
                const selected = method === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`upi-option${selected ? ' selected' : ''}`}
                    onClick={() => setMethod(m.id)}
                  >
                    {selected && <Check size={13} strokeWidth={2.8} />}
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <p style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.45 }}>
            Right after locking, a live <strong>10:00 Handshake Chat</strong> opens inside your Deal Pass
            so you can confirm details without sharing your phone number.
          </p>
        </div>

        <div className="sheet-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isPaying}>
            Back
          </button>
          <button
            type="button"
            id="confirm-token-pay-btn"
            className="btn btn-primary"
            style={{ flex: 1 }}
            disabled={isPaying}
            onClick={() => void handlePay()}
          >
            <Lock size={14} />
            {isPaying ? 'Confirming UPI…' : `Pay ₹${TOKEN_AMOUNT_INR} & Lock Deal`}
          </button>
        </div>
      </div>
    </div>
  );
}
