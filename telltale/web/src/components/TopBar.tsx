import type { LedgerVerifyResult, TelltaleState } from '../types';
import {
  BeaconIcon,
  BrandMarkIcon,
  ChainIcon,
  CloudIcon,
  LayersIcon,
  PinOffIcon,
  RadarIcon,
  RestartIcon,
  SteeringIcon,
} from './Icons';
import { flaggedDeviceCount } from '../format';

export type DashboardView = 'driver' | 'xray';

interface TopBarProps {
  state: TelltaleState;
  view: DashboardView;
  onViewChange: (next: DashboardView) => void;
  liveVerify: LedgerVerifyResult | null;
  /** DQ W2: the last live verify request failed, so there is no result to show. */
  verifyError: boolean;
  guardianRestartRecent: boolean;
  /** DQ W1: no fresh data from the hub (state poll stale > 3 s or SSE reconnecting). */
  linkLost: boolean;
  /** Browser time of the last successful GET /api/state. */
  lastDataMs: number | null;
}

function hms(tsMs: number): string {
  const d = new Date(tsMs);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}

interface LampSpec {
  id: string;
  label: string;
  value: string;
  /** DQ W10 (HMI-03): 'amber-outline' = exposure (location leaving); filled 'amber' = something to check. */
  tone: 'off' | 'amber' | 'amber-outline' | 'green' | 'red' | 'cyan';
  testId?: string;
}

