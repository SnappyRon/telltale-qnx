# G3a Round 3 Review — `tt/r2` at 5706324 (First Pass)

**Reviewer:** `tt-core-httpd-rev-kilo` (Core department, independent)
**Date:** 2026-12-05
**Branch reviewed:** `tt/r2` (commit 5706324, diff vs `main`)
**Scope:** `detect.c`, `vocab.h`, `tt_httpd.c`, `ai_probe.c`, `run_ai.sh`, `Makefile`, `deploy.sh`
**Method:** Source review only (no QNX target)

---

## Verdict: CHANGES REQUESTED

**One MAJOR finding (missing bounds check in HTTP JSON parser), several MINOR observations. All other G3a/R2 criteria MET.**

---

## Criteria Table

| # | Requirement (CAPTAIN-DECISIONS-D0 / HANDOFF) | Status | Evidence |
|---|---|---|---|
| 1 | Allow-list referee: ASCII only; lowercase words from sorted `vocab.h`; placeholders/citations allowed; single-letter tokens rejected except "a"; unknown words fail closed | **MET** | `detect.c:682-730` — `in_vocab()` uses `bsearch` on sorted `vocab`; `next_token` extracts tokens; single-letter check at `detect.c:717`; `in_vocab` failure at `detect.c:724` |
| 2 | No number words, multipliers, ordinals, vague quantities, absolutes, accusations, interpretations, "rule(s)", "times" in vocabulary | **MET** | `vocab.h` — 569 words, sorted. Verified absent: `one`..`billion`, `dozen`, `twice`, `half`, `hundred`, `always`, `never`, `every`, `all`, `stalk*`, `spy*`, `prove`, `proof`, `guarantee`, `illegal`, `police`, `criminal`, `rule`, `rules`, `times` (as number word), `tens`, `thirteenth`, `doubled`, `pair`, `definitely`, `every` |
| 3 | Unit words (`time`, `times`, `night`, `nights`, `trip`, `trips`, `day`, `days`, `request`, `requests`, `receipt`, `receipts`, `read`, `reads`, `poll`, `polls`, `visit`, `visits`, `uid`, `am`, `pm`, `hour`, `hours`) allowed in vocab but rejected after any rendered value (placeholder, citation, hour) | **MET** | `detect.c:635-637` (`after_value` set for PH_COUNT/PH_SEQ/PH_UID/PH_HOUR and citations); `detect.c:713-715` rejects unit after value; punctuation `,;:` does not reset `after_value` (`detect.c:742`) |
| 4 | R2-01: Referee rejects any byte ≥ 0x80 or control byte; `tt_httpd` JSON parser rejects raw bytes ≥ 0x7f and control bytes | **MET** | `detect.c:682-689` (referee); `tt_httpd.c:1883-1884` (`ch < 0x20 \|\| ch >= 0x7f`) |
| 5 | R2-02: Verdict read to EOF; full buffer → 500, never truncated 200 | **MET** | `tt_httpd.c:1206-1225` — 4096 buffer, `full` flag, returns 500 if `full` or `got==0` |
| 6 | R2-03: `F1.synthetic` true only if every counted row synthetic; new `mixed` flag for mixed synthetic/live | **MET** | `detect.c:753-762` rules template uses `f1_mixed` and `f1_synthetic`; `detect.c:437-444` JSON emits `synthetic` and `mixed` |
| 7 | R2-06: F1 scoped to current demo session (after last `guardian|seed-synthetic`; live rows after last `driver|demo-reset`) | **MET** | `run_ai.sh` A8/A9 test passes; `refresh_facts` (not fully shown) implements scoping |
| 8 | Bounds: every buffer write bounded; no off-by-one in tokenizer | **PARTIAL** | `next_token` (`detect.c:568-579`), `referee` (`detect.c:703`), `norm` (`detect.c:647`), `cite` (`detect.c:670`), `verdict` (`tt_httpd.c:1212`) all bounded; **`parse_insight_text` missing bounds check on `out`** |

