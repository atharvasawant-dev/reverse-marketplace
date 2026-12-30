import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  IndianRupee,
  Loader2,
  LocateFixed,
  MapPin,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { BountyTicket, BuyerStatus, SanityResult } from '../types';
import {
  BOUNTY_CATEGORIES,
  DEADLINE_OPTIONS,
  QUICK_FILL_PRESETS,
  formatINR,
  safeFetchJson,
} from '../utils';
import { OtpModal } from './OtpModal';

interface BuyerComposerProps {
  buyerId: string;
  buyerStatus: BuyerStatus | null;
  onBuyerStatusUpdated: (status: BuyerStatus) => void;
  onLaunched: (bounty: BountyTicket) => void;
  onCancel?: () => void;
}

const MAX_MUST_HAVES = 4;

interface StructuredPayload {
  title: string;
  prompt: string;
  category: string;
  maxBudget: number;
  location: string;
  deadline: string;
  mustHaves: string[];
}

interface NominatimAddress {
  suburb?: string;
  neighbourhood?: string;
  city_district?: string;
  quarter?: string;
  residential?: string;
  hamlet?: string;
  village?: string;
  town?: string;
  city?: string;
  municipality?: string;
  county?: string;
  state_district?: string;
  state?: string;
}

function extractAreaAndCity(address?: NominatimAddress): string | null {
  if (!address) return null;
  const locality =
    address.suburb ||
    address.neighbourhood ||
    address.quarter ||
    address.residential ||
    address.city_district ||
    address.hamlet ||
    address.village ||
    address.town ||
    '';
  const city =
    address.city ||
    address.municipality ||
    address.town ||
    address.state_district ||
    address.county ||
    address.state ||
    '';

  const parts = [locality, city]
    .map((p) => p.trim())
    .filter(Boolean)
    .filter((p, idx, arr) => arr.findIndex((x) => x.toLowerCase() === p.toLowerCase()) === idx);

  return parts.length > 0 ? parts.slice(0, 2).join(', ') : null;
}

