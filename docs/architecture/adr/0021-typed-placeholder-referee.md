# ADR-0021: Typed-placeholder referee for AI explanations

**Status:** Accepted (D7 + D7 amendment). Implemented on `tt/httpd` @ `8cb4ebd` (`b88ad22`..`8cb4ebd`). G3a round 2: PASS WITH ACTIONS.

**Context:** QNX must be the trust anchor for any text the LLM writes.

**Decision:** the LLM never writes a number or a unit.

- **Typed placeholders.** It may cite facts only through typed placeholders. QNX renders each value with its own unit:
  - `PH_COUNT` → "84 signed receipts";
  - `PH_SEQ` → "receipt #105";
  - `PH_UID` → "uid 271";
  - `PH_HOUR` → "5 am".
- **The referee.** `tt_detect` runs it in C, in a separate verifier uid 291 under the abilities-denied model. It rejects:
  - any free digit;
  - number words and unit words;
  - a unit word that follows a rendered value;
  - accusation and absolute terms;
  - a forged "rules" label.
- **Labels and provenance.** Every accepted insight carries `synthetic`, `evidence` and its provenance (`chain_head`, `receipts`, `stale`).

**Consequences:**

- The numbers are correct by construction.
- Words are filtered by a **deny-list**, which is open-ended. Round 2 still found accepted bypasses: Unicode digits, Roman numerals, misspellings, homoglyphs and spaced-out letters (R2-01, R2-04).

**Deputy: concur with a dissent on the word filter.** Before an LLM connects (T-AI-2), replace the deny-list with an **allow-list**:

- **Text rules:**
  - ASCII only;
  - tokens must be lowercase dictionary words from a compiled list of about 400–600 explanation words, plus placeholders and citations;
  - no single-letter tokens except "a";
  - capitalised tokens only at the start of a sentence.
- **Why:** this closes every bypass class in R2-01 and R2-04 structurally. An unknown word fails closed. Expected cost is about 2–3 h, plus `run_ai` cases.
- **Public claim:** the video and README say "**QNX supplies every number; the AI's wording passes a fixed vocabulary check**". They never say "QNX verifies the AI's claims".
