# Telltale: competition compliance checklist

**Authoritative source:** the official rules at https://qnx.devpost.com/rules. A snapshot of Dec 4, 2026 is in `rules-snapshot-2026-12-04.txt`; re-check it weekly, since the rules say they can change. Section numbers below refer to the rules.

**Owner:** the Captain. **Every reviewer verifies the relevant rows** in its review, and nothing merges with a ❌ in its scope.

Legend: ✅ satisfied (with evidence) · 🟡 in progress · ⏳ due later · ❓ escalated to the Operator.

## A. Eligibility (§3), confirmed by the Operator, not the Captain

| # | Requirement | Status | Evidence / action |
|---|---|---|---|
| A1 | Entrant is 18+ at time of entry | ✅ | Operator confirmed, Dec 4 |
| A2 | Not resident in a prohibited/OFAC-sanctioned country | ✅ | Operator confirmed an eligible country of residence (not in the rules' list or comprehensively sanctioned), Dec 4 |
| A3 | Not an employee/agent/family of BlackBerry, QNX, Devpost or a judge | ✅ | Operator confirmed none, Dec 4 |
| A4 | No financial or preferential support or commercial license from the sponsor (§4) | ✅ | Free non-commercial QNX Everywhere SDP license only |
| A5 | One submission; registered on Devpost ("Join hackathon") | ✅ | Operator confirmed registration and plans one submission in Automotive & Mobility (the official rules allow multiple distinct submissions; one submission is a project choice) |

## B. Project requirements (§4)

| # | Requirement | Status | Evidence / action |
|---|---|---|---|
| B1 | Working software that runs on QNX 8.0 (QEMU allowed) | 🟡 | `telltale/qnx/` runs on QNX 8.0 aarch64le in QEMU; target B test runs recorded in `telltale/qnx/test/R4_RESULTS.md` and `telltale/qnx/test/logs/r4fix/10-run_ai.log` (early spike in `archive/playground/telltale/RESULTS.md`); final release/recording-target check pending |
| B2 | Category: **Automotive & Mobility** (software-defined vehicle) | ✅ | Decided Dec 4 |
| B3 | Installs and runs consistently, and **functions as depicted** in the video and text | ⏳ | Final QA rehearsal from a clean clone on Dec 12; video recorded only from the real build |
| B4 | New work created Nov 2 – Dec 15, 2026 | ✅ | This repository's Git history shows commits dated Dec 2–8, 2026 within the submission window (the official rules also permit significant in-window updates to older projects) |
| B5 | Third-party SDKs/APIs/data used only as their terms allow | 🟡 | The optional Google Gemini API explainer defaults to `gemini-3.5-flash-lite`. In the Captain’s live check on target C, Google returned HTTP 200 and QNX accepted the insight. Only fixed labels and counts are sent. Free-tier prompts may be used by the provider. QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown. npm deps are MIT/BSD/Apache/ISC and self-hosted fonts are SIL OFL 1.1 (listed in `telltale/web/THIRD_PARTY_NOTICES.md`); **all location, BLE and OBD data is synthetic**; no scraped data |
| B6 | Original work, solely owned, no IP violation (§4 IP, §7) | ✅ (AI use confirmed OK by QNX, Dec 5; keep the disclosure) | Telltale application and artwork are project originals. Third-party code, tooling adaptations, dependencies and fonts are identified with their licenses; no brand logos. **AI-assisted development: see ✅E1** |
| B7 | Open-source use builds upon and enhances, and complies with licenses | 🟡 | Tracked in `telltale/web/THIRD_PARTY_NOTICES.md` and the QEMU script acknowledgement in root `README.md` |
| B8 | No malicious code (§7) | ✅ | The "non-compliant app", "tracker dongle" and "tamper demo" are benign simulations inside our own processes, labelled as such |

## C. Submission requirements (§4)

| # | Requirement | Status | Evidence / action |
|---|---|---|---|
| C1 | Public GitHub repo with all source, assets and instructions | ⏳ | Make `SnappyRon/telltale-qnx` public before submitting (publish only the sanitized release branch) |
| C2 | OSI license **detected in the GitHub About section** | 🟡 | Root MIT `LICENSE` is checked in; verify the GitHub About panel shows "MIT" once public |
| C3 | Repo **shows it genuinely builds/runs on QNX 8.0** (not just named) | 🟡 | Makefile using `qcc -Vgcc_ntoaarch64le`, QNX headers/APIs, a test script with real on-target output |
| C4 | Build and run instructions: **QNX version, target, toolchain** | ⏳ | README: QNX SDP 8.0, QEMU aarch64le (TCG) via mkqnximage, qcc/gcc_ntoaarch64le, host macOS + Linux container |
| C5 | Text description of features and functionality | ⏳ | Devpost write-up (Dec 12–13) |
| C6 | **Evidence of QNX use:** identify files, functions and output | 🟡 | Root `README.md` table maps file:function → QNX API (`resmgr_attach`, `iofunc_client_info_ext`, `name_attach`/`MsgSendPulsePtr`, `slogf`, `ClockCycles`, `procmgr_ability`, supervision via `tt_super.c:arm_death_pulses()` and native process-death notification, POSIX `fork`/`execv` for launching children); target output in `telltale/qnx/test/R4_RESULTS.md`; carry QNX inventory into Devpost description |
| C7 | Video **under 3 min**, public on YouTube, **shows it running on the target** | ⏳ | Show the QEMU QNX console (`pidin`, `ls /dev/location*`) alongside the dashboard |
| C8 | Video has **no third-party trademarks** and no copyrighted music/material | ⏳ | No car-brand names or logos, no "AirTag"/Apple, no news-site logos or screenshots. Say "a carmaker" and "Bluetooth tracker tags". Music: none or royalty-free with a licence saved |
| C9 | English | ✅ | |
| C10 | Bonus prizes: QNX-specific tech (automatic); Codelab (needs a URL to a tutorial written during the period) | ⏳ | Optional tutorial "QNX 8.0 on Apple Silicon + your first resource manager". A project can win only one bonus prize |
| C11 | No PII in the submission (§5) | 🟡 | Synthetic coordinates (Sydney CBD loop), no real home addresses, no Operator email in the repo or video |
| C12 | Submit before **Dec 15, 2:00 pm ET = Dec 16, 6:00 am AEDT**; internal target Dec 14; save Devpost drafts early | ⏳ | Draft by Dec 11 |
| C13 | Testing access free and unrestricted until judging ends (Jan 29, 2027) | ⏳ | Keep the repo public and unchanged in substance through Jan 29 |

## D. Judging alignment (§6). Every task card states which criterion it serves.

| Criterion | How Telltale answers it | Proof we must show |
|---|---|---|
| Stage 1 (fits theme, uses required SDK) | SDV privacy/safety on QNX 8.0 | On-target video and source |
| Technological implementation | Resource managers, QNX-reported identity, pulses at FIFO priority, supervision, signed ledger | Test results in the repo; real output |
| Design | A complete product experience: X-ray, Screen view, controls, receipts, discreet alerts | Polished dashboard; coherent story |
| Potential impact | Real problem (NYT 2023, state laws CA/LA/NY); **why a real-time foundation**: fixed-priority crash IPC and measured emulated SOS release, fail-closed restart, kernel-enforced isolation | Measured (emulated) crash-release latency, restart test |
| Innovation & AI creativity | The guardian signs records of disclosure leases and summarizes refusals; AI detective over the ledger, BLE and OBD logs; non-obvious use of resource managers | Optional Google Gemini API with `gemini-3.5-flash-lite` and a QNX rules fallback. The video shows QNX rejecting a canned bad answer and accepting an answer generated by the Google Gemini API. [Live Gemini call and QNX readback](../evidence/PUBLIC-EVIDENCE.md#live-gemini-call-and-qnx-readback). |
| Bonus: QNX-specific tech | Native message passing, resource managers, microkernel restart, real-time priorities, ability controls | README QNX-API table |

## E. Open questions, escalated to the Operator

| # | Question | Why it matters | Captain's recommendation |
|---|---|---|---|
| ✅E1 | **RESOLVED Dec 5:** Devpost/QNX replied that AI use is OK, and recommend disclosing it (`clarification-reply.md`). Action: keep the clear AI-disclosure section in the README and Devpost text, and include approved plain-text Google Gemini API Devpost copy with the free-tier prompt-use note. *Dated history (Dec 4, 2026):* Operator emailed Devpost support for written clarification under §11; reply received Dec 5 and saved as `clarification-reply.md`. | Ambiguity under §4 IP / §8 prize verification / §11 | (1) Disclose AI assistance honestly in the README and Devpost text. (2) Keep the Operator directing product decisions and able to explain the design. |
| ✅E2 | Eligibility A1–A3, A5 | Resolved Dec 4 | Confirmed by the Operator |
| ❓E3 | Naming real companies/products in the **text** description (e.g. citing the NYT story, OEM privacy modes, patents as prior art) | Trademark rule applies to the video explicitly; nominative citation in text is normally fine | Cite in the README/Devpost text as references only, with no logos; keep the video brand-free |
