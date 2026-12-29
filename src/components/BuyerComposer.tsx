import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  IndianRupee,
  MapPin,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import type { BountyTicket, BuyerStatus, ParsedDraft, SanityResult } from '../types';
import { QUICK_PROMPTS, formatINR, safeFetchJson } from '../utils';
import { OtpModal } from './OtpModal';

interface BuyerComposerProps {
  buyerId: string;
  buyerStatus: BuyerStatus | null;
  onBuyerStatusUpdated: (status: BuyerStatus) => void;
  onLaunched: (bounty: BountyTicket) => void;
  onCancel?: () => void;
}

const CATEGORIES = [
  'Bakery & Catering',
  'Boutique Stay',
  'Tech & Design',
  'Photography',
  'Events & Decor',
  'Home & Repairs',
  'Custom Service',
];

export function BuyerComposer({
  buyerId,
  buyerStatus,
  onBuyerStatusUpdated,
  onLaunched,
  onCancel,
}: BuyerComposerProps) {
  const [prompt, setPrompt] = useState('');
  const [draft, setDraft] = useState<ParsedDraft | null>(null);
  const [sanity, setSanity] = useState<SanityResult | null>(null);
  const [newTag, setNewTag] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBlocked = Boolean(buyerStatus?.blocked);

  async function runParse(text: string) {
    const cleaned = text.trim();
    if (!cleaned) {
      setError('Describe what you need in one sentence to build your Bounty Ticket.');
      return;
    }
    setError(null);
    setSanity(null);
    setIsParsing(true);
    try {
      const result = await safeFetchJson<{ parsed?: ParsedDraft; sanity?: SanityResult }>(
        '/api/parse',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: cleaned }),
        }
      );
      if (!result.ok || !result.data.parsed) {
        throw new Error(result.error || 'Could not parse your request.');
      }
      setDraft(result.data.parsed);
      setSanity(result.data.sanity || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach parser server.');
    } finally {
      setIsParsing(false);
    }
  }

  async function launchDraft(activeDraft: ParsedDraft, verifiedOverride = false) {
    setError(null);
    setIsLaunching(true);
    try {
      // Run live AI Sanity Check against the possibly edited draft before OTP or launch
      const checkRes = await safeFetchJson<{ sanity?: SanityResult }>('/api/sanity-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(activeDraft),
      });
      if (checkRes.ok && checkRes.data.sanity && !checkRes.data.sanity.ok) {
        setSanity(checkRes.data.sanity);
        return;
      }
      setSanity(checkRes.data.sanity || null);

      // Gate first-time buyers behind simulated 1-step Phone OTP
      if (!verifiedOverride && !buyerStatus?.otpVerified) {
        setShowOtpModal(true);
        return;
      }

      const result = await safeFetchJson<{
        bounty?: BountyTicket;
        code?: string;
        sanity?: SanityResult;
      }>('/api/bounties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...activeDraft, buyerId }),
      });

      if (!result.ok || !result.data.bounty) {
        if (result.data.code === 'OTP_REQUIRED') {
          setShowOtpModal(true);
          return;
        }
        if (result.data.sanity && !result.data.sanity.ok) {
          setSanity(result.data.sanity);
          return;
        }
        throw new Error(result.error || 'Failed to launch bounty ticket.');
      }

      onLaunched(result.data.bounty);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to launch bounty ticket.');
    } finally {
      setIsLaunching(false);
    }
  }

  function handleQuickPrompt(text: string) {
    setPrompt(text);
    void runParse(text);
  }

  function handleAddTag() {
    if (!draft) return;
    const tag = newTag.trim().slice(0, 22);
    if (!tag) return;
    if (draft.mustHaves.length >= 6) return;
    if (draft.mustHaves.some((t) => t.toLowerCase() === tag.toLowerCase())) {
      setNewTag('');
      return;
    }
    setDraft({ ...draft, mustHaves: [...draft.mustHaves, tag] });
    setNewTag('');
  }

  function handleRemoveTag(tagToRemove: string) {
    if (!draft) return;
    setDraft({
      ...draft,
      mustHaves: draft.mustHaves.filter((t) => t !== tagToRemove),
    });
  }

  function handleLaunchSubmit(e: FormEvent) {
    e.preventDefault();
    if (!draft || isBlocked) return;
    void launchDraft(draft);
  }

  function applySuggestedBudget(amount: number) {
    if (!draft) return;
    const updated = { ...draft, maxBudget: amount };
    setDraft(updated);
    setSanity(null);
    // Re-check immediately so the Coral warning clears cleanly if now realistic
    void safeFetchJson<{ sanity?: SanityResult }>('/api/sanity-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    }).then((res) => {
      if (res.ok && res.data.sanity) setSanity(res.data.sanity);
    });
  }

  return (
    <section className="stack-md" aria-label="Create a bounty ticket">
      <div className="page-header">
        <div>
          <h1 className="page-title">Post a 15-min bounty</h1>
          <p className="page-subtitle">
            One sentence in. Businesses compete live—your number stays private.
          </p>
        </div>
        {onCancel && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
            <X size={15} />
            Close
          </button>
        )}
      </div>

      {/* Blocked Buyer Banner (2 No-Show Strikes) */}
      {isBlocked && (
        <div role="alert" className="blocked-banner" id="buyer-blocked-banner">
          <AlertTriangle size={18} strokeWidth={2.5} />
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14 }}>
              Account blocked from posting ({buyerStatus?.noShowStrikes ?? 2} no-show strikes)
            </div>
            <p style={{ fontSize: 12.5, marginTop: 2 }}>
              Vendors reported 2 no-shows on your locked deals. Reset demo data in the footer to test fresh.
            </p>
          </div>
        </div>
      )}

      {/* Step 1: Natural Language Prompt */}
      <div className="composer-card">
        <div className="composer-body">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <label htmlFor="bounty-prompt-input" className="section-label">
              What do you need?
            </label>
            {buyerStatus?.otpVerified && !isBlocked && (
              <span className="chip chip-sky" style={{ padding: '2px 7px', fontSize: 10.5 }}>
                <ShieldCheck size={11} />
                OTP Verified
              </span>
            )}
          </div>
          <textarea
            id="bounty-prompt-input"
            className="composer-textarea"
            placeholder="e.g., Need an eggless birthday cake + dessert table for 15 people in Borivali under ₹3,500 by Saturday evening"
            value={prompt}
            disabled={isBlocked}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                void runParse(prompt);
              }
            }}
          />
          <div className="prompt-chips" role="group" aria-label="Quick example prompts">
            {QUICK_PROMPTS.map((item) => (
              <button
                key={item.label}
                type="button"
                className="prompt-chip"
                disabled={isBlocked}
                onClick={() => handleQuickPrompt(item.text)}
              >
                <Sparkles size={12} color="#0284C7" />
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div className="composer-footer">
          <span style={{ fontSize: 12, color: 'var(--muted)' }}>
            {draft
              ? 'Sanity-checked before launch. Zero spam calls.'
              : 'Anti-prank check active. Phone stays hidden.'}
          </span>
          <button
            type="button"
            id="parse-bounty-btn"
            className="btn btn-ink btn-sm"
            disabled={isParsing || !prompt.trim() || isBlocked}
            onClick={() => void runParse(prompt)}
          >
            {isParsing ? 'Checking…' : draft ? 'Re-parse' : 'Build Ticket'}
            <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* Inline AI Sanity Check Coral Warning */}
      {sanity && !sanity.ok && (
        <div role="alert" className="sanity-warning" id="sanity-check-warning">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
            <AlertTriangle size={17} strokeWidth={2.5} style={{ flexShrink: 0, marginTop: 1 }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13.5 }}>
                Sanity check blocked this bounty
              </div>
              <p style={{ fontSize: 13, marginTop: 2, lineHeight: 1.4 }}>{sanity.reason}</p>
              {sanity.suggestion && (
                <p style={{ fontSize: 12, opacity: 0.9, marginTop: 4 }}>{sanity.suggestion}</p>
              )}
              {sanity.suggestedMinBudget && (
                <button
                  type="button"
                  id="apply-suggested-budget-btn"
                  className="btn btn-secondary btn-sm"
                  style={{
                    marginTop: 8,
                    borderColor: 'var(--coral-dark)',
                    color: 'var(--coral-dark)',
                    boxShadow: '2px 2px 0px var(--coral-dark)',
                  }}
                  onClick={() => applySuggestedBudget(sanity.suggestedMinBudget!)}
                >
                  Adjust Cap to {formatINR(sanity.suggestedMinBudget)}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="alert-coral">
          {error}
        </div>
      )}

      {/* Step 2: Editable Structured Bounty Ticket Preview */}
      {draft && (
        <form
          onSubmit={handleLaunchSubmit}
          className={`ticket${sanity && !sanity.ok ? ' urgent' : ''}`}
          id="draft-bounty-ticket"
        >
          <div className="ticket-progress-track">
            <div className="ticket-progress-fill" style={{ width: '100%' }} />
          </div>

          <div className="ticket-section stack-sm">
            <div className="ticket-top-row" style={{ marginBottom: 4 }}>
              <span className={`chip${sanity && !sanity.ok ? ' chip-coral' : ' chip-sky'}`}>
                {sanity && !sanity.ok ? 'NEEDS ADJUSTMENT' : 'DRAFT TICKET'}
              </span>
              <span className="kicker tabular">CLOCK STARTS AT 15:00</span>
            </div>

            <div className="field-box">
              <label htmlFor="draft-title" className="field-label">
                Ticket Title
              </label>
              <input
                id="draft-title"
                className="field-input"
                value={draft.title}
                onChange={(e) => {
                  setDraft({ ...draft, title: e.target.value });
                  if (sanity && !sanity.ok) setSanity(null);
                }}
                placeholder="Concise summary of your request"
                required
              />
            </div>

            <div className="constraint-grid">
              <div className="field-box">
                <label htmlFor="draft-budget" className="field-label">
                  <IndianRupee size={11} />
                  Max Budget (Hard Cap)
                </label>
                <input
                  id="draft-budget"
                  type="number"
                  min={50}
                  max={5000000}
                  step={50}
                  className="field-input tabular"
                  value={draft.maxBudget}
                  onChange={(e) => {
                    setDraft({ ...draft, maxBudget: Math.max(0, Number(e.target.value)) });
                    if (sanity && !sanity.ok) setSanity(null);
                  }}
                  required
                />
              </div>

              <div className="field-box">
                <label htmlFor="draft-location" className="field-label">
                  <MapPin size={11} />
                  Location
                </label>
                <input
                  id="draft-location"
                  className="field-input"
                  value={draft.location}
                  onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                  required
                />
              </div>

              <div className="field-box">
                <label htmlFor="draft-deadline" className="field-label">
                  <Calendar size={11} />
                  Deadline
                </label>
                <input
                  id="draft-deadline"
                  className="field-input"
                  value={draft.deadline}
                  onChange={(e) => setDraft({ ...draft, deadline: e.target.value })}
                  required
                />
              </div>

              <div className="field-box">
                <label htmlFor="draft-category" className="field-label">
                  <Tag size={11} />
                  Category
                </label>
                <select
                  id="draft-category"
                  className="field-select"
                  value={draft.category}
                  onChange={(e) => {
                    setDraft({ ...draft, category: e.target.value });
                    if (sanity && !sanity.ok) setSanity(null);
                  }}
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ marginTop: 4 }}>
              <span className="section-label" style={{ display: 'block', marginBottom: 6 }}>
                Must-Have Tags ({draft.mustHaves.length}/6)
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {draft.mustHaves.map((tag) => (
                  <span key={tag} className="chip-tag">
                    {tag}
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      aria-label={`Remove ${tag}`}
                      style={{ display: 'inline-flex', color: 'var(--muted)' }}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
                {draft.mustHaves.length < 6 && (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <input
                      className="text-input"
                      style={{ padding: '3px 8px', width: 118, fontSize: 12 }}
                      placeholder="+ add tag"
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTag();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '4px 7px' }}
                      onClick={handleAddTag}
                      aria-label="Add tag"
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="ticket-perforation" />

          <div className="ticket-section-tight pressure-bar" style={{ gap: 10 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setDraft(null);
                setSanity(null);
                setError(null);
              }}
            >
              <RotateCcw size={13} />
              Clear
            </button>
            <button
              type="submit"
              id="launch-bounty-btn"
              className="btn btn-primary"
              disabled={isLaunching || isBlocked || Boolean(sanity && !sanity.ok)}
            >
              {isLaunching
                ? 'Launching…'
                : sanity && !sanity.ok
                ? 'Fix Request First'
                : !buyerStatus?.otpVerified
                ? `Verify & Launch • ${formatINR(draft.maxBudget)}`
                : `Launch • Cap ${formatINR(draft.maxBudget)}`}
              <ArrowRight size={15} />
            </button>
          </div>
        </form>
      )}

      {showOtpModal && draft && (
        <OtpModal
          buyerId={buyerId}
          onClose={() => setShowOtpModal(false)}
          onVerified={(status) => {
            setShowOtpModal(false);
            onBuyerStatusUpdated(status);
            void launchDraft(draft, true);
          }}
        />
      )}
    </section>
  );
}
