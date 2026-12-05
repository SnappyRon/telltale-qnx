# T-WEB-5: insights on the dashboard ("QNX referees the AI", made visible)

**Owner:** `tt-web-impl-agy`. **Branch:** `tt/web` (after `main` is merged in and T-WEB-4 is merged to main); merge `tt/httpd` for the D7 schemas.
**Reviewers:** `tt-web-rev-kilo` (code) and `tt-uiux-rev-kilo` (visual), then gate G3.
**Data:** D7 (`/api/facts`, `/api/insights`, SSE `fact`, `insight`, `obd_request`). The mock must implement D7 faithfully, including rejections.

## Scope
1. **Driver view:**
   - an "Insight" card in plain words, e.g. *"Your car was checked 47 times while parked overnight, on 4 nights."*;
   - a source label, **"Explained by AI · checked by your car"** or **"Rule-based summary"**;
   - "Show evidence" opens the receipt range.
   - No engineering identifiers.
2. **X-ray view, the trust anchor (the judges' wow moment):**
   - a small flow: `tt_detect facts (counts only)` → `AI explanation` → **`QNX referee`** → shown or rejected;
   - a **live "Rejected" event**: when the referee rejects an insight, show it struck through with the reason ("number 52 not in any fact", "coordinates not allowed");
   - every accepted insight shows its fact ids and receipt seq range.
3. **OBD unblock pending** (G1-C6): "Unblock requested · confirm on the car console", the same pattern as D6.
4. Mock: D7 endpoints plus a demo button "Try a bad AI answer", which makes the mock post a wrong-number insight so the rejection appears. On QNX, the same button posts to `/api/insights`. It's a **demo control**, grouped with the other demo controls in the X-ray only.

## Acceptance criteria
- [ ] W23: insights render in both views with correct source labels; no identifiers in the Driver view
- [ ] W24: a rejected insight appears live in the X-ray with the referee's reason (mock and live QNX)
- [ ] W25: provenance (fact ids and receipt range) on every accepted insight
- [ ] W26: OBD unblock pending state
- [ ] W27: contract and verify (extended only) pass against the mock and live QNX; bundle < 150 KB gzipped; no external requests
