import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, Check, Clock, MessageSquare, Send, ShieldCheck } from 'lucide-react';
import type { DealPass } from '../types';
import {
  URGENT_THRESHOLD_MS,
  formatCountdown,
  safeFetchJson,
} from '../utils';

interface HandshakeChatProps {
  dealPass: DealPass;
  perspective: 'buyer' | 'vendor';
  now: number;
  vendorId?: string;
  onUpdated?: (bountyId: string, dealPass?: DealPass) => void;
  onBountyPayload?: (bounty: unknown) => void;
}

const BUYER_QUICK_REPLIES = [
  'Confirmed! Exact address & timing look good.',
  'Locked in — I will be ready at the deadline.',
];

const VENDOR_QUICK_REPLIES = [
  'Slot reserved! Share landmark or special note here.',
  'Got it — preparing your order right on schedule.',
];

export function HandshakeChat({
  dealPass,
  perspective,
  now,
  vendorId = '',
  onBountyPayload,
}: HandshakeChatProps) {
  const [text, setText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const remainingMs = Math.max(0, dealPass.handshakeExpiresAt - now);
  const isUrgent =
    dealPass.handshakeStatus === 'AWAITING_BUYER' && remainingMs < URGENT_THRESHOLD_MS;
  const isClosed =
    dealPass.handshakeStatus === 'AUTO_CANCELLED' || dealPass.handshakeStatus === 'NO_SHOW';

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [dealPass.messages.length]);

  async function sendMessage(rawText: string) {
    const cleaned = rawText.trim();
    if (!cleaned || isClosed || isSending) return;
    setError(null);
    setIsSending(true);
    try {
      const result = await safeFetchJson<{ bounty?: unknown }>(
        `/api/bounties/${dealPass.bountyId}/chat`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sender: perspective,
            vendorId,
            text: cleaned,
          }),
        }
      );
      if (!result.ok) {
        setError(result.error || 'Could not send message.');
        return;
      }
      setText('');
      if (result.data.bounty && onBountyPayload) {
        onBountyPayload(result.data.bounty);
      }
    } finally {
      setIsSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(text);
  }

  const quickReplies =
    perspective === 'buyer' ? BUYER_QUICK_REPLIES : VENDOR_QUICK_REPLIES;

  return (
    <div className="handshake-box" id={`handshake-chat-${dealPass.bookingCode}`}>
      <div className="handshake-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <MessageSquare size={14} strokeWidth={2.5} color="#0284C7" />
          <span className="section-label" style={{ color: 'var(--ink)' }}>
            Handshake Chat
          </span>
        </div>

        {dealPass.handshakeStatus === 'CONFIRMED' && (
          <span className="chip chip-sky">
            <Check size={11} strokeWidth={2.8} />
            Confirmed
          </span>
        )}
        {dealPass.handshakeStatus === 'AWAITING_BUYER' && (
          <span className={`timer-badge handshake-timer${isUrgent ? ' urgent' : ''}`}>
            <Clock size={12} strokeWidth={2.5} />
            <span className="tabular">{formatCountdown(remainingMs)}</span>
          </span>
        )}
        {dealPass.handshakeStatus === 'AUTO_CANCELLED' && (
          <span className="chip chip-coral">
            <AlertTriangle size={11} strokeWidth={2.5} />
            Auto-Cancelled
          </span>
        )}
        {dealPass.handshakeStatus === 'NO_SHOW' && (
          <span className="chip chip-coral">
            <AlertTriangle size={11} strokeWidth={2.5} />
            No-Show Logged
          </span>
        )}
      </div>

      {dealPass.handshakeStatus === 'AWAITING_BUYER' && (
        <div className={`handshake-notice${isUrgent ? ' urgent' : ''}`}>
          <ShieldCheck size={13} />
          <span>
            {perspective === 'buyer'
              ? 'Send one confirmation message before 00:00 or this deal auto-cancels.'
              : 'Awaiting buyer confirmation message. Slot auto-releases at 00:00.'}
          </span>
        </div>
      )}

      <div className="chat-thread" ref={listRef} aria-live="polite">
        {dealPass.messages.map((msg) => {
          if (msg.sender === 'system') {
            return (
              <div key={msg.id} className="chat-msg system">
                {msg.text}
              </div>
            );
          }
          const isMe = msg.sender === perspective;
          const time = new Date(msg.createdAt).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          });
          return (
            <div key={msg.id} className={`chat-bubble-row${isMe ? ' me' : ''}`}>
              <div className={`chat-bubble${isMe ? ' me' : ''}`}>
                <div className="chat-bubble-meta">
                  <span>{msg.sender === 'buyer' ? 'Buyer' : dealPass.vendorName}</span>
                  <span className="tabular">{time}</span>
                </div>
                <div>{msg.text}</div>
              </div>
            </div>
          );
        })}
      </div>

      {!isClosed && (
        <div className="handshake-composer">
          {((perspective === 'buyer' && !dealPass.handshakeConfirmed) ||
            dealPass.messages.length <= 2) && (
            <div className="quick-reply-row">
              {quickReplies.map((reply) => (
                <button
                  key={reply}
                  type="button"
                  className="perk-option"
                  style={{ padding: '4px 8px', fontSize: 11 }}
                  disabled={isSending}
                  onClick={() => void sendMessage(reply)}
                >
                  {reply}
                </button>
              ))}
            </div>
          )}

          {error && (
            <div role="alert" className="alert-coral" style={{ padding: '6px 10px', fontSize: 12 }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="chat-input-row">
            <input
              id={`handshake-input-${dealPass.bookingCode}`}
              className="text-input"
              style={{ padding: '8px 11px', fontSize: 13 }}
              placeholder={
                perspective === 'buyer'
                  ? 'Confirm address/details (no phone numbers)…'
                  : 'Reply in-app (no phone numbers)…'
              }
              maxLength={240}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button
              type="submit"
              id={`handshake-send-${dealPass.bookingCode}`}
              className="btn btn-ink btn-sm"
              disabled={!text.trim() || isSending}
              style={{ padding: '8px 12px' }}
            >
              <Send size={13} />
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