export function BuyerComposer({
  buyerId,
  buyerStatus,
  onBuyerStatusUpdated,
  onLaunched,
  onCancel,
}: BuyerComposerProps) {
  const [category, setCategory] = useState<string>(BOUNTY_CATEGORIES[0]);
  const [title, setTitle] = useState('');
  const [maxBudgetInput, setMaxBudgetInput] = useState('3500');
  const [location, setLocation] = useState('');
  const [deadline, setDeadline] = useState<string>('This Weekend');
  const [mustHaves, setMustHaves] = useState<string[]>([]);
  const [newTag, setNewTag] = useState('');

  const [isLocating, setIsLocating] = useState(false);
  const [locationHint, setLocationHint] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);

  const [sanity, setSanity] = useState<SanityResult | null>(null);
  const [isLaunching, setIsLaunching] = useState(false);
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<StructuredPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isBlocked = Boolean(buyerStatus?.blocked);
  const numericBudget = Math.round(Number(maxBudgetInput));

  function clearFeedback() {
    setError(null);
    if (sanity && !sanity.ok) setSanity(null);
  }

  function applyQuickFill(preset: (typeof QUICK_FILL_PRESETS)[number]) {
    setCategory(preset.category);
    setTitle(preset.title);
    setMaxBudgetInput(String(preset.maxBudget));
    setLocation(preset.location);
    setDeadline(preset.deadline);
    setMustHaves([...preset.mustHaves].slice(0, MAX_MUST_HAVES));
    setSanity(null);
    setError(null);
    setLocationError(null);
    setLocationHint(null);
  }

  function handleResetForm() {
    setCategory(BOUNTY_CATEGORIES[0]);
    setTitle('');
    setMaxBudgetInput('3500');
    setLocation('');
    setDeadline('This Weekend');
    setMustHaves([]);
    setNewTag('');
    setSanity(null);
    setError(null);
    setLocationError(null);
    setLocationHint(null);
  }

  function handleAddTag() {
    const tag = newTag.trim().slice(0, 22);
    if (!tag || mustHaves.length >= MAX_MUST_HAVES) return;
    if (mustHaves.some((t) => t.toLowerCase() === tag.toLowerCase())) {
      setNewTag('');
      return;
    }
    setMustHaves([...mustHaves, tag]);
    setNewTag('');
  }

  function handleRemoveTag(tagToRemove: string) {
    setMustHaves(mustHaves.filter((t) => t !== tagToRemove));
  }

  async function handleDetectLocation() {
    setLocationError(null);
    setLocationHint(null);

    if (!('geolocation' in navigator) || !navigator.geolocation) {
      setLocationError('GPS is unavailable in this browser. Type your area and city manually.');
      return;
    }

    setIsLocating(true);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 300000,
        });
      });

      const { latitude, longitude } = position.coords;
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        latitude.toFixed(4)
      )}&lon=${encodeURIComponent(longitude.toFixed(4))}&zoom=14&addressdetails=1`;

      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
        },
      });
      if (!res.ok) {
        throw new Error('Reverse lookup failed');
      }
      const data = (await res.json()) as { address?: NominatimAddress };
      const areaCity = extractAreaAndCity(data.address);
      if (!areaCity) {
        setLocationError('Could not detect your neighborhood. Please type your area manually.');
        return;
      }
      setLocation(areaCity);
      setLocationHint('Only neighborhood & city shared — street address never stored.');
      setError(null);
    } catch (err) {
      const geoCode =
        err && typeof err === 'object' && 'code' in err ? Number((err as { code: number }).code) : 0;
      if (geoCode === 1) {
        setLocationError('Location permission denied. Type your area and city manually.');
      } else if (geoCode === 3) {
        setLocationError('Location timed out. Please type your area and city manually.');
      } else {
        setLocationError('Could not auto-detect area right now. Type your area and city manually.');
      }
    } finally {
      setIsLocating(false);
    }
  }

  function buildPayload(): StructuredPayload {
    const cleanTitle = title.trim();
    return {
      title: cleanTitle,
      prompt: cleanTitle,
      category,
      maxBudget: Number.isFinite(numericBudget) ? numericBudget : 0,
      location: location.trim(),
      deadline,
      mustHaves: mustHaves.slice(0, MAX_MUST_HAVES),
    };
  }

  async function launchStructured(payload: StructuredPayload, verifiedOverride = false) {
    setError(null);
    setIsLaunching(true);
    try {
      // Rule-based sanity check (no AI) before OTP or launch
      const checkRes = await safeFetchJson<{ sanity?: SanityResult }>('/api/sanity-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (checkRes.ok && checkRes.data.sanity && !checkRes.data.sanity.ok) {
        setSanity(checkRes.data.sanity);
        return;
      }
      setSanity(checkRes.data.sanity || null);

      // Gate first-time buyers behind simulated 1-step Phone OTP
      if (!verifiedOverride && !buyerStatus?.otpVerified) {
        setPendingPayload(payload);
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
        body: JSON.stringify({ ...payload, buyerId }),
      });

      if (!result.ok || !result.data.bounty) {
        if (result.data.code === 'OTP_REQUIRED') {
          setPendingPayload(payload);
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

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isBlocked) return;

    const payload = buildPayload();
    if (!payload.title) {
      setError('Tell businesses what you need in one clear line.');
      return;
    }
    if (!payload.location) {
      setError('Enter your area/city or tap the GPS icon to auto-detect.');
      return;
    }
    if (!Number.isFinite(payload.maxBudget) || payload.maxBudget <= 0) {
      setError('Enter a valid max budget in ₹.');
      return;
    }

    void launchStructured(payload);
  }

  function applySuggestedBudget(amount: number) {
    setMaxBudgetInput(String(amount));
    const updated = { ...buildPayload(), maxBudget: amount };
    setSanity(null);
    void safeFetchJson<{ sanity?: SanityResult }>('/api/sanity-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    }).then((res) => {
      if (res.ok && res.data.sanity) setSanity(res.data.sanity);
    });
  }

  return (
    <section className="stack-md" aria-label="Create a structured bounty ticket">
      <div className="page-header">
        <div>
          <h1 className="page-title">Post a 15-min bounty</h1>
          <p className="page-subtitle">
            Lock your terms once. Local pros compete live—zero spam calls.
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

      {/* One-Tap Quick Fill Examples */}
      <div className="quick-fill-bar" role="group" aria-label="Quick fill example bounties">
        <span className="section-label" style={{ marginRight: 2 }}>
          Quick fill:
        </span>
        {QUICK_FILL_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            className="prompt-chip"
            disabled={isBlocked}
            onClick={() => applyQuickFill(preset)}
          >
            <Sparkles size={12} color="#0284C7" />
            {preset.label}
          </button>
        ))}
      </div>

      {/* Structured Bounty Form Ticket */}
      <form
        onSubmit={handleSubmit}
        className={`ticket${sanity && !sanity.ok ? ' urgent' : ''}`}
        id="structured-bounty-form"
        noValidate
      >
        <div className="ticket-progress-track">
          <div className="ticket-progress-fill" style={{ width: '100%' }} />
        </div>

        <div className="ticket-section stack-md">
          <div className="ticket-top-row" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
              <span className={`chip${sanity && !sanity.ok ? ' chip-coral' : ' chip-sky'}`}>
                {sanity && !sanity.ok ? 'NEEDS ADJUSTMENT' : 'BOUNTY TICKET'}
              </span>
              {buyerStatus?.otpVerified && !isBlocked && (
                <span className="chip" style={{ padding: '3px 7px', fontSize: 10.5 }}>
                  <ShieldCheck size={11} color="#0284C7" />
                  OTP Verified
                </span>
              )}
            </div>
            <span className="kicker tabular">STARTS AT 15:00</span>
          </div>

          {/* 1. Category Pills */}
          <div className="form-group">
            <span className="section-label">Category</span>
            <div className="pill-row" role="radiogroup" aria-label="Bounty category">
              {BOUNTY_CATEGORIES.map((cat) => {
                const selected = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={isBlocked}
                    className={`select-pill${selected ? ' selected' : ''}`}
                    onClick={() => {
                      setCategory(cat);
                      clearFeedback();
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. What do you need? (1-line input) */}
          <div className="form-group">
            <label htmlFor="bounty-title-input" className="section-label">
              What do you need?
            </label>
            <input
              id="bounty-title-input"
              type="text"
              className="text-input"
              maxLength={72}
              disabled={isBlocked}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                clearFeedback();
              }}
              placeholder="e.g., Eggless birthday cake for 15 people"
              required
            />
          </div>

          {/* 3. Max Budget (₹) */}
          <div className="form-group">
            <label htmlFor="bounty-budget-input" className="section-label">
              Max Budget (₹)
            </label>
            <div className={`budget-input-wrap${sanity && !sanity.ok && sanity.suggestedMinBudget ? ' invalid' : ''}`}>
              <IndianRupee size={18} strokeWidth={2.5} color="#5B6475" />
              <input
                id="bounty-budget-input"
                type="number"
                inputMode="numeric"
                min={50}
                max={5000000}
                step={50}
                disabled={isBlocked}
                className="budget-input tabular"
                value={maxBudgetInput}
                onChange={(e) => {
                  setMaxBudgetInput(e.target.value);
                  clearFeedback();
                }}
                placeholder="3500"
                required
              />
              <span className="budget-cap-tag">HARD CAP</span>
            </div>
          </div>

          {/* 4. Location (Manual + 1-Tap GPS) & Deadline Chips */}
          <div className="location-deadline-grid">
            <div className="form-group">
              <label htmlFor="bounty-location-input" className="section-label">
                <MapPin size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                Location
              </label>
              <div className="location-input-wrap">
                <input
                  id="bounty-location-input"
                  type="text"
                  className="location-input"
                  maxLength={48}
                  disabled={isBlocked || isLocating}
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    setLocationError(null);
                    setLocationHint(null);
                    setError(null);
                  }}
                  placeholder="Area, City (e.g., Borivali West, Mumbai)"
                  required
                />
                <button
                  type="button"
                  id="detect-location-btn"
                  className={`gps-btn${isLocating ? ' loading' : ''}`}
                  disabled={isBlocked || isLocating}
                  onClick={() => void handleDetectLocation()}
                  title="Use My Location (neighborhood & city only)"
                  aria-label="Use My Location"
                >
                  {isLocating ? (
                    <Loader2 size={14} className="spin" />
                  ) : (
                    <LocateFixed size={14} strokeWidth={2.3} />
                  )}
                  <span>{isLocating ? 'Locating…' : 'Use GPS'}</span>
                </button>
              </div>
              {locationError && (
                <div role="alert" className="field-inline-error">
                  {locationError}
                </div>
              )}
              {locationHint && !locationError && (
                <div className="field-inline-hint">{locationHint}</div>
              )}
            </div>

            <div className="form-group">
              <span className="section-label">
                <Calendar size={11} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                Deadline
              </span>
              <div className="pill-row deadline-row" role="radiogroup" aria-label="Deadline">
                {DEADLINE_OPTIONS.map((opt) => {
                  const selected = deadline === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={isBlocked}
                      className={`select-pill${selected ? ' selected' : ''}`}
                      onClick={() => setDeadline(opt)}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 5. Must-Haves (Optional, up to 4 tags) */}
          <div className="form-group">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="section-label">Must-Haves (Optional)</span>
              <span className="char-counter">{mustHaves.length}/{MAX_MUST_HAVES}</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              {mustHaves.map((tag) => (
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
              {mustHaves.length < MAX_MUST_HAVES && (
                <div className="tag-add-inline">
                  <input
                    id="bounty-musthave-input"
                    type="text"
                    className="text-input"
                    style={{ padding: '6px 10px', fontSize: 13 }}
                    placeholder="e.g., Eggless, Free Delivery"
                    maxLength={22}
                    disabled={isBlocked}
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
                    id="add-musthave-btn"
                    className="btn btn-secondary btn-sm"
                    disabled={isBlocked || !newTag.trim()}
                    onClick={handleAddTag}
                  >
                    <Plus size={13} />
                    Add
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Rule-Based Sanity Check Coral Warning */}
        {sanity && !sanity.ok && (
          <div style={{ padding: '0 18px 16px' }}>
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
          </div>
        )}

        {error && (
          <div style={{ padding: '0 18px 16px' }}>
            <div role="alert" className="alert-coral">
              {error}
            </div>
          </div>
        )}

        <div className="ticket-perforation" />

        <div className="ticket-section-tight pressure-bar" style={{ gap: 10 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={isBlocked}
            onClick={handleResetForm}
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
              ? `Verify & Launch • ${Number.isFinite(numericBudget) && numericBudget > 0 ? formatINR(numericBudget) : '—'}`
              : `Launch • Cap ${Number.isFinite(numericBudget) && numericBudget > 0 ? formatINR(numericBudget) : '—'}`}
            <ArrowRight size={15} />
          </button>
        </div>
      </form>

      {showOtpModal && pendingPayload && (
        <OtpModal
          buyerId={buyerId}
          onClose={() => setShowOtpModal(false)}
          onVerified={(status) => {
            setShowOtpModal(false);
            onBuyerStatusUpdated(status);
            void launchStructured(pendingPayload, true);
          }}
        />
      )}
    </section>
  );
}
