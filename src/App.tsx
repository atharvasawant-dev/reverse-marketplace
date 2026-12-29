import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Radio, RotateCcw } from 'lucide-react';
import { BuyerView } from './components/BuyerView';
import { VendorArena } from './components/VendorArena';
import type { BountyTicket, BuyerStatus, DealPass, ServerMessage, UserRole } from './types';
import {
  formatINR,
  getOrCreateBuyerId,
  getOrCreateVendorIdentity,
  safeFetchJson,
} from './utils';

type ConnectionState = 'connecting' | 'connected' | 'offline';

function getInitialRole(): UserRole {
  const params = new URLSearchParams(window.location.search);
  return params.get('mode') === 'vendor' ? 'vendor' : 'buyer';
}

export default function App() {
  const [role, setRole] = useState<UserRole>(getInitialRole);
  const [buyerId] = useState(() => getOrCreateBuyerId());
  const [buyerStatus, setBuyerStatus] = useState<BuyerStatus | null>(null);
  const [vendorIdentity, setVendorIdentity] = useState(() => getOrCreateVendorIdentity());
  const [bounties, setBounties] = useState<BountyTicket[]>([]);
  const [selectedBountyId, setSelectedBountyId] = useState<string | null>(null);
  const [showComposer, setShowComposer] = useState(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [connectedClients, setConnectedClients] = useState(1);
  const [simulationEnabled, setSimulationEnabled] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [newlyArrivedOfferIds, setNewlyArrivedOfferIds] = useState<Set<string>>(new Set());
  const [now, setNow] = useState(() => Date.now());

  const serverOffsetRef = useRef(0);
  const wsRef = useRef<WebSocket | null>(null);
  const roleRef = useRef<UserRole>(role);
  const vendorIdRef = useRef(vendorIdentity.id);
  const buyerIdRef = useRef(buyerId);
  const toastTimerRef = useRef<number | null>(null);

  roleRef.current = role;
  vendorIdRef.current = vendorIdentity.id;
  buyerIdRef.current = buyerId;

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const syncServerClock = useCallback((serverNow?: number) => {
    if (typeof serverNow === 'number') {
      serverOffsetRef.current = serverNow - Date.now();
      setNow(serverNow);
    }
  }, []);

  const upsertBounty = useCallback((incoming: BountyTicket) => {
    setBounties((prev) => {
      const idx = prev.findIndex((b) => b.id === incoming.id);
      if (idx === -1) {
        return [incoming, ...prev];
      }
      const next = [...prev];
      next[idx] = incoming;
      return next;
    });
  }, []);

  const markOfferNew = useCallback((offerId?: string) => {
    if (!offerId) return;
    setNewlyArrivedOfferIds((prev) => {
      const next = new Set(prev);
      next.add(offerId);
      return next;
    });
    window.setTimeout(() => {
      setNewlyArrivedOfferIds((prev) => {
        if (!prev.has(offerId)) return prev;
        const next = new Set(prev);
        next.delete(offerId);
        return next;
      });
    }, 1800);
  }, []);

  // Local 500ms ticker synchronized to server clock offset
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(Date.now() + serverOffsetRef.current);
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  // WebSocket real-time sync with auto-reconnect
  useEffect(() => {
    let closedByEffect = false;
    let reconnectTimer: number | null = null;
    let retryDelay = 700;

    function connect() {
      if (closedByEffect) return;
      setConnectionState('connecting');

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws?role=${encodeURIComponent(
        roleRef.current
      )}&vendorId=${encodeURIComponent(vendorIdRef.current)}&buyerId=${encodeURIComponent(
        buyerIdRef.current
      )}`;

      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (closedByEffect) {
          ws.close();
          return;
        }
        retryDelay = 700;
        setConnectionState('connected');
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as ServerMessage;
          syncServerClock(msg.serverNow);

          if (typeof msg.connectedClients === 'number') {
            setConnectedClients(msg.connectedClients);
          }
          if (typeof msg.simulationEnabled === 'boolean') {
            setSimulationEnabled(msg.simulationEnabled);
          }
          if (msg.buyerStatus) {
            setBuyerStatus(msg.buyerStatus);
          }

          if (msg.type === 'SNAPSHOT' && msg.bounties) {
            setBounties(msg.bounties);
            setSelectedBountyId((curr) => {
              if (curr && msg.bounties!.some((b) => b.id === curr)) return curr;
              const firstActive = msg.bounties!.find((b) => b.status === 'ACTIVE');
              return firstActive?.id || msg.bounties![0]?.id || null;
            });
            if (msg.reason === 'RESET') {
              showToast('Demo bounties & trust records reset');
            }
          } else if (msg.type === 'BOUNTY_CREATED' && msg.bounty) {
            upsertBounty(msg.bounty);
            if (roleRef.current === 'vendor') {
              showToast(`New bounty live: ${msg.bounty.title}`);
            }
          } else if (msg.type === 'OFFER_RECEIVED' && msg.bounty) {
            upsertBounty(msg.bounty);
            markOfferNew(msg.offerId);
            if (roleRef.current === 'buyer') {
              const latest = msg.bounty.offers?.find((o) => o.id === msg.offerId);
              if (latest) {
                showToast(`${latest.vendorName} bid ${formatINR(latest.price)}`);
              }
            }
          } else if (msg.type === 'OFFER_DISMISSED' && msg.bounty) {
            upsertBounty(msg.bounty);
          } else if (msg.type === 'BOUNTY_LOCKED' && msg.bounty) {
            upsertBounty(msg.bounty);
            if (msg.bounty.dealPass) {
              showToast(`Deal locked • ${msg.bounty.dealPass.bookingCode}`);
            }
          } else if (msg.type === 'BOUNTY_EXPIRED' && msg.bounty) {
            upsertBounty(msg.bounty);
            showToast(`Expired: ${msg.bounty.title}`);
          } else if (msg.type === 'CHAT_MESSAGE' && msg.bounty) {
            upsertBounty(msg.bounty);
            if (msg.confirmedNow) {
              showToast('Handshake confirmed!');
            }
          } else if (msg.type === 'NO_SHOW_REPORTED' && msg.bounty) {
            upsertBounty(msg.bounty);
            showToast(
              msg.buyerBlocked
                ? 'No-show logged — buyer blocked (2 strikes)'
                : `No-show logged — strike ${msg.strikes ?? 1}/2`
            );
          } else if (msg.type === 'DEAL_CANCELLED' && msg.bounty) {
            upsertBounty(msg.bounty);
            showToast('Handshake timed out — deal auto-cancelled');
          } else if (msg.type === 'BUYER_STATUS' && msg.buyerStatus) {
            setBuyerStatus(msg.buyerStatus);
          }
        } catch {
          // Ignore malformed payloads
        }
      };

      ws.onclose = () => {
        wsRef.current = null;
        if (closedByEffect) return;
        setConnectionState('offline');
        reconnectTimer = window.setTimeout(() => {
          retryDelay = Math.min(5000, Math.round(retryDelay * 1.6));
          connect();
        }, retryDelay);
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      closedByEffect = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [markOfferNew, showToast, syncServerClock, upsertBounty]);

  const handleRoleChange = useCallback(
    (nextRole: UserRole) => {
      if (nextRole === role) return;
      setRole(nextRole);
      const url = new URL(window.location.href);
      if (nextRole === 'vendor') {
        url.searchParams.set('mode', 'vendor');
      } else {
        url.searchParams.delete('mode');
      }
      window.history.replaceState({}, '', url.toString());

      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'SET_ROLE',
            role: nextRole,
            vendorId: vendorIdRef.current,
            buyerId: buyerIdRef.current,
          })
        );
      } else {
        void safeFetchJson<{ serverNow?: number; bounties?: BountyTicket[] }>(
          `/api/bounties?role=${nextRole}&vendorId=${encodeURIComponent(vendorIdRef.current)}`
        ).then((res) => {
          if (res.ok) {
            syncServerClock(res.data.serverNow);
            if (res.data.bounties) setBounties(res.data.bounties);
          }
        });
      }
    },
    [role, syncServerClock]
  );

  const handleUpdateVendorName = useCallback(
    (name: string) => {
      setVendorIdentity((prev) => {
        const next = {
          ...prev,
          name,
          handle:
            name
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '.')
              .replace(/^\.+|\.+$/g, '') || 'local.studio',
        };
        try {
          localStorage.setItem('flipbid_vendor_identity', JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
        return next;
      });
      showToast(`Bidding profile updated to ${name}`);
    },
    [showToast]
  );

  const handleToggleSimulation = useCallback(
    async (enabled: boolean, targetBountyId: string | null) => {
      const result = await safeFetchJson<{ simulationEnabled?: boolean }>('/api/simulation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled, targetBountyId }),
      });
      if (!result.ok) {
        showToast(result.error || 'Could not update simulation state');
        return;
      }
      setSimulationEnabled(Boolean(result.data.simulationEnabled));
      showToast(
        result.data.simulationEnabled
          ? 'Live vendor simulation ON — offers rolling in'
          : 'Live vendor simulation paused'
      );
    },
    [showToast]
  );

  const handleDismissOffer = useCallback(
    async (bountyId: string, offerId: string) => {
      const result = await safeFetchJson<{ bounty?: BountyTicket }>(
        `/api/bounties/${bountyId}/offers/${offerId}/dismiss`,
        { method: 'POST' }
      );
      if (!result.ok) {
        showToast(result.error || 'Could not dismiss offer');
        return;
      }
      if (result.data.bounty) upsertBounty(result.data.bounty);
      showToast('Offer dismissed');
    },
    [showToast, upsertBounty]
  );

  const handleAcceptOffer = useCallback(
    async (bountyId: string, offerId: string, paymentMethod: string) => {
      const result = await safeFetchJson<{ bounty?: BountyTicket; dealPass?: DealPass }>(
        `/api/bounties/${bountyId}/offers/${offerId}/accept`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            buyerId: buyerIdRef.current,
            tokenPaid: true,
            paymentMethod,
          }),
        }
      );
      if (!result.ok) {
        showToast(result.error || 'Could not lock offer');
        return;
      }
      if (result.data.bounty) upsertBounty(result.data.bounty);
      if (result.data.dealPass) {
        showToast(`₹49 token held • Deal Pass ${result.data.dealPass.bookingCode}`);
      }
    },
    [showToast, upsertBounty]
  );

  const handleReportNoShow = useCallback(
    async (bountyId: string) => {
      const result = await safeFetchJson<{
        bounty?: BountyTicket;
        buyerStatus?: BuyerStatus;
      }>(`/api/bounties/${bountyId}/no-show`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vendorId: vendorIdRef.current }),
      });
      if (!result.ok) {
        showToast(result.error || 'Could not report no-show');
        return;
      }
      if (result.data.bounty) upsertBounty(result.data.bounty);
      if (result.data.buyerStatus) {
        showToast(
          result.data.buyerStatus.blocked
            ? 'No-show reported • ₹49 forfeited • Buyer blocked'
            : `No-show reported • Strike ${result.data.buyerStatus.noShowStrikes}/2 logged`
        );
      }
    },
    [showToast, upsertBounty]
  );

  const handleResetDemo = useCallback(async () => {
    const result = await safeFetchJson<{ serverNow?: number; bounties?: BountyTicket[] }>(
      '/api/reset',
      { method: 'POST' }
    );
    if (!result.ok) {
      showToast(result.error || 'Could not reset demo data');
      return;
    }
    syncServerClock(result.data.serverNow);
    if (result.data.bounties) {
      setBounties(result.data.bounties);
      setSelectedBountyId(result.data.bounties[0]?.id || null);
      setShowComposer(false);
    }
    setBuyerStatus((prev) =>
      prev
        ? {
            ...prev,
            otpVerified: false,
            blocked: false,
            noShowStrikes: 0,
            trust: {
              label: 'New Buyer',
              verified: false,
              completedDeals: 0,
              totalDeals: 0,
              noShowStrikes: 0,
              blocked: false,
              tier: 'new',
            },
          }
        : null
    );
    showToast('Seed bounties & trust records restored');
  }, [showToast, syncServerClock]);

  const activeCount = useMemo(
    () => bounties.filter((b) => b.status === 'ACTIVE').length,
    [bounties]
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="brand"
            onClick={() => {
              setRole('buyer');
              setShowComposer(false);
            }}
            aria-label="FLIPBID home"
          >
            <span className="brand-mark">F</span>
            <span className="brand-text">
              FLIPBID<span className="brand-dot">.</span>
            </span>
          </button>

          <nav className="mode-switch" role="tablist" aria-label="Switch mode">
            <button
              type="button"
              id="mode-buyer-btn"
              role="tab"
              aria-selected={role === 'buyer'}
              className={`mode-btn${role === 'buyer' ? ' active' : ''}`}
              onClick={() => handleRoleChange('buyer')}
            >
              Buyer
            </button>
            <button
              type="button"
              id="mode-vendor-btn"
              role="tab"
              aria-selected={role === 'vendor'}
              className={`mode-btn${role === 'vendor' ? ' active' : ''}`}
              onClick={() => handleRoleChange('vendor')}
            >
              Vendor
              <span className="mode-count">{activeCount}</span>
            </button>
          </nav>

          <span
            className={`conn-pill ${connectionState}`}
            title={
              connectionState === 'connected'
                ? `${connectedClients} live session${connectedClients === 1 ? '' : 's'} connected`
                : 'Reconnecting to live server'
            }
          >
            <span className="conn-dot" />
            <span>
              {connectionState === 'connected'
                ? 'Live'
                : connectionState === 'connecting'
                ? 'Sync'
                : 'Offline'}
            </span>
          </span>
        </div>
      </header>

      <main className="app-container main-content">
        {role === 'buyer' ? (
          <BuyerView
            bounties={bounties}
            buyerId={buyerId}
            buyerStatus={buyerStatus}
            onBuyerStatusUpdated={setBuyerStatus}
            selectedBountyId={selectedBountyId}
            onSelectBounty={setSelectedBountyId}
            showComposer={showComposer}
            onToggleComposer={setShowComposer}
            now={now}
            simulationEnabled={simulationEnabled}
            onToggleSimulation={(enabled, targetId) =>
              void handleToggleSimulation(enabled, targetId)
            }
            newlyArrivedOfferIds={newlyArrivedOfferIds}
            onBountyLaunched={(bounty) => {
              upsertBounty(bounty);
              setSelectedBountyId(bounty.id);
              showToast(`Bounty #${bounty.id} live — 15:00 ticking`);
            }}
            onBountyUpdated={upsertBounty}
            onDismissOffer={handleDismissOffer}
            onAcceptOffer={handleAcceptOffer}
            onSwitchToVendor={() => handleRoleChange('vendor')}
            onResetDemo={handleResetDemo}
          />
        ) : (
          <VendorArena
            bounties={bounties}
            now={now}
            vendorIdentity={vendorIdentity}
            onUpdateVendorName={handleUpdateVendorName}
            onOfferSubmitted={(updated) => {
              upsertBounty(updated);
              showToast('Structured offer sent live');
            }}
            onBountyUpdated={upsertBounty}
            onReportNoShow={handleReportNoShow}
            onResetDemo={handleResetDemo}
          />
        )}
      </main>

      <footer className="app-footer">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} className="tabular">
          <Radio size={13} color="#0284C7" />
          {connectedClients} connected {connectedClients === 1 ? 'tab' : 'tabs'} • 15:00 server clock
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            className="inline-link"
            onClick={() => void handleResetDemo()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <RotateCcw size={12} />
            Reset Demo
          </button>
        </div>
      </footer>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <Check size={14} color="#0EA5E9" strokeWidth={2.8} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