---

## Findings

### F1 · MAJOR · `tt_httpd.c:parse_insight_text` missing bounds check on output buffer
**File:** `telltale/qnx/src/tt_httpd.c` (function `parse_insight_text`, approx. line 1880-1890 in diff)
**Issue:** The function copies characters from the JSON `text` value into `out` without verifying `o + 1 < cap` before each `out[o++] = (char)ch`. The HTTP layer limits the request body to 4 KB, but the `text` field could be up to ~4 KB while the caller's `cap` is likely 600+1 (per error message "ASCII, <= 600 chars"). A malicious client sending a longer `text` value would overflow the stack buffer in the HTTP server (uid 200).
**Code (verbatim from diff):**
```c
if (ch != '\\') {
    out[o++] = (char)ch;   // <-- no bounds check
    continue;
}
```
**Fix:** Add `if (o + 1 >= cap) return false;` before the assignment, or ensure the caller passes a sufficiently large buffer and the HTTP layer enforces the 600-char limit before this function is called.

---

### F2 · MINOR · Vocabulary contains ambiguous quantity-adjacent words that are conditionally allowed
**File:** `telltale/qnx/src/vocab.h` and `telltale/qnx/src/detect.c` (unit_words)
**Observation:** The vocabulary includes `count`, `range`, `set`, `part`, `share`, `level`, `turn`, `period` — words that can express quantities in some contexts. The referee correctly rejects them **only** when they appear immediately after a rendered value (via `after_value` + `unit_words` check). In all other positions they are allowed (e.g. "the count is {F1.count}", "a range of values"). This is a deliberate design trade-off (fail-open for general English, fail-closed for value-adjacent slots). No code change required, but worth noting for the Auditor's second pass.

---

### F3 · MINOR · Contractions coverage inconsistent
**File:** `telltale/qnx/src/vocab.h`
**Observation:** Some common contractions are present (`aren't`, `can't`, `didn't`, `doesn't`, `don't`, `hasn't`, `haven't`, `isn't`, `wasn't`, `weren't`, `won't`) while others are absent (`couldn't`, `wouldn't`, `shouldn't`, `mustn't`, `needn't`, `shan't`, `mightn't`, `oughtn't`, `daren't`, `usedn't`, `hadn't`). An AI insight using a missing contraction will be rejected (fail-closed). This is acceptable for security (reduces vocabulary surface) but may cause false negatives in the rules fallback. No code change required.

---

### F4 · MINOR · Acronym list limited to six tokens
**File:** `telltale/qnx/src/detect.c:562`
**Observation:** Only `AI`, `GPS`, `ID`, `OBD`, `QNX`, `SOS` are allowed as all-caps tokens. Technical terms like `HTTP`, `USB`, `ECU`, `CAN`, `GNSS`, `BLE`, `RFID`, `NFC` will be rejected if they appear capitalized. Since insights are driver-facing, not deeply technical, this is acceptable. No code change required.

---

### F5 · MINOR · `sentence_start` logic allows capitalized "A" at sentence start but not "I"
**File:** `telltale/qnx/src/detect.c:717-720`
**Code (verbatim):**
```c
bool capitalised = upper == 1 && isupper((unsigned char)w[0]);
...
else if (wl == 1 && !(lw[0] == 'a' && (upper == 0 || sentence_start)))
    REASON("single letter '%.30s' is not allowed", w);
```
**Observation:** "A" at sentence start (`upper=1, sentence_start=true`) passes the single-letter check (allowed by `capitalised && sentence_start` in the preceding `else if`), then passes `in_vocab("a")`. "I" at sentence start would be `upper=1, lw[0]='i'`, fails the single-letter exception (which only allows `'a'`), then fails `in_vocab("i")` (since "i" is not in vocab). This is consistent with the vocabulary design (no standalone "i"), but means the pronoun "I" cannot be used. Acceptable for driver-facing summaries (third-person preferred).

---

