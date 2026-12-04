import type {
  ClientFlow,
  ClientId,
  PrecisionLevel,
  PrivacyMode,
  RefusalReason,
  VehiclePosition,
} from '../types';

export interface FlowActivityState {
  lastDisclosureAt: number;
  disclosureCount: number;
  lastRefusalAt: number;
  refusalCount: number;
  lastRefusalReason: RefusalReason | null;
}

interface XRayStageProps {
  mode: PrivacyMode;
  sosReleased: boolean;
  position: VehiclePosition;
  flows: ReadonlyArray<ClientFlow>;
  activity: Record<ClientId, FlowActivityState>;
  unknownRefusals: { count: number; lastAt: number };
  bleFlagged: boolean;
  obdStatus: 'none' | 'known' | 'flagged' | 'blocked';
  nowMs: number;
}

interface EndpointSpec {
  id: ClientId;
  title: string;
  subtitle: string;
  uidLabel: string;
  leavesCarLabel: string;
  // Cubic Bezier from car core/gate to endpoint card anchor
  fullPath: string;
  // Stub path from car core to kernel boundary gate (flashes red on refusal)
  gatePath: string;
  gatePoint: { x: number; y: number };
  cardBox: { x: number; y: number; w: number; h: number };
  align: 'left' | 'right';
}

const ENDPOINTS: ReadonlyArray<EndpointSpec> = [
  {
    id: 'navigation',
    title: 'Navigation',
    subtitle: 'In-cabin turn-by-turn',
    uidLabel: 'UID 210',
    leavesCarLabel: 'STAYS IN CAR',
    fullPath: 'M 412 228 C 350 228, 308 118, 240 118',
    gatePath: 'M 412 228 C 388 228, 370 205, 352 192',
    gatePoint: { x: 352, y: 192 },
    cardBox: { x: 14, y: 58, w: 226, h: 118 },
    align: 'left',
  },
  {
    id: 'sos',
    title: 'SOS / eCall',
    subtitle: 'SCHED_FIFO 35 · Emergency',
    uidLabel: 'UID 240',
    leavesCarLabel: 'CRASH PULSE ONLY',
    fullPath: 'M 412 292 C 350 292, 308 398, 240 398',
    gatePath: 'M 412 292 C 388 292, 370 315, 352 328',
    gatePoint: { x: 352, y: 328 },
    cardBox: { x: 14, y: 338, w: 226, h: 118 },
    align: 'left',
  },
  {
    id: 'cloud',
    title: 'Owner App / Cloud',
    subtitle: "A carmaker's cloud uplink",
    uidLabel: 'UID 220',
    leavesCarLabel: 'LEAVES CAR',
    fullPath: 'M 498 228 C 562 228, 604 118, 680 118',
    gatePath: 'M 498 228 C 524 228, 542 206, 560 192',
    gatePoint: { x: 560, y: 192 },
    cardBox: { x: 680, y: 58, w: 226, h: 118 },
    align: 'right',
  },
  {
    id: 'insurer',
    title: 'Insurer',
    subtitle: 'Usage-based policy feed',
    uidLabel: 'UID 230',
    leavesCarLabel: 'LEAVES CAR',
    fullPath: 'M 498 292 C 562 292, 604 398, 680 398',
    gatePath: 'M 498 292 C 524 292, 542 314, 560 328',
    gatePoint: { x: 560, y: 328 },
    cardBox: { x: 680, y: 338, w: 226, h: 118 },
    align: 'right',
  },
];

function strokeSpecForFlow(
  client: ClientId,
  precision: PrecisionLevel,
  sosReleased: boolean,
): {
  stroke: string;
  width: number;
  dash?: string;
  glow: boolean;
  label: string;
} {
  if (client === 'sos' && sosReleased && precision === 'exact') {
    return {
      stroke: '#F43F5E',
      width: 4.0,
      glow: true,
      label: 'EXACT · SOS LIVE',
    };
  }
  switch (precision) {
    case 'exact':
      return {
        stroke: '#38BDF8',
        width: 3.5,
        glow: true,
        label: 'EXACT GPS',
      };
    case 'city':
      return {
        stroke: '#38BDF8',
        width: 2.3,
        dash: '10 7',
        glow: false,
        label: 'CITY (~11 KM)',
      };
    case 'speed':
      return {
        stroke: '#7DD3FC',
        width: 1.9,
        dash: '3 6',
        glow: false,
        label: 'SPEED ONLY',
      };
    case 'none':
    default:
      return {
        stroke: '#1E293B',
        width: 1.5,
        dash: client === 'sos' ? '4 6' : undefined,
        glow: false,
        label: client === 'sos' ? 'DORMANT' : 'CUT OFF',
      };
  }
}

