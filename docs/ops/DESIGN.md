# UI/UX Design & Dashboard Engineering Department

**Approved by the Operator:** Dec 5, 2026. **Why:** the dashboard is the first thing judges see, and G0 scored Design 5/10.
**Goal:** a distinctive, professionally engineered interface that makes Telltale's QNX behaviour *understandable at a glance* and memorable. It must not look like a generic template.

## Team

| Role | Agent | Platform | Why this choice |
|---|---|---|---|
| UI/UX Design Implementer | `tt-uiux-design-claude` | Claude Opus subagent (Captain-launched, fresh context) | Strongest available design and vision model. It can render and screenshot its own work |
| Independent UI/UX Reviewer | `tt-uiux-rev-agy` | Agy, Gemini, **account 1** (existing session repurposed; no new login) | Must see images (the Kilo models reject image input). A different model family from the designer |
| Frontend implementation | Web department (`tt-web-impl-agy`; backup: the designer) | Agy / Claude | Implements the approved design in `telltale/web/` |
| Visual + technical verification | `tt-web-rev-kilo` (code, text-level checks) + Captain (looks at screenshots and the running app) | | |

## Workflow
`Design Implementer → Independent UI/UX Reviewer → corrections → Captain approval (inspects the real screens) → frontend implementation → visual + technical verification`

- **The Captain never approves from reports alone.** It opens the design screens and the running dashboard itself.

## Design inputs (all agents read these)
- **What we must communicate:** `docs/strategy/telltale-brief.md`, `telltale/ARCHITECTURE.md` (§4 is the only data source; §6 is the honest-scope rules), `docs/audits/AUDIT-G0-baseline.md` (the judge's view and the design weaknesses).
- **Current implementation:** `telltale/web/` (Preact + Vite), `telltale/web/HANDOFF.md`, and the screenshots in `telltale/web/screenshots/`.
- **Rules:** `docs/compliance/COMPLIANCE.md`:
  - no third-party trademarks or logos (no car brands, no product names);
  - original art only;
  - fonts and icons must be open-licensed (OFL/MIT/Apache) and bundled (self-hosted), because the dashboard is served offline by QNX.

## Acceptance criteria (measurable)

| # | Criterion | How it is checked |
|---|---|---|
| U1 | **Truthful data:** every number, status and animation is bound to a §4 API field or SSE event. No decorative or fake telemetry | A data-binding table in the design spec (element → field). The reviewer spot-checks it |
| U2 | **Glanceable story:** in 5 seconds a judge can tell (a) who is getting location now, (b) that tracking is cut off, (c) the proof it's off and (d) that SOS still works | Reviewer's 5-second test on each key screen, with written results |
| U3 | **Accessibility:** WCAG 2.2 AA (text contrast ≥ 4.5:1, UI ≥ 3:1), keyboard operable, visible focus, `prefers-reduced-motion` honoured, status never conveyed by color alone | Contrast table + keyboard walk-through |
| U4 | **Layouts:** 1920×1080 (video, primary), 1440×900 and 1280×800 (judges' laptops). No horizontal scroll, no clipped text | Screenshots at all three sizes |
| U5 | **Performance:** animations use transform/opacity only (60 fps), JS+CSS < 150 KB gzipped, no runtime CDN or external requests, no new heavy dependencies | Build output + network log |
| U6 | **Visual identity:** a named design language with tokens (color, type, spacing, radius, elevation, motion), original iconography, consistent components. Clearly not a stock template | Design spec + reviewer's "generic component" audit |
| U7 | **QNX made visible:** the interface truthfully shows the microkernel story: the resource-manager gate, kernel-verified identity, the FIFO-priority crash pulse, supervisor restart and the signed ledger | Reviewer + Captain check against ARCHITECTURE §3 |
| U8 | **Honesty markers:** MOCK vs QNX source badge (D4); "(emulated)" timing labels; "simulated" footer; restrained, non-fear tone | Text checks |

## Deliverables
- `telltale/design/DESIGN-SPEC.md` contains:
  - the concept and visual identity rationale (with researched references, described, never copied);
  - tokens;
  - component inventory;
  - motion spec;
  - the data-binding table (U1);
  - accessibility notes.
- High-fidelity screens for the 8 storyboard states at 1920×1080, plus the 2 laptop sizes for 2 key states.
  - **On the design canvas** (Operator decision, Dec 5: **no Figma, canvas only**): https://claude.ai/artifact/LHepwCto9oHy3UxHLxaTvf (private until the Operator shares it).
  - One artboard per state; the Captain publishes the designer's files.
- Reviews in `telltale/reviews/UIUX-r<n>.md`.

## Decision log
- **Dec 5, ~07:15. Two views (Operator approved).**
  - **Driver view:** the real in-car product. Glanceable, no engineering detail.
  - **QNX X-ray view:** for judges. Schematic, kernel uids, priorities, receipts, demo controls.
  - A toggle between them on the same moment, for the video cut "what the driver sees → what QNX is doing".
- **Dec 5. C1 applies to the UI:** loosening privacy is a *pending* request confirmed on the in-car QNX console (uid 205), not a browser hold.
- **Round 2** was sent to `tt-uiux-design-claude`: 5 Driver states, 5 X-ray states, a laptop check, and the design system v0.2.
- **Dec 5, ~08:35. CAPTAIN DESIGN APPROVAL: APPROVED WITH CONDITIONS** (Lampline v0.3, 19 boards on the canvas).
  - **Inputs:**
    - UIUX-r1 (Gemini, 7.2/10, CHANGES REQUIRED);
    - designer round 3 (all F-01..F-16 addressed);
    - UIUX-r2 (Kilo vision reviewer, 7.9/10, conditional APPROVE; notes for 13 boards in `UIUX-r2-notes.md`, the 6 remaining in `UIUX-r2.md`);
    - the Captain's own inspection of the renders.
  - **Conditions, carried into the BUILD (D.4) instead of another design round:**
    - (M1) lamp and tracker status consistent across boards for the same state; the UI derives it from `ble.status` only;
    - (M2) remove the hollow middle band in the Driver tiles: tighten the tile height, or put the last-record time there;
    - (M3) self-host the five woff2 font files (OFL); no runtime Google Fonts request (offline QNX).
  - **Rejected:** UIUX-r2 S2 (uid/pid on the Driver board) contradicts the Driver-view rule (no engineering identifiers).
  - **Build order:** after G1 integration (Deputy C9). The build must pass U1–U8 again on the real QNX source.
