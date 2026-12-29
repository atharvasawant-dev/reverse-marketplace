import { useState, type FormEvent } from 'react';
import { Check, IndianRupee, Plus, Send, ShieldCheck, X } from 'lucide-react';
import type { BountyTicket } from '../types';
import { PERK_SUGGESTIONS, PITCH_PLACEHOLDERS, formatINR, safeFetchJson } from '../utils';
import { TicketTimer } from './TicketTimer';

interface OfferSheetProps {
  bounty: BountyTicket;
  vendorIdentity: {
    id: string;
    name: string;
    handle: string;
    neighborhood: string;
  };
  now: number;
  onClose: () => void;
  onSubmitted: (bounty: BountyTicket) => void;
}

export function OfferSheet({
  bounty,
  vendorIdentity,
  now,
  onClose,
  onSubmitted,
}: OfferSheetProps) {
  const lowestPrice = bounty.market.lowestOfferPrice;
  const suggestedStart =
    lowestPrice !== null
      ? Math.max(Math.round(bounty.maxBudget * 0.55), lowestPrice - (bounty.maxBudget >= 10000 ? 200 : 100))
      : Math.round(bounty.maxBudget * 0.92);

  const [priceInput, setPriceInput] = useState(String(suggestedStart));
  const [selectedPerks, setSelectedPerks] = useState<string[]>([]);
  const [customPerk, setCustomPerk] = useState('');
  const [pitch, setPitch] = useState('');
  const [vendorName, setVendorName] = useState(vendorIdentity.name);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggestions =
    PERK_SUGGESTIONS[bounty.category] || PERK_SUGGESTIONS['Custom Service'];

  const numericPrice = Math.round(Number(priceInput));
  const isPriceValid =
    Number.isFinite(numericPrice) && numericPrice >= 1 && numericPrice <= bounty.maxBudget;
  const overBudget = Number.isFinite(numericPrice) && numericPrice > bounty.maxBudget;
  const deltaUnder = bounty.maxBudget - (Number.isFinite(numericPrice) ? numericPrice : 0);
  const pitchLength = pitch.length;
  const isPitchValid = pitch.trim().length > 0 && pitchLength <= 80;
  const canSubmit = isPriceValid && isPitchValid && vendorName.trim().length > 0 && !isSubmitting;

  function togglePerk(perk: string) {
    if (selectedPerks.includes(perk)) {
      setSelectedPerks(selectedPerks.filter((p) => p !== perk));
      return;
    }
    if (selectedPerks.length >= 3) return;
    setSelectedPerks([...selectedPerks, perk]);
  }

  function addCustomPerk() {
    const cleaned = customPerk.trim().slice(0, 26);
    if (!cleaned || selectedPerks.length >= 3) return;
    if (selectedPerks.some((p) => p.toLowerCase() === cleaned.toLowerCase())) {
      setCustomPerk('');
      return;
    }
    setSelectedPerks([...selectedPerks, cleaned]);
    setCustomPerk('');
  }

  function setQuickPrice(amount: number) {
    const safe = Math.max(100, Math.min(bounty.maxBudget, Math.round(amount)));
    setPriceInput(String(safe));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    setError(null);
    setIsSubmitting(true);

    try {
      const result = await safeFetchJson<{ bounty?: BountyTicket }>(
        `/api/bounties/${bounty.id}/offers`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vendorId: vendorIdentity.id,
            vendorName: vendorName.trim(),
            vendorHandle: vendorName
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '.')
              .replace(/^\.+|\.+$/g, ''),
            neighborhood: vendorIdentity.neighborhood,
            price: numericPrice,
            perks: selectedPerks,
            pitch: pitch.trim(),
          }),
        }
      );
      if (!result.ok || !result.data.bounty) {
        throw new Error(result.error || 'Could not submit offer.');
      }
      onSubmitted(result.data.bounty);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit offer.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="offer-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="sheet-panel" onSubmit={handleSubmit}>
        <div className="sheet-header">
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <span className="chip chip-sky">SUBMIT OFFER</span>
              <span className="ticket-id">#{bounty.id}</span>
            </div>
            <h2 id="offer-sheet-title" className="ticket-title" style={{ fontSize: 18 }}>
              {bounty.title}
            </h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <TicketTimer status={bounty.status} expiresAt={bounty.expiresAt} now={now} />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ padding: 6 }}
              onClick={onClose}
              aria-label="Close offer sheet"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="sheet-body">
          {/* Anonymized Pressure Reminder */}
          <div className="privacy-strip">
            <ShieldCheck size={16} />
            <span className="tabular">
              Max cap: <strong>{formatINR(bounty.maxBudget)}</strong>
              {lowestPrice !== null
                ? ` • ${bounty.market.offerCount} in • Current lowest: ${formatINR(lowestPrice)}`
                : ' • No offers yet — be the first'}
            </span>
          </div>

          {/* 1. Price Input with Strict Max Cap */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label htmlFor="offer-price-input" className="section-label">
                Your Offer Price
              </label>
              <div style={{ display: 'flex', gap: 5 }}>
                {lowestPrice !== null && (
                  <button
                    type="button"
                    className="perk-option"
                    style={{ padding: '3px 8px', fontSize: 11 }}
                    onClick={() =>
                      setQuickPrice(lowestPrice - (bounty.maxBudget >= 10000 ? 250 : 100))
                    }
                  >
                    Beat Lowest
                  </button>
                )}
                <button
                  type="button"
                  className="perk-option"
                  style={{ padding: '3px 8px', fontSize: 11 }}
                  onClick={() => setQuickPrice(bounty.maxBudget * 0.9)}
                >
                  −10%
                </button>
                <button
                  type="button"
                  className="perk-option"
                  style={{ padding: '3px 8px', fontSize: 11 }}
                  onClick={() => setQuickPrice(bounty.maxBudget)}
                >
                  Max Cap
                </button>
              </div>
            </div>

            <div className={`price-input-wrap${overBudget ? ' invalid' : ''}`}>
              <IndianRupee size={22} className="price-currency" strokeWidth={2.5} />
              <input
                id="offer-price-input"
                type="number"
                inputMode="numeric"
                className="price-input"
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                min={1}
                placeholder={String(suggestedStart)}
                required
              />
            </div>

            <div className={`price-feedback tabular ${overBudget ? 'error' : 'good'}`}>
              <span>
                {overBudget
                  ? `Cannot exceed buyer's max budget of ${formatINR(bounty.maxBudget)}`
                  : isPriceValid
                  ? `${formatINR(deltaUnder)} under max budget`
                  : 'Enter a valid offer price'}
              </span>
              {lowestPrice !== null && isPriceValid && numericPrice < lowestPrice && (
                <span>New lowest bid</span>
              )}
            </div>
          </div>

          {/* 2. Value Perks (Max 3) */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span className="section-label">Value Perks (Up to 3)</span>
              <span className="char-counter">{selectedPerks.length}/3</span>
            </div>

            <div className="perk-selector-grid">
              {suggestions.map((perk) => {
                const selected = selectedPerks.includes(perk);
                const disabled = !selected && selectedPerks.length >= 3;
                return (
                  <button
                    key={perk}
                    type="button"
                    className={`perk-option${selected ? ' selected' : ''}`}
                    disabled={disabled}
                    onClick={() => togglePerk(perk)}
                  >
                    {selected ? '✓ ' : '+ '}
                    {perk}
                  </button>
                );
              })}
            </div>

            {/* Render any custom perks selected outside suggestions */}
            {selectedPerks.filter((p) => !suggestions.includes(p)).length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {selectedPerks
                  .filter((p) => !suggestions.includes(p))
                  .map((perk) => (
                    <span key={perk} className="perk-chip">
                      <Check size={11} strokeWidth={2.8} />
                      {perk}
                      <button
                        type="button"
                        onClick={() => togglePerk(perk)}
                        aria-label={`Remove ${perk}`}
                        style={{ display: 'inline-flex', color: 'var(--sky-dark)' }}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
              </div>
            )}

            {selectedPerks.length < 3 && (
              <div className="custom-perk-row">
                <input
                  className="text-input"
                  placeholder="Add a custom perk (max 26 chars)"
                  value={customPerk}
                  maxLength={26}
                  onChange={(e) => setCustomPerk(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomPerk();
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={addCustomPerk}
                  disabled={!customPerk.trim()}
                >
                  <Plus size={14} />
                  Add
                </button>
              </div>
            )}
          </div>

          {/* 3. One-Line Pitch (Strictly capped at 80 chars) */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label htmlFor="offer-pitch-input" className="section-label">
                1-Line Pitch (No essays)
              </label>
              <span className={`char-counter${pitchLength > 80 ? ' over' : ''}`}>
                {pitchLength}/80
              </span>
            </div>
            <input
              id="offer-pitch-input"
              className={`text-input${pitchLength > 80 ? ' invalid' : ''}`}
              placeholder={
                PITCH_PLACEHOLDERS[bounty.category] ||
                PITCH_PLACEHOLDERS['Custom Service']
              }
              value={pitch}
              onChange={(e) => setPitch(e.target.value)}
              required
            />
          </div>

          {/* Studio / Vendor Display Name */}
          <div>
            <label htmlFor="offer-vendor-name" className="section-label" style={{ display: 'block', marginBottom: 6 }}>
              Bidding As
            </label>
            <input
              id="offer-vendor-name"
              className="text-input"
              value={vendorName}
              maxLength={40}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder="Your business or studio name"
              required
            />
          </div>

          {error && (
            <div
              role="alert"
              style={{
                padding: '9px 12px',
                borderRadius: 'var(--radius-sm)',
                border: '1.5px solid var(--coral-dark)',
                background: 'var(--coral-tint)',
                color: 'var(--coral-dark)',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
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
            id="submit-offer-btn"
            className="btn btn-primary"
            style={{ flex: 1 }}
            disabled={!canSubmit}
          >
            <Send size={15} />
            {isSubmitting
              ? 'Sending…'
              : overBudget
              ? 'Over Max Budget'
              : `Lock Bid • ${isPriceValid ? formatINR(numericPrice) : '—'}`}
          </button>
        </div>
      </form>
    </div>
  );
}