export function TopBar({
  state,
  view,
  onViewChange,
  liveVerify,
  verifyError,
  guardianRestartRecent,
  linkLost,
  lastDataMs,
}: TopBarProps) {
  const cloudFlow = state.flows.find((f) => f.client === 'cloud');
  const offCarActive = state.flows.filter((f) => f.leaves_car && f.precision !== 'none');
  const nonSosOffCar = offCarActive.filter((f) => f.client !== 'sos');

  // Lamp 1: Location out (lit amber when cloud is receiving exact or city)
  const cloudPrecision = cloudFlow?.precision ?? 'none';
  const locOutLit = cloudPrecision === 'exact' || cloudPrecision === 'city';
  let locOutValue = 'Speed only';
  if (cloudPrecision === 'exact') {
    locOutValue = `${nonSosOffCar.length} off-car`;
  } else if (cloudPrecision === 'city') {
    locOutValue = 'City only';
  } else if (state.sos_released) {
    locOutValue = 'SOS only';
  }

  // Lamp 2: Unfollow (lit green for unfollow or discreet)
  const unfollowLit = state.mode === 'unfollow' || state.mode === 'discreet';
  const unfollowValue =
    state.mode === 'unfollow' ? 'On' : state.mode === 'discreet' ? 'Discreet' : 'Off';

  // Lamp 3: Trackers (M1: derived strictly from obd[].status === 'flagged' + ble[].status === 'flagged')
  const flaggedTotal = flaggedDeviceCount(state);

  // Lamp 4: SOS
  const sosLit = state.sos_released;

  // Lamp 5: Guardian (lit cyan within 60 s after guardian_restart)
  const guardianLit = guardianRestartRecent;

  // Lamp 6: Receipts (live GET /api/ledger/verify only — never copy-test tamper).
  // DQ W2: three states plus Altered. "Verified" only after a successful verify.
  const receiptsFailed = liveVerify !== null && !liveVerify.ok;
  const receiptsValue = receiptsFailed
    ? `Altered #${liveVerify.bad_entry ?? '?'}`
    : liveVerify?.ok
      ? 'Verified'
      : verifyError
        ? 'Unknown'
        : 'Checking…';
  const receiptsTone: LampSpec['tone'] = receiptsFailed ? 'red' : !liveVerify && verifyError ? 'amber' : 'off';

  const lamps: LampSpec[] = [
    {
      id: 'loc-out',
      label: 'LOCATION OUT',
      value: locOutValue,
      tone: locOutLit ? 'amber-outline' : 'off',
    },
    {
      id: 'unfollow',
      label: 'UNFOLLOW',
      value: unfollowValue,
      tone: unfollowLit ? 'green' : 'off',
      testId: 'topbar-mode-pill',
    },
    {
      id: 'trackers',
      label: 'TRACKERS',
      value: flaggedTotal > 0 ? `${flaggedTotal} flagged` : 'None flagged',
      tone: flaggedTotal > 0 ? 'amber' : 'off',
      testId: 'lamp-trackers',
    },
    {
      id: 'sos',
      label: 'SOS',
      // DQ W7: one word for the armed state everywhere: "Ready".
      value: sosLit ? 'Released' : 'Ready',
      tone: sosLit ? 'red' : 'off',
    },
    {
      id: 'guardian',
      label: 'GUARDIAN',
      // DQ W1: a lamp never claims "Running" when nothing is reachable.
      value: linkLost ? '—' : guardianLit ? 'Restarted' : 'Running',
      tone: !linkLost && guardianLit ? 'cyan' : 'off',
    },
    {
      id: 'receipts',
      label: 'RECEIPTS',
      value: linkLost ? '—' : receiptsValue,
      tone: linkLost ? 'off' : receiptsTone,
    },
  ];

  const renderLampIcon = (id: string) => {
    switch (id) {
      case 'loc-out':
        return <CloudIcon size={17} />;
      case 'unfollow':
        return <PinOffIcon size={17} />;
      case 'trackers':
        return <RadarIcon size={17} />;
      case 'sos':
        return <BeaconIcon size={17} />;
      case 'guardian':
        return <RestartIcon size={17} />;
      default:
        return <ChainIcon size={17} />;
    }
  };

  return (
    <header class="ll-topbar" data-testid="lampline-topbar">
      <div class="ll-brand">
        <span class="ll-brand-mark" aria-hidden="true">
          <BrandMarkIcon size={18} />
        </span>
        <span class="ll-brand-name">Telltale</span>
      </div>

      <nav class="ll-lamps" aria-label="Vehicle privacy telltale lamps">
        {lamps.map((lamp) => (
          <div
            key={lamp.id}
            class={`ll-lamp ll-lamp--${lamp.tone}`}
            data-testid={lamp.testId ?? `lamp-${lamp.id}`}
            title={`${lamp.label}: ${lamp.value}`}
          >
            <span class="ll-lamp-glyph" aria-hidden="true">
              {renderLampIcon(lamp.id)}
            </span>
            <span class="ll-lamp-meta">
              <span class="ll-lamp-title">{lamp.label}</span>
              <span class="ll-lamp-val">{lamp.value}</span>
            </span>
          </div>
        ))}
      </nav>

      <div class="ll-topbar-right">
        <div class="ll-view-toggle" role="group" aria-label="Dashboard view">
          <button
            type="button"
            class={`ll-view-btn ${view === 'driver' ? 'is-active' : ''}`}
            aria-pressed={view === 'driver'}
            data-testid="view-toggle-driver"
            aria-label="Screen: the car's centre display (simulated in a browser)"
            onClick={() => onViewChange('driver')}
          >
            <SteeringIcon size={15} />
            <span>Screen</span>
          </button>
          <button
            type="button"
            class={`ll-view-btn ${view === 'xray' ? 'is-active' : ''}`}
            aria-pressed={view === 'xray'}
            data-testid="view-toggle-xray"
            aria-label="QNX X-ray"
            title="QNX X-ray"
            onClick={() => onViewChange('xray')}
          >
            <LayersIcon size={15} />
            <span>QNX X-ray</span>
          </button>
        </div>

        <kbd class="ll-kbd-hint" title="Press X to switch views" aria-hidden="true">
          X
        </kbd>

        {linkLost && (
          <span class="ll-link-chip is-lost" data-testid="link-lost" role="status">
            LINK LOST · last data {lastDataMs !== null ? hms(lastDataMs) : '—'}
          </span>
        )}
        {/* DQ X5: a dimmed mock frame keeps its MOCK DATA label next to the link-lost chip */}
        {linkLost && state.source !== 'mock' ? null : state.source === 'mock' ? (
          <span
            class="ll-mock-badge"
            data-testid="mock-data-badge"
            title="Synthetic demo data from the local mock server"
          >
            MOCK DATA
          </span>
        ) : (
          <span
            class="ll-link-chip is-live"
            data-testid="live-qnx-chip"
            title={`Data from tt_httpd on QNX · dashboard build ${__BUILD_HASH__}`}
          >
            LIVE · QNX · web {__BUILD_HASH__}
          </span>
        )}
      </div>
    </header>
  );
}
