import type { HistoryPatternSummary } from '../historyAnalysis';
import type { BleSightingState, ControlAction, ObdDeviceState } from '../types';

interface DetectionsPanelProps {
  ble: ReadonlyArray<BleSightingState>;
  obd: ReadonlyArray<ObdDeviceState>;
  historySummary: HistoryPatternSummary;
  historySynthetic: boolean;
  onControl: (action: ControlAction) => Promise<void>;
}

export function DetectionsPanel({
  ble,
  obd,
  historySummary,
  historySynthetic,
  onControl,
}: DetectionsPanelProps) {
  const unknownBle = ble.filter((b) => !b.known);
  const knownBle = ble.filter((b) => b.known);
  const flaggedBleCount = unknownBle.filter((b) => b.status === 'flagged').length;
  const flaggedObdCount = obd.filter((d) => d.status === 'flagged').length;
  const activeSignals =
    (historySummary.flagged ? 1 : 0) + flaggedBleCount + flaggedObdCount;

  return (
    <section class="panel detections-panel" aria-label="Sweep and Access Detections">
      <header class="panel-header compact-header">
        <div class="panel-title-group">
          <span class="panel-eyebrow">SWEEP &amp; PATTERN REVIEW</span>
          <h2 class="panel-title">Unusual Access &amp; Devices</h2>
        </div>
        <span class={`status-pill ${activeSignals > 0 ? 'pill-accent' : 'pill-neutral'}`}>
          {activeSignals > 0
            ? `${activeSignals} ${activeSignals === 1 ? 'SIGNAL' : 'SIGNALS'} FLAGGED`
            : 'MONITORING'}
        </span>
      </header>

      <div class="detection-cards-stack">
        {/* 1. 7-Day Cloud Access Pattern (computed dynamically from /api/history?hours=168) */}
        <article
          class={`detection-card ${historySummary.flagged ? 'card-flagged' : ''}`}
          data-detection="history"
        >
          <div class="detection-card-top">
            <span class="detection-kind">Account Access Log (7d)</span>
            <span
              class={`mini-badge ${
                historySummary.flagged ? 'badge-flagged' : 'badge-calm'
              }`}
            >
              {historySummary.flagged ? 'PATTERN NOTED' : 'ROUTINE'}
            </span>
          </div>
          {historySynthetic && (
            <div class="detection-synthetic-row">
              <span class="synthetic-tag" data-testid="synthetic-week-label">
                synthetic week (simulated)
              </span>
            </div>
          )}
          {historySummary.flagged ? (
            <>
              <div class="detection-headline">
                {`${historySummary.overnightParkedCount} overnight cloud checks while parked`}
              </div>
              <div class="detection-meta">
                {`Across ${historySummary.distinctNights} nights (00:00–05:59) near ${historySummary.hotspotCoords}° · ${historySummary.totalCloudQueries} total 7d queries`}
              </div>
            </>
          ) : (
            <>
              <div class="detection-headline">
                {`${historySummary.totalCloudQueries} routine daytime cloud lookups`}
              </div>
              <div class="detection-meta">
                0 recurring overnight parked checks in the past 168 hours
              </div>
            </>
          )}
        </article>

        {/* 2. Bluetooth Trip Correlation (Sweep BLE) */}
        <article
          class={`detection-card ${flaggedBleCount > 0 ? 'card-flagged' : ''}`}
          data-detection="ble"
        >
          <div class="detection-card-top">
            <span class="detection-kind">Bluetooth Trip Sweep</span>
            <span
              class={`mini-badge ${
                flaggedBleCount > 0 ? 'badge-flagged' : 'badge-calm'
              }`}
            >
              {flaggedBleCount > 0 ? 'FOLLOWING CAR' : 'SCANNING TRIPS'}
            </span>
          </div>

          {unknownBle.length > 0 ? (
            unknownBle.map((item) => (
              <div key={item.tag} class="detection-item-block">
                <div class="detection-headline">
                  {`Bluetooth tracker tag "${item.tag}" · ${item.trips_seen} ${
                    item.trips_seen === 1 ? 'trip' : 'trips'
                  } over ${item.days} ${item.days === 1 ? 'day' : 'days'}`}
                </div>
                <div class="detection-meta">
                  {item.status === 'flagged'
                    ? 'Unrecognised Bluetooth tracker tag travelling across repeated trips'
                    : 'Below multi-trip threshold — observing across ignition cycles'}
                </div>
              </div>
            ))
          ) : (
            <div class="detection-meta">No unrecognised Bluetooth tracker tags observed</div>
          )}

          {knownBle.length > 0 && (
            <div class="detection-known-line">
              {`Known cabin items ignored: ${knownBle.map((k) => k.tag).join(', ')}`}
            </div>
          )}
        </article>

        {/* 3. OBD-II Port Resource Manager (/dev/obd) */}
        <article
          class={`detection-card ${flaggedObdCount > 0 ? 'card-flagged' : ''}`}
          data-detection="obd"
        >
          <div class="detection-card-top">
            <span class="detection-kind">OBD-II Diagnostic Port (/dev/obd)</span>
            <span
              class={`mini-badge ${
                flaggedObdCount > 0
                  ? 'badge-flagged'
                  : obd.some((d) => d.status === 'blocked')
                    ? 'badge-blocked'
                    : 'badge-calm'
              }`}
            >
              {flaggedObdCount > 0
                ? 'UNKNOWN UID'
                : obd.some((d) => d.status === 'blocked')
                  ? 'UID BLOCKED'
                  : 'KNOWN TOOLS'}
            </span>
          </div>

          {obd.map((dev) => {
            const isUnknown = dev.status !== 'known';
            return (
              <div key={`${dev.device}-${dev.uid}`} class="obd-device-row">
                <div class="obd-device-info">
                  <div class="detection-headline">
                    {`${dev.device} (UID ${dev.uid}) · ${dev.requests} reqs · PID: ${dev.last_pid.toUpperCase()}`}
                  </div>
                  <div class="detection-meta">
                    {dev.status === 'known'
                      ? 'Authorised service scan tool — read-only diagnostics open'
                      : dev.status === 'blocked'
                        ? 'Driver-confirmed block active on /dev/obd for UID ' + dev.uid
                        : 'Repeated GPS/PID polling logged — read-only port stays open until confirmed'}
                  </div>
                </div>
                {isUnknown && (
                  <button
                    type="button"
                    class={`compact-action-btn ${
                      dev.status === 'blocked' ? 'btn-subtle' : 'btn-accent'
                    }`}
                    onClick={() =>
                      void onControl(dev.status === 'blocked' ? 'obd_unblock' : 'obd_block')
                    }
                  >
                    {dev.status === 'blocked' ? 'Unblock' : 'Block UID'}
                  </button>
                )}
              </div>
            );
          })}
        </article>
      </div>

      <aside class="safety-plan-note" aria-label="Safety planning note">
        <strong>Safety note:</strong> Removing or disabling a physical device abruptly can notify
        the person monitoring it. If you feel unsafe, consider reviewing a safety plan with a
        trusted support service before altering hardware.
      </aside>
    </section>
  );
}