export function XRayStage({
  mode,
  sosReleased,
  position,
  flows,
  activity,
  unknownRefusals,
  bleFlagged,
  obdStatus,
  nowMs,
}: XRayStageProps) {
  const specById = new Map<ClientId, EndpointSpec>(
    ENDPOINTS.map((ep) => [ep.id, ep]),
  );

  return (
    <section class="panel xray-panel" aria-label="Vehicle Location Data-Flow X-Ray">
      <header class="panel-header">
        <div class="panel-title-group">
          <span class="panel-eyebrow">LIVE DATA-FLOW X-RAY</span>
          <h2 class="panel-title">QNX Location Guardian (/dev/location)</h2>
        </div>
        <div class="xray-legend" aria-label="Flow precision legend">
          <span class="legend-item">
            <span class="legend-line legend-exact" /> Exact
          </span>
          <span class="legend-item">
            <span class="legend-line legend-city" /> City / Speed
          </span>
          <span class="legend-item">
            <span class="legend-line legend-cut" /> Cut / Dormant
          </span>
          <span class="legend-item">
            <span class="legend-dot legend-refusal" /> Kernel Refusal
          </span>
        </div>
      </header>

      <div class="xray-canvas-wrap">
        <svg
          class="xray-svg"
          viewBox="0 0 920 510"
          role="img"
          aria-label="Top-down vehicle diagram showing real-time location flows to Navigation, SOS, Owner Cloud, and Insurer"
        >
          <defs>
            <radialGradient id="cabinAmbient" cx="50%" cy="50%" r="46%">
              <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.11" />
              <stop offset="65%" stop-color="#0F172A" stop-opacity="0.04" />
              <stop offset="100%" stop-color="#090D13" stop-opacity="0" />
            </radialGradient>

            <linearGradient id="carBodyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#1E293B" />
              <stop offset="50%" stop-color="#141C27" />
              <stop offset="100%" stop-color="#1B2534" />
            </linearGradient>

            <linearGradient id="carGlassGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#0B131E" />
              <stop offset="55%" stop-color="#111E2E" />
              <stop offset="100%" stop-color="#090E16" />
            </linearGradient>

            <filter id="cyanGlow" x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <filter id="redGlow" x="-35%" y="-35%" width="170%" height="170%">
              <feGaussianBlur stdDeviation="4.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle architectural telemetry grid */}
          <g class="xray-grid" stroke="#16202C" stroke-width="1" opacity="0.65">
            <line x1="40" y1="255" x2="880" y2="255" stroke-dasharray="2 8" />
            <circle cx="455" cy="255" r="132" fill="url(#cabinAmbient)" stroke="#1B2736" />
            <circle
              cx="455"
              cy="255"
              r="174"
              fill="none"
              stroke="#182331"
              stroke-dasharray="4 6"
            />
          </g>

          {/* Kernel credential boundary markers (left: in-car / emergency, right: external uplinks) */}
          <g class="boundary-markers">
            <line
              x1="560"
              y1="38"
              x2="560"
              y2="468"
              stroke={mode === 'unfollow' ? '#38BDF8' : '#263445'}
              stroke-width="1.2"
              stroke-dasharray="5 5"
              opacity={mode === 'unfollow' ? '0.65' : '0.45'}
            />
            <rect
              x="484"
              y="14"
              width="154"
              height="22"
              rx="4"
              fill="#0D131C"
              stroke="#243244"
            />
            <text
              x="561"
              y="29"
              text-anchor="middle"
              fill="#CBD5E1"
              font-size="12"
              font-weight="600"
            >
              EXTERNAL UPLINK GATE
            </text>

            <rect
              x="284"
              y="14"
              width="136"
              height="22"
              rx="4"
              fill="#0D131C"
              stroke="#243244"
            />
            <text
              x="352"
              y="29"
              text-anchor="middle"
              fill="#CBD5E1"
              font-size="12"
              font-weight="600"
            >
              IN-CABIN / SAFETY
            </text>
          </g>

          {/* Flow conduits & pulse animations driven directly by state.flows */}
          {flows.map((flow) => {
            const ep = specById.get(flow.client);
            if (!ep) return null;
            const act = activity[ep.id];
            const spec = strokeSpecForFlow(ep.id, flow.precision, sosReleased);
            const isActiveFlow = flow.precision !== 'none';
            const recentDisclosure = nowMs - act.lastDisclosureAt < 900;
            // Dormant SOS checks are expected background state; reserve red gate flash for active blocks.
            const recentRefusal =
              nowMs - act.lastRefusalAt < 1150 && act.lastRefusalReason !== 'dormant';
            const pulseColor = ep.id === 'sos' && sosReleased ? '#FB7185' : '#7DD3FC';
            const leavesText = flow.leaves_car
              ? ep.id === 'sos'
                ? 'CRASH PULSE ONLY'
                : 'LEAVES CAR'
              : 'STAYS IN CAR';

            return (
              <g key={ep.id} data-client-flow={ep.id}>
                {/* Base track */}
                <path
                  d={ep.fullPath}
                  fill="none"
                  stroke="#141D29"
                  stroke-width={Math.max(spec.width + 2, 4)}
                  stroke-linecap="round"
                />

                {/* Active / cut precision line */}
                <path
                  d={ep.fullPath}
                  fill="none"
                  stroke={spec.stroke}
                  stroke-width={recentDisclosure ? spec.width + 0.9 : spec.width}
                  stroke-dasharray={spec.dash}
                  stroke-linecap="round"
                  opacity={isActiveFlow ? (recentDisclosure ? 1 : 0.78) : 0.55}
                  filter={spec.glow ? 'url(#cyanGlow)' : undefined}
                  class={isActiveFlow ? 'conduit-active' : 'conduit-cut'}
                />

                {/* Continuous subtle flow carrier + event-triggered disclosure packet */}
                {isActiveFlow && (
                  <path
                    key={`pulse-${ep.id}-${act.disclosureCount}`}
                    d={ep.fullPath}
                    fill="none"
                    stroke={pulseColor}
                    stroke-width={spec.width + 1.4}
                    stroke-linecap="round"
                    pathLength={100}
                    stroke-dasharray="14 100"
                    class="conduit-packet-pulse"
                    filter="url(#cyanGlow)"
                  />
                )}

                {/* Kernel refusal flash at the /dev/location boundary gate */}
                {recentRefusal && (
                  <g class="refusal-gate-flash" filter="url(#redGlow)">
                    <path
                      d={ep.gatePath}
                      fill="none"
                      stroke="#EF4444"
                      stroke-width="4"
                      stroke-linecap="round"
                    />
                    <circle
                      cx={ep.gatePoint.x}
                      cy={ep.gatePoint.y}
                      r="11"
                      fill="#EF4444"
                      fill-opacity="0.36"
                      stroke="#FCA5A5"
                      stroke-width="2.2"
                    />
                    <line
                      x1={ep.gatePoint.x - 4.5}
                      y1={ep.gatePoint.y - 4.5}
                      x2={ep.gatePoint.x + 4.5}
                      y2={ep.gatePoint.y + 4.5}
                      stroke="#FFFFFF"
                      stroke-width="2.2"
                      stroke-linecap="round"
                    />
                    <line
                      x1={ep.gatePoint.x + 4.5}
                      y1={ep.gatePoint.y - 4.5}
                      x2={ep.gatePoint.x - 4.5}
                      y2={ep.gatePoint.y + 4.5}
                      stroke="#FFFFFF"
                      stroke-width="2.2"
                      stroke-linecap="round"
                    />
                    <rect
                      x={ep.gatePoint.x - 58}
                      y={ep.gatePoint.y - 34}
                      width="116"
                      height="19"
                      rx="4"
                      fill="#450A0A"
                      stroke="#EF4444"
                      stroke-width="1"
                    />
                    <text
                      x={ep.gatePoint.x}
                      y={ep.gatePoint.y - 21}
                      text-anchor="middle"
                      fill="#FEE2E2"
                      font-size="12"
                      font-weight="700"
                    >
                      EACCES · BLOCKED
                    </text>
                  </g>
                )}

                {/* Endpoint Node Card inside SVG for crisp 1920x1080 alignment */}
                <g transform={`translate(${ep.cardBox.x}, ${ep.cardBox.y})`}>
                  <rect
                    width={ep.cardBox.w}
                    height={ep.cardBox.h}
                    rx="10"
                    fill="#0E141D"
                    stroke={
                      recentRefusal
                        ? '#EF4444'
                        : ep.id === 'sos' && sosReleased
                          ? '#F43F5E'
                          : isActiveFlow
                            ? '#274059'
                            : '#1C2532'
                    }
                    stroke-width={recentRefusal || (ep.id === 'sos' && sosReleased) ? '1.8' : '1.2'}
                  />

                  {/* Top metadata row: Leaves/Stays pill + UID */}
                  <rect
                    x="12"
                    y="9"
                    width={ep.id === 'sos' ? 126 : 104}
                    height="19"
                    rx="4"
                    fill={ep.id === 'navigation' ? '#0F293A' : '#161F2C'}
                  />
                  <text
                    x="18"
                    y="23"
                    fill={ep.id === 'navigation' ? '#7DD3FC' : '#CBD5E1'}
                    font-size="12"
                    font-weight="700"
                  >
                    {leavesText}
                  </text>
                  <text
                    x={ep.cardBox.w - 12}
                    y="23"
                    text-anchor="end"
                    fill="#94A3B8"
                    font-size="12"
                    font-family="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {ep.uidLabel}
                  </text>

                  {/* Endpoint name & role */}
                  <text
                    x="12"
                    y="45"
                    fill="#F1F5F9"
                    font-size="16"
                    font-weight="650"
                  >
                    {ep.title}
                  </text>
                  <text x="12" y="62" fill="#CBD5E1" font-size="12">
                    {ep.subtitle}
                  </text>

                  {/* Precision status pill */}
                  <rect
                    x="12"
                    y="71"
                    width="116"
                    height="21"
                    rx="4"
                    fill={
                      ep.id === 'sos' && sosReleased
                        ? '#3B121D'
                        : isActiveFlow
                          ? '#0E293C'
                          : '#171E29'
                    }
                    stroke={
                      ep.id === 'sos' && sosReleased
                        ? '#F43F5E'
                        : isActiveFlow
                          ? '#38BDF8'
                          : '#334155'
                    }
                    stroke-width="0.9"
                  />
                  <text
                    x="70"
                    y="85.5"
                    text-anchor="middle"
                    fill={
                      ep.id === 'sos' && sosReleased
                        ? '#FECACA'
                        : isActiveFlow
                          ? '#BAE6FD'
                          : '#CBD5E1'
                    }
                    font-size="12"
                    font-weight="700"
                  >
                    {spec.label}
                  </text>

                  {/* Live API Served / Refused counters */}
                  <text
                    x="12"
                    y="107"
                    fill="#CBD5E1"
                    font-size="12"
                    font-family="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    Served: <tspan fill="#F8FAFC" font-weight="700">{flow.served}</tspan>
                  </text>
                  <text
                    x={ep.cardBox.w - 12}
                    y="107"
                    text-anchor="end"
                    fill={recentRefusal || flow.refused > 0 ? '#FECACA' : '#94A3B8'}
                    font-size="12"
                    font-family="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    Refused: <tspan font-weight="700">{flow.refused}</tspan>
                  </text>
                </g>
              </g>
            );
          })}

          {/* Original Top-Down Architectural Vehicle Silhouette (centered at x=455, y=255) */}
          <g class="vehicle-silhouette" transform="translate(455, 255)">
            {/* Subtle BLE Sweep detection halo when an unknown tag is flagged */}
            {bleFlagged && (
              <circle
                cx="0"
                cy="18"
                r="108"
                fill="none"
                stroke="#38BDF8"
                stroke-width="1.2"
                stroke-dasharray="6 6"
                opacity="0.45"
                class="ble-halo-ring"
              />
            )}

            {/* Four recessed tires */}
            <rect x="-54" y="-82" width="10" height="34" rx="4" fill="#0B0F15" stroke="#293545" />
            <rect x="44" y="-82" width="10" height="34" rx="4" fill="#0B0F15" stroke="#293545" />
            <rect x="-54" y="46" width="10" height="36" rx="4" fill="#0B0F15" stroke="#293545" />
            <rect x="44" y="46" width="10" height="36" rx="4" fill="#0B0F15" stroke="#293545" />

            {/* Sculpted symmetric chassis body (no brand cues) */}
            <path
              d="M -36 -112
                 C -20 -122, 20 -122, 36 -112
                 C 46 -102, 48 -78, 48 -52
                 L 49 62
                 C 49 92, 42 110, 28 116
                 C 12 121, -12 121, -28 116
                 C -42 110, -49 92, -49 62
                 L -48 -52
                 C -48 -78, -46 -102, -36 -112 Z"
              fill="url(#carBodyGrad)"
              stroke="#3B4D63"
              stroke-width="1.8"
            />

            {/* Side mirrors */}
            <path
              d="M -48 -44 L -60 -39 C -62 -38, -62 -33, -58 -32 L -48 -34 Z"
              fill="#182230"
              stroke="#3B4D63"
              stroke-width="1.2"
            />
            <path
              d="M 48 -44 L 60 -39 C 62 -38, 62 -33, 58 -32 L 48 -34 Z"
              fill="#182230"
              stroke="#3B4D63"
              stroke-width="1.2"
            />

            {/* Front DRL light bar (calm glacier cyan) & rear tail lamp */}
            <path
              d="M -31 -110 Q 0 -117 31 -110"
              fill="none"
              stroke="#38BDF8"
              stroke-width="2.2"
              stroke-linecap="round"
              opacity="0.85"
            />
            <path
              d="M -29 113 Q 0 117 29 113"
              fill="none"
              stroke={sosReleased ? '#F43F5E' : '#475569'}
              stroke-width="2.2"
              stroke-linecap="round"
            />

            {/* Hood crease lines */}
            <path d="M -24 -104 L -18 -58" stroke="#28374A" stroke-width="1.1" />
            <path d="M 24 -104 L 18 -58" stroke="#28374A" stroke-width="1.1" />

            {/* Panoramic cabin glasshouse */}
            <path
              d="M -34 -46
                 C -24 -58, 24 -58, 34 -46
                 L 36 52
                 C 26 64, -26 64, -36 52 Z"
              fill="url(#carGlassGrad)"
              stroke="#2E4057"
              stroke-width="1.4"
            />

            {/* Windshield & rear glass dividers */}
            <path d="M -32 -22 Q 0 -29 32 -22" fill="none" stroke="#223144" stroke-width="1.2" />
            <path d="M -32 34 Q 0 40 32 34" fill="none" stroke="#223144" stroke-width="1.2" />

            {/* Central QNX Location Guardian Core Node (locd) */}
            <circle
              cx="0"
              cy="4"
              r="26"
              fill="#0A1522"
              stroke={sosReleased ? '#F43F5E' : '#38BDF8'}
              stroke-width="1.8"
              filter="url(#cyanGlow)"
            />
            <text
              x="0"
              y="1"
              text-anchor="middle"
              fill="#F1F5F9"
              font-size="12"
              font-weight="700"
            >
              locd
            </text>
            <text
              x="0"
              y="14"
              text-anchor="middle"
              fill="#7DD3FC"
              font-size="12"
              font-family="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              UID
            </text>

            {/* OBD-II footwell port marker (driver side lower dash) */}
            {obdStatus !== 'none' && (
              <g transform="translate(-26, -34)">
                <circle
                  cx="0"
                  cy="0"
                  r="5"
                  fill={obdStatus === 'known' ? '#475569' : '#38BDF8'}
                />
                {obdStatus === 'flagged' && (
                  <circle cx="0" cy="0" r="9" fill="none" stroke="#38BDF8" stroke-width="1.2" />
                )}
                <title>{`OBD-II diagnostic port: ${obdStatus}`}</title>
              </g>
            )}

            {/* Rear cargo BLE sighting marker when flagged */}
            {bleFlagged && (
              <g transform="translate(22, 76)">
                <circle cx="0" cy="0" r="5" fill="#38BDF8" />
                <circle cx="0" cy="0" r="9.5" fill="none" stroke="#7DD3FC" stroke-width="1.2" />
                <title>Flagged unknown BLE tag travelling across trips</title>
              </g>
            )}
          </g>

          {/* Live GNSS Vehicle Telemetry Pill below car */}
          <g transform="translate(310, 408)">
            <rect
              width="290"
              height="68"
              rx="9"
              fill="#0D131C"
              stroke="#223042"
              stroke-width="1.2"
            />
            <text
              x="145"
              y="21"
              text-anchor="middle"
              fill="#CBD5E1"
              font-size="12"
              font-weight="600"
            >
              GNSS RECEIVER (SIMULATED · 1 HZ)
            </text>
            <text
              x="145"
              y="42"
              text-anchor="middle"
              fill="#F8FAFC"
              font-size="16"
              font-weight="650"
              font-family="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {`${position.lat.toFixed(5)}°, ${position.lon.toFixed(5)}°`}
            </text>
            <text
              x="145"
              y="59"
              text-anchor="middle"
              fill="#7DD3FC"
              font-size="12.5"
              font-family="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {`${position.kmh} km/h · Trip #${position.trip}${
                unknownRefusals.count > 0 ? ` · Unknown UIDs blocked: ${unknownRefusals.count}` : ''
              }`}
            </text>
          </g>
        </svg>
      </div>
    </section>
  );
}
