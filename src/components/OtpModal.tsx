import { useState, type FormEvent } from 'react';
import { Lock, ShieldCheck, Smartphone, X } from 'lucide-react';
import type { BuyerStatus } from '../types';
import { safeFetchJson } from '../utils';

interface OtpModalProps {
  buyerId: string;
  onClose: () => void;
  onVerified: (status: BuyerStatus) => void;
}

export function OtpModal({ buyerId, onClose, onVerified }: OtpModalProps) {
  const [phone, setPhone] = useState('98204 51209');
  const [otp, setOtp] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const phoneDigits = phone.replace(/\D/g, '');
  const otpDigits = otp.replace(/\D/g, '');
  const canSubmit = phoneDigits.length >= 10 && otpDigits.length === 4 && !isSubmitting;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null);
    setIsSubmitting(true);

    try {
      const result = await safeFetchJson<{ buyerStatus?: BuyerStatus }>(
        '/api/buyer/verify-otp',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            buyerId,
            phone: phoneDigits,
            otp: otpDigits,
          }),
        }
      );
      if (!result.ok || !result.data.buyerStatus) {
        throw new Error(result.error || 'Could not verify OTP.');
      }
      onVerified(result.data.buyerStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify OTP.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="otp-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="sheet-panel" id="otp-verify-modal" onSubmit={handleSubmit}>
        <div className="sheet-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <span className="chip chip-sky">FIRST-TIME CHECK</span>
            </div>
            <h2 id="otp-modal-title" className="ticket-title" style={{ fontSize: 19 }}>
              Quick 1-step phone verify
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: 6 }}
            onClick={onClose}
            aria-label="Close OTP verification"
          >
            <X size={18} />
          </button>
        </div>

        <div className="sheet-body">
          <div className="privacy-strip">
            <ShieldCheck size={17} />
            <span>
              <strong>Your number is strictly hidden from vendors—used only to prevent spam.</strong>
            </span>
          </div>

          <div>
            <label htmlFor="otp-phone-input" className="section-label" style={{ display: 'block', marginBottom: 6 }}>
              Mobile Number (+91)
            </label>
            <div className="phone-input-wrap">
              <Smartphone size={16} color="#5B6475" />
              <span className="phone-prefix tabular">+91</span>
              <input
                id="otp-phone-input"
                type="tel"
                inputMode="numeric"
                className="phone-input tabular"
                value={phone}
                onChange={(e) => setPhone(e.target.value.slice(0, 14))}
                placeholder="98204 51209"
                required
              />
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <label htmlFor="otp-code-input" className="section-label">
                4-Digit OTP
              </label>
              <span className="kicker" style={{ color: 'var(--sky-dark)' }}>
                Demo: any 4 digits work
              </span>
            </div>
            <input
              id="otp-code-input"
              type="text"
              inputMode="numeric"
              maxLength={4}
              className="otp-input tabular"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="• • • •"
              autoFocus
              required
            />
          </div>

          {error && (
            <div role="alert" className="alert-coral">
              {error}
            </div>
          )}
        </div>

        <div className="sheet-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            id="confirm-otp-btn"
            className="btn btn-primary"
            style={{ flex: 1 }}
            disabled={!canSubmit}
          >
            <Lock size={14} />
            {isSubmitting ? 'Verifying…' : 'Verify & Launch Bounty'}
          </button>
        </div>
      </form>
    </div>
  );
}
