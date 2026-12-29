import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Calendar,
  IndianRupee,
  MapPin,
  Plus,
  RotateCcw,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import type { BountyTicket, ParsedDraft } from '../types';
import { QUICK_PROMPTS, formatINR, safeFetchJson } from '../utils';

interface BuyerComposerProps {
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

export function BuyerComposer({ onLaunched, onCancel }: BuyerComposerProps) {
  const [prompt, setPrompt] = useState('');
  const [draft, setDraft] = useState<ParsedDraft | null>(null);
  const [newTag, setNewTag] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runParse(text: string) {
    const cleaned = text.trim();
    if (!cleaned) {
      setError('Describe what you need in one sentence to build your Bounty Ticket.');
      return;
    }
    setError(null);
    setIsParsing(true);
    try {
      const result = await safeFetchJson<{ parsed?: ParsedDraft }>('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: cleaned }),
      });
      if (!result.ok || !result.data.parsed) {
        throw new Error(result.error || 'Could not parse your request.');
      }
      setDraft(result.data.parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach parser server.');
    } finally {
      setIsParsing(false);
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

  async function handleLaunch(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setError(null);
    setIsLaunching(true);
    try {
      const result = await safeFetchJson<{ bounty?: BountyTicket }>('/api/bounties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      if (!result.ok || !result.data.bounty) {
        throw new Error(result.error || 'Failed to launch bounty ticket.');
      }
      onLaunched(result.data.bounty);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to launch bounty ticket.');
    } finally {
      setIsLaunching(false);
    }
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

      {/* Step 1: Natural Language Prompt */}
      <div className="composer-card">
        <div className="composer-body">
          <label htmlFor="bounty-prompt-input" className="section-label" style={{ display: 'block', marginBottom: 8 }}>
            What do you need?
          </label>
          <textarea
            id="bounty-prompt-input"
            className="composer-textarea"
            placeholder="e.g., Need an eggless birthday cake + dessert table for 15 people in Borivali under ₹3,500 by Saturday evening"
            value={prompt}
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
                onClick={() => handleQuickPrompt(item.text)}
              >
                <Sparkles size={12} color="#0284C7" />
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div className="composer-footer">
          <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
            {draft ? 'Parsed below — tweak any field before launch.' : 'Zero phone sharing. 15:00 hard expiry.'}
          </span>
          <button
            type="button"
            id="parse-bounty-btn"
            className="btn btn-ink btn-sm"
            disabled={isParsing || !prompt.trim()}
            onClick={() => void runParse(prompt)}
          >
            {isParsing ? 'Parsing…' : draft ? 'Re-parse' : 'Build Ticket'}
            <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            padding: '10px 14px',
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

      {/* Step 2: Editable Structured Bounty Ticket Preview */}
      {draft && (
        <form onSubmit={handleLaunch} className="ticket" id="draft-bounty-ticket">
          <div className="ticket-progress-track">
            <div className="ticket-progress-fill" style={{ width: '100%' }} />
          </div>

          <div className="ticket-section stack-sm">
            <div className="ticket-top-row" style={{ marginBottom: 4 }}>
              <span className="chip chip-sky">DRAFT TICKET</span>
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
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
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
                  min={100}
                  max={5000000}
                  step={50}
                  className="field-input tabular"
                  value={draft.maxBudget}
                  onChange={(e) =>
                    setDraft({ ...draft, maxBudget: Math.max(0, Number(e.target.value)) })
                  }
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
                  onChange={(e) => setDraft({ ...draft, category: e.target.value })}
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
              disabled={isLaunching}
            >
              {isLaunching ? 'Launching…' : `Launch • Cap ${formatINR(draft.maxBudget)}`}
              <ArrowRight size={15} />
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
