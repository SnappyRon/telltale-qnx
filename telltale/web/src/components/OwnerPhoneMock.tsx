import { useRef } from 'preact/hooks';
import type { PrecisionLevel, PrivacyMode, VehiclePosition } from '../types';

export interface CloudAppObservation {
  lastDisclosedAtMs: number | null;
  lastPrecision: PrecisionLevel;
  exactLat: number | null;
  exactLon: number | null;
  cityLat: number | null;
  cityLon: number | null;
}

interface OwnerPhoneMockProps {
  mode: PrivacyMode;
  cloudFlowPrecision: PrecisionLevel;
  cloudRefusedCount: number;
  actualPosition: VehiclePosition;
  observation: CloudAppObservation;
  nowMs: number;
}

// Projects vehicle lat/lon dynamically relative to the session origin (+/- 0.022 deg) into SVG map coords [0..260, 0..146].
// No coordinate literals are hardcoded in the UI.
function projectRelativePoint(
  lat: number,
  lon: number,
  origin: { lat: number; lon: number },
): { x: number; y: number } {
  const span = 0.022;
  const nx = Math.min(1, Math.max(0, (lon - (origin.lon - span)) / (span * 2)));
  const ny = Math.min(1, Math.max(0, (origin.lat + span - lat) / (span * 2)));
  return {
    x: 24 + nx * 212,
    y: 18 + ny * 110,
  };
}

