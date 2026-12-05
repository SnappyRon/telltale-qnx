# Dashboard Quality Review DQ-1: shared brief

- **Requested by:** the Operator, Dec 6, 2026, about 05:10 AEDT.
- **Commissioned by:** the Captain.
- **Reviewers (independent; don't read each other's reports until the challenge round):**
  - Principal System Architect (Deputy);
  - Principal QNX Technical Auditor;
  - Principal UI/UX Designer;
  - **Principal Automotive HMI and QNX Cockpit UX Expert** (new).
- **Benchmark:** premium, professionally designed automotive cockpit HMI, not hackathon average. Do not approve mediocre work just because it functions or looks "fine".

## What the product is (read this first; judge fitness for purpose)

Telltale is **car anti-stalking privacy on QNX 8.0**. It is not an instrument cluster.
- **QNX processes:** `locd`, a resource manager that guards location; `tt_detect`, the referee; `tt_super`, the supervisor; `tt_httpd`.
- **What they produce:** signed receipts for every location access, refusals, a Bluetooth-tag-follows-car finding, a port device block, and an in-car confirm (uid 205, `tt_button`).
- **How it is served:** the dashboard ("Lampline", Preact, a single file) is served by `tt_httpd` on QNX over HTTP plus SSE, and viewed in a browser that stands in for the car's centre display or a phone.

**Two views:**
- **Screen** is the in-car product.
- **QNX X-ray** shows the mechanism, for judges.

There is **no speed, RPM or ADAS data**. Recommending fake gauges or invented telemetry is out of scope and dishonest.
- **What you can recommend:** better presentation of the real telemetry (receipts, refusals, lease and guardian state, restart timings, SSE events, priorities).
- **"Real-time telemetry"** here means those QNX events.

## Where to look (inspect the real thing, not reports)

**Source:**
- `telltale/web/` (`src/App.tsx` and its components, styles, `mock/server.ts`);
- `telltale/design/DESIGN-SPEC.md` (Lampline v0.3);
- `docs/ops/DESIGN.md`;
- `telltale/ARCHITECTURE.md`;
- `docs/architecture/CONFIRM-WORKFLOW.md`;
- `docs/architecture/CAPTAIN-DECISIONS-D0.md` (D4, D8, D9, D10).

**Prior reviews:** `telltale/reviews/UIUX-r1.md`, `T-WEB-5-*`, `WEB-confirm-g2-r1.md`.

**Screens already rendered:** `telltale/design/screens/{r2,r3,g2,build}/`.

**Canvas (design boards):** https://claude.ai/artifact/LHepwCto9oHy3UxHLxaTvf. There is no Figma file; the Figma connector isn't authenticated, so don't wait for it.

**Running instances:**
- **Your own mock** (preferred for interaction):
  ```
  cd telltale/web && PORT=<your port> npm run mock
  ```
  Use **your assigned port only**. Never stop processes you did not start. Port 8080 is the Operator's mock: don't touch it.
- **Screenshots:** `npm run screenshots` (Playwright plus local Chrome), or your own Playwright script. Write output to `docs/reviews/dashboard-quality/shots/<your-role>/`.
- **Live QNX (GET only):**
  - target C: http://localhost:9092 (reviewers' target);
  - target A: http://localhost:9090 (the Operator's; look but never change it).
  - Allowed: `GET` pages, `/api/state`, `/api/facts`, SSE.
  - **No POST, no mode changes, no ssh, no deploy, no QEMU.**
  - Target A runs an older build (pre-D8 wording). Note any difference from main rather than scoring it as a regression.

## Hard rules (binding; a recommendation that breaks one is rejected)

1. **No trademarks or logos**, and no copying a manufacturer's distinctive trade dress.
   - You may cite Mercedes-Benz, BMW, Audi, Porsche, Volvo and others as research.
   - Recommendations must be original techniques, not "make it look like brand X".
   - Say "QNX-based" only where a public source verifies it. Cite the source.
2. **Synthetic data only, labelled.** No invented numbers presented as real.
3. **Honest scope.**
   - No safety-certification claims.
   - Never claim "physical button", "only the driver", "phone or the internet can't…", or coercion protection.
   - Approved claim wording: "QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown."
4. **Performance budget.**
   - JS+CSS gzip must stay at or under **60 KB** (now about 37 KB).
   - Fonts are self-hosted; no CDN at runtime (offline QNX build).
   - No continuous animations while idle.
   - Respect `prefers-reduced-motion`.
   - It must run in a plain browser on any OS.
5. **Schedule.**
   - Feature freeze **Dec 11**; submit **Dec 14**. That leaves about 4 working days for changes.
   - Rank everything by impact against effort. Mark each item MUST (before the video), SHOULD, or COULD/post-hackathon.
6. **Web only.** No QNX C changes come out of this review; flag any QNX-side need as a separate item.

## Required output

Write `docs/reviews/dashboard-quality/<role>-r1.md`, where `<role>` is `architect`, `auditor`, `uiux` or `hmi`, containing:

1. **Verdict:** EXCEPTIONAL / STRONG / ADEQUATE / WEAK, with a one-paragraph rationale.
2. **Scores out of 10**, each with one line of evidence, for:
   1. visual sophistication;
   2. authenticity versus modern cockpits;
   3. layout, typography, hierarchy and instrument design;
   4. telemetry presentation and data visualisation;
   5. motion, transitions and micro-interactions;
   6. warnings, alerts and system status;
   7. cognitive load, glanceability, readability and accessibility;
   8. QNX integration, rendering performance and responsiveness;
   9. consistency, detail and feasibility;
   10. innovation, differentiation and demo impact.

   Score 7 = good professional work; 9+ = would stand out at an OEM design review.
3. **Weaknesses**, each with evidence (screenshot path, `file:line`, measured value).
4. **Missed opportunities**: techniques professional HMI teams use that we don't.
5. **Recommendations**: numbered `<ROLE>-NN`, each with priority, effort (S/M/L) and a **measurable acceptance criterion**.
6. **What must not change** (things that already work and should be protected).

Keep it under about 400 lines. Be concrete; "improve hierarchy" without a criterion will be discarded.

## Process after round 1

1. **Challenge round:** each reviewer reads the others' reports and writes a short rebuttal or endorsement.
2. **Consolidation:** the Captain consolidates the reports, with final rulings.
3. **Implementation:** UI/UX and frontend implementers on `tt/web`.
4. **Review round 2:** the same reviewers.
5. **Final approval:** the Captain.