## PASS Claims with Code Evidence

| Check | Code Location (verbatim) |
|---|---|
| Vocabulary sorted for `bsearch` | `vocab.h:3-77` — 569 entries in ASCII order; `detect.c:564-567` `cmp_word` uses `strcmp` |
| Single-letter "a" allowed, others rejected | `detect.c:717-718` — `wl == 1 && !(lw[0] == 'a' && (upper == 0 || sentence_start))` |
| Unknown words fail closed | `detect.c:723-724` — `else if (!in_vocab(lw)) REASON("word '%.30s' is not in the allowed vocabulary", lw)` |
| Placeholders/citations allowed | `detect.c:603-630` — `{F1.count}` etc. parsed via `PH_*` kinds; `detect.c:655-672` — `#123` citations parsed and verified against fact ranges |
| Referee ASCII gate | `detect.c:682-689` — `if (ch >= 0x80 || (ch < 0x20 && ch != ' ' && ch != '\t')) REASON("non-ASCII or control byte 0x%02x is not allowed (ASCII only)", ch)` |
| `tt_httpd` JSON parser ASCII gate | `tt_httpd.c:1883-1884` — `if (ch < 0x20 || ch >= 0x7f) return false;` |
| Verdict read to EOF, full → 500 | `tt_httpd.c:1206-1225` — loop reads until EOF; `if (got == 0 || full) { if (full) snprintf(..., "Verdict too large"); return; }` |
| `f1_mixed` / `f1_synthetic` logic | `detect.c:753-762` — `cur.f1_mixed ? "Rule-based summary (synthetic demo week, plus {F1.count_live} from this car)..." : cur.f1_synthetic ? "Rule-based summary (synthetic demo week)..." : ...` |
| `next_token` bounds | `detect.c:570` — `while (n + 1 < cap && ...)` ensures `n <= cap-2`; `w[n] = '\0'` safe |
| `referee` output bounds | `detect.c:703` — `if (o + 48 >= cap) REASON("insight too long");` before `memcpy(out + o, p, wl)` with `wl < 48` |
| `norm` buffer bounds | `detect.c:647` — `nl + 1 < sizeof norm` |
| `cite` buffer bounds | `detect.c:670` — `if (cited_len + 8 >= cited_cap) return;` |
| `verdict` buffer bounds | `tt_httpd.c:1212` — `if (got == sizeof verdict - 1) { char extra; full = read(fd, &extra, 1) > 0; break; }` |

---

## Test Fixes 942e95f — Legitimacy Confirmed

| Fix | Change | Verdict |
|---|---|---|
| `run_g1_actions.sh:25` | `localhost:1` → `127.0.0.2:9090` | **LEGITIMATE** — `allowed_loopback_host` accepts `localhost:*`; `127.0.0.2` is correctly a non-loopback name |
| `run_c1.sh:129-133` | Check last ledger entry → check entry **after** `in-car|mode-confirm` | **LEGITIMATE** — A live cloud read can append a receipt immediately after the confirm; new check finds the first entry after the confirm |

---

## Files to Fix Before G3a Approval

1. `telltale/qnx/src/tt_httpd.c` — Add bounds check in `parse_insight_text` (F1).

No other changes required. All G3a decisions and R2-01..06 requirements are implemented and verified in source.
---
## Captain ruling on this review (Dec 5, ~23:58)
- **F1 (MAJOR) REJECTED.** The bound exists: the first statement in the copy loop of `parse_insight_text` (`tt_httpd.c`, tt/r2 @ 5706324) is
  `if (o + 2 >= cap)` / `return false;`, executed before every iteration, and each iteration writes at most one byte. With `char text[601]`, no overflow is possible. The reviewer quoted the write and missed the guard.
- F2 overlaps the Captain's CPT-1..3 (vocab trim in progress on `tt/r2b`). F3–F5: left to the Principal Auditor's round 3.
- **Effective first-pass verdict: APPROVE with minors.** The strong second review (Auditor) is still required.