export function OwnerPhoneMock({
  mode,
  cloudFlowPrecision,
  cloudRefusedCount,
  actualPosition,
  observation,
  nowMs,
}: OwnerPhoneMockProps) {
  const originRef = useRef<{ lat: number; lon: number } | null>(null);
  if (originRef.current === null) {
    originRef.current = { lat: actualPosition.lat, lon: actualPosition.lon };
  }

  const effectiveView: 'exact' | 'city' | 'stale' =
    cloudFlowPrecision === 'exact'
      ? 'exact'
      : cloudFlowPrecision === 'city'
        ? 'city'
        : 'stale';

  const displayLat = observation.exactLat ?? actualPosition.lat;
  const displayLon = observation.exactLon ?? actualPosition.lon;
  const pinPt = projectRelativePoint(displayLat, displayLon, originRef.current);
  const actualPt = projectRelativePoint(actualPosition.lat, actualPosition.lon, originRef.current);

  const elapsedSec =
    observation.lastDisclosedAtMs !== null
      ? Math.max(0, Math.floor((nowMs - observation.lastDisclosedAtMs) / 1000))
      : null;

  const freshnessText =
    effectiveView === 'stale'
      ? elapsedSec !== null
        ? `Nothing new · Last update ${Math.max(elapsedSec, 1)}s ago`
        : 'Nothing new · No recent feed'
      : 'Updated just now';

  return (
    <section class="panel phone-panel" aria-label="Owner Companion App View">
      <header class="panel-header compact-header">
        <div class="panel-title-group">
          <span class="panel-eyebrow">CO-OWNER VIEW</span>
          <h2 class="panel-title">Owner Companion App</h2>
        </div>
        <span
          class={`status-pill ${
            effectiveView === 'exact'
              ? 'pill-accent'
              : effectiveView === 'city'
                ? 'pill-muted-accent'
                : 'pill-neutral'
          }`}
        >
          {effectiveView === 'exact'
            ? 'SEES EXACT'
            : effectiveView === 'city'
              ? 'SEES CITY ONLY'
              : 'NOTHING NEW'}
        </span>
      </header>

      <div class="phone-frame-layout">
        <div class="smartphone-bezel">
          <div class="smartphone-statusbar">
            <span>9:41</span>
            <span class="smartphone-notch" />
            <span>LTE</span>
          </div>

          <div class="smartphone-app-header">
            <span class="phone-app-title">Vehicle Locator</span>
            <span class="phone-app-sub">{freshnessText}</span>
          </div>

          {/* Self-contained vector map of Sydney Harbour (zero external map tiles) */}
          <div class="smartphone-map-wrap">
            <svg
              viewBox="0 0 260 146"
              class="smartphone-map-svg"
              role="img"
              aria-label="Simulated owner smartphone map"
            >
              <rect width="260" height="146" fill="#0B111A" />

              {/* Stylized Port Jackson water channel */}
              <path
                d="M 0 58 C 52 54, 88 32, 138 36 C 182 40, 212 22, 260 20 L 260 66 C 216 70, 182 82, 140 74 C 96 66, 56 88, 0 92 Z"
                fill="#0F1D2E"
              />

              {/* Subtle street grid */}
              <g stroke="#182434" stroke-width="1">
                <line x1="36" y1="0" x2="36" y2="146" />
                <line x1="88" y1="0" x2="88" y2="146" />
                <line x1="148" y1="0" x2="148" y2="146" />
                <line x1="204" y1="0" x2="204" y2="146" />
                <line x1="0" y1="32" x2="260" y2="32" />
                <line x1="0" y1="104" x2="260" y2="104" />
                <line x1="0" y1="128" x2="260" y2="128" />
                {/* Harbour crossing */}
                <line x1="148" y1="26" x2="154" y2="82" stroke="#283B52" stroke-width="2" />
              </g>

              {effectiveView === 'exact' && (
                <g transform={`translate(${pinPt.x}, ${pinPt.y})`}>
                  <circle cx="0" cy="0" r="15" fill="#38BDF8" fill-opacity="0.2" />
                  <circle cx="0" cy="0" r="5.5" fill="#38BDF8" stroke="#0B111A" stroke-width="1.8" />
                </g>
              )}

              {effectiveView === 'city' && (
                <g>
                  <circle
                    cx="134"
                    cy="76"
                    r="46"
                    fill="#38BDF8"
                    fill-opacity="0.13"
                    stroke="#38BDF8"
                    stroke-width="1.4"
                    stroke-dasharray="5 4"
                  />
                  <text
                    x="134"
                    y="80"
                    text-anchor="middle"
                    fill="#E0F2FE"
                    font-size="12"
                    font-weight="650"
                  >
                    ~11 km City Zone
                  </text>
                </g>
              )}

              {effectiveView === 'stale' && (
                <g>
                  {/* Ghost indicator showing car actually moved on while app remains frozen */}
                  <circle
                    cx={actualPt.x}
                    cy={actualPt.y}
                    r="3.5"
                    fill="none"
                    stroke="#334155"
                    stroke-dasharray="2 2"
                  />
                  <g transform={`translate(${pinPt.x}, ${pinPt.y})`} opacity="0.65">
                    <circle cx="0" cy="0" r="6" fill="#64748B" stroke="#0B111A" stroke-width="1.6" />
                  </g>
                </g>
              )}
            </svg>
          </div>

          <div class="smartphone-readout">
            {effectiveView === 'exact' && (
              <>
                <span class="phone-coord-primary">
                  {`${displayLat.toFixed(5)}°, ${displayLon.toFixed(5)}°`}
                </span>
                <span class="phone-coord-caption">Street-level precision shared with cloud</span>
              </>
            )}
            {effectiveView === 'city' && (
              <>
                <span class="phone-coord-primary">
                  {`${(observation.cityLat ?? Number(actualPosition.lat.toFixed(1))).toFixed(1)}°, ${(
                    observation.cityLon ?? Number(actualPosition.lon.toFixed(1))
                  ).toFixed(1)}° · City Region`}
                </span>
                <span class="phone-coord-caption">
                  Coarse city region only — no sudden &ldquo;unavailable&rdquo; alert
                </span>
              </>
            )}
            {effectiveView === 'stale' && (
              <>
                <span class="phone-coord-primary phone-coord-stale">
                  Nothing new · Feed paused
                </span>
                <span class="phone-coord-caption">
                  {mode === 'unfollow'
                    ? `QNX refused ${cloudRefusedCount} cloud ${
                        cloudRefusedCount === 1 ? 'request' : 'requests'
                      } · In-car nav unaffected`
                    : 'Waiting for cloud telemetry'}
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
