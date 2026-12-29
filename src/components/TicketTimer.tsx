import { Clock, Lock, TimerOff } from 'lucide-react';
import type { BountyStatus } from '../types';
import { formatCountdown, URGENT_THRESHOLD_MS } from '../utils';

interface TicketTimerProps {
  status: BountyStatus;
  expiresAt: number;
  now: number;
}

export function TicketTimer({ status, expiresAt, now }: TicketTimerProps) {
  if (status === 'LOCKED') {
    return (
      <span className="timer-badge locked">
        <Lock size={13} strokeWidth={2.5} />
        LOCKED
      </span>
    );
  }

  const remainingMs = Math.max(0, expiresAt - now);
  if (status === 'EXPIRED' || remainingMs <= 0) {
    return (
      <span className="timer-badge expired">
        <TimerOff size={13} strokeWidth={2.5} />
        EXPIRED
      </span>
    );
  }

  const urgent = remainingMs < URGENT_THRESHOLD_MS;

  return (
    <span className={`timer-badge${urgent ? ' urgent' : ''}`} aria-live={urgent ? 'polite' : 'off'}>
      <Clock size={13} strokeWidth={2.5} />
      <span className="tabular">{formatCountdown(remainingMs)}</span>
    </span>
  );
}
