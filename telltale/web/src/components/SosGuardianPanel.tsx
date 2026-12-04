import type {
  ControlAction,
  GuardianHealth,
  PrivacyMode,
  TelemetrySource,
  VehiclePosition,
} from '../types';

export interface CrashTelemetry {
  latencyUs: number | null;
  e2eLatencyUs: number | null;
  tsMs: number | null;
}

export interface RestartTelemetry {
  modeRestored: boolean | PrivacyMode | null;
  atMs: number | null;
}

interface SosGuardianPanelProps {
  source?: TelemetrySource;
  mode: PrivacyMode;
  sosReleased: boolean;
  position: VehiclePosition;
  crashInfo: CrashTelemetry;
  guardian: GuardianHealth;
  restartInfo: RestartTelemetry;
  onControl: (action: ControlAction) => Promise<void>;
}

export function SosGuardianPanel({
  source,
  mode,
  sosReleased,
  position,
  crashInfo,
  guardian,
  restartInfo,
  onControl,
}: SosGuardianPanelProps) {
  const isMockSource = source === 'mock';
  const timingTag = isMockSource ? 'mock' : 'emulated';
  return (
    <section class="panel sos-guardian-panel" aria-label="Emergency SOS and Guardian Resilience">
      {/* Top half: SOS Emergency Dispatch */}
      <div class={`sos-card ${sosReleased ? 'sos-card-active' : ''}`} data-testid="sos-panel">
        <header class="subpanel-header">
          <div class="panel-title-group">
            <span class="panel-eyebrow">EMERGENCY DISPATCH (SCHED_FIFO 35)</span>
            <h2 class="panel-title">eCall / SOS Priority Release</h2>
          </div>
          <span class={`status-pill ${sosReleased ? 'pill-danger' : 'pill-neutral'}`}>
            {sosReleased ? 'CRASH PULSE RELEASED' : 'ARMED · DORMANT'}
          </span>
        </header>

        {sosReleased ? (
          <div class="sos-live-grid">
            <div class="sos-metric-box">
              <span class="sos-metric-label">Live SOS Coordinates</span>
              <span class="sos-metric-value mono-cell">
                {`${position.lat.toFixed(6)}°, ${position.lon.toFixed(6)}°`}
              </span>
              <span class="sos-metric-sub">
                {`Trip #${position.trip} · ${position.kmh} km/h · Cloud remains ${
                  mode === 'unfollow' ? 'CUT OFF' : mode
                }`}
              </span>
            </div>
            <div class="sos-metric-box">
              <span class="sos-metric-label">Crash → SOS Timing</span>
              <div class="sos-timing-list">
                <div class="sos-timing-row">
                  <span class="sos-timing-name">Guardian release</span>
                  <span class="sos-timing-val mono-cell" data-testid="sos-latency">
                    {crashInfo.latencyUs !== null
                      ? `${crashInfo.latencyUs} µs (${timingTag})`
                      : `Released (${timingTag})`}
                  </span>
                </div>
                {crashInfo.e2eLatencyUs !== null && (
                  <div class="sos-timing-row">
                    <span class="sos-timing-name">SOS app has coordinates</span>
                    <span class="sos-timing-val mono-cell" data-testid="sos-e2e-latency">
                      {`${crashInfo.e2eLatencyUs} µs (${timingTag})`}
                    </span>
                  </div>
                )}
              </div>
              <span class="sos-metric-sub">
                {isMockSource
                  ? 'Mock placeholder · Not a QNX measurement'
                  : 'QNX pulse on FIFO-40 channel · QEMU A/B timing'}
              </span>
            </div>
          </div>
        ) : (
          <p class="sos-dormant-copy">
            Dormant while driving normally — zero coordinates leave to SOS until crashd delivers a
            high-priority QNX pulse, even while Unfollow cuts off the cloud app.
          </p>
        )}
      </div>

      {/* Middle: Supervisor & Fail-Closed Guardian Watchdog */}
      <div class="guardian-card" data-testid="guardian-panel">
        <header class="subpanel-header">
          <div class="panel-title-group">
            <span class="panel-eyebrow">SUPERVISOR WATCHDOG (tt_super → locd)</span>
            <h3 class="subpanel-title">Fail-Closed Process Recovery</h3>
          </div>
          <span class="mono-badge">{`PID ${guardian.pid}`}</span>
        </header>

        <div class="guardian-metrics-row">
          <div class="guardian-stat">
            <span class="stat-label">Restarts</span>
            <span class="stat-val mono-cell">{guardian.restarts}</span>
          </div>
          <div class="guardian-stat">
            <span class="stat-label">Last Downtime</span>
            <span class="stat-val mono-cell" data-testid="guardian-downtime">
              {guardian.last_restart_ms !== null
                ? `${guardian.last_restart_ms} ms (${timingTag})`
                : '—'}
            </span>
          </div>
          <div class="guardian-stat">
            <span class="stat-label">Policy Reload</span>
            <span class="stat-val">
              {restartInfo.modeRestored !== null && restartInfo.modeRestored !== false
                ? typeof restartInfo.modeRestored === 'string'
                  ? `Fail-closed (${restartInfo.modeRestored})`
                  : `Fail-closed (${mode} kept)`
                : 'Persisted before attach'}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom: QNX Fault-Injection & Verification Triggers */}
      <div class="fault-bar" aria-label="Simulation triggers">
        <span class="fault-bar-label">Demo Scenario Controls</span>
        <div class="fault-btn-group">
          <button
            type="button"
            class="fault-btn"
            onClick={() => void onControl('cloud_noncompliant_on')}
            title="Start rapid non-compliant cloud retries against /dev/location"
          >
            Retry Cloud
          </button>
          <button
            type="button"
            class="fault-btn fault-btn-danger"
            onClick={() => void onControl('crash')}
            title="Send simulated airbag pulse from crashd to release SOS"
          >
            Crash Pulse
          </button>
          <button
            type="button"
            class="fault-btn"
            onClick={() => void onControl('kill_guardian')}
            title="SIGKILL locd to verify tt_super fail-closed restart"
          >
            Kill Guardian
          </button>
          <button
            type="button"
            class="fault-btn"
            onClick={() => void onControl('reset_demo')}
            title="Reset demo state"
          >
            Reset
          </button>
        </div>
      </div>
    </section>
  );
}
