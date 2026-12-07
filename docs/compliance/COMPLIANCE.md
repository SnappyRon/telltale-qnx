# Telltale: competition compliance checklist

**Authoritative source:** the official rules at https://qnx.devpost.com/rules. A snapshot of Dec 4, 2026 is in `rules-snapshot-2026-12-04.txt`; re-check it weekly, since the rules say they can change. Section numbers below refer to the rules.

**Owner:** the Captain. **Every reviewer verifies the relevant rows** in its review, and nothing merges with a ❌ in its scope.

Legend: ✅ satisfied (with evidence) · 🟡 in progress · ⏳ due later · ❓ escalated to the Operator.

## A. Eligibility (§3), confirmed by the Operator, not the Captain

| # | Requirement | Status | Evidence / action |
|---|---|---|---|
| A1 | Entrant is 18+ at time of entry | ✅ | Operator confirmed (24), Dec 4 |
| A2 | Not resident in a prohibited/OFAC-sanctioned country | ✅ | Operator resides in the Philippines (not in the rules' list or comprehensively sanctioned), confirmed Dec 4 |
| A3 | Not an employee/agent/family of BlackBerry, QNX, Devpost or a judge | ✅ | Operator confirmed none, Dec 4 |
| A4 | No financial or preferential support or commercial license from the sponsor (§4) | ✅ | Free non-commercial QNX Everywhere SDP license only |
| A5 | One submission; registered on Devpost ("Join hackathon") | ✅ | Operator confirmed registered, Dec 4 |

## B. Project requirements (§4)

| # | Requirement | Status | Evidence / action |
|---|---|---|---|
| B1 | Working software that runs on QNX 8.0 (QEMU allowed) | 🟡 | `telltale/qnx/` runs on QNX 8.0 aarch64le in QEMU; spike proven in `playground/telltale/RESULTS.md` |
| B2 | Category: **Automotive & Mobility** (software-defined vehicle) | ✅ | Decided Dec 4 |
| B3 | Installs and runs consistently, and **functions as depicted** in the video and text | ⏳ | Final QA rehearsal from a clean clone on Dec 12; video recorded only from the real build |
| B4 | New work created Nov 2 – Dec 15, 2026 | ✅ | Repo created Dec 2, 2026; all commits dated in the window |
| B5 | Third-party SDKs/APIs/data used only as their terms allow | 🟡 | **Google Gemini API** (default, Operator's own AI Studio project, free tier, no billing) and **Anthropic Claude API** (optional); only counts with fixed fact and placeholder labels are sent; free-tier prompts may be used by the provider; npm deps must be MIT/BSD/Apache (list in `telltale/ai/THIRD_PARTY_NOTICES.md`); **all location, BLE and OBD data is synthetic**; no scraped data |
| B6 | Original work, solely owned, no IP violation (§4 IP, §7) | ✅ (AI use confirmed OK by QNX, Dec 5; keep the disclosure) | No copied code beyond licensed deps; original SVG art; no brand logos. **AI-assisted development: see ❓E1** |
| B7 | Open-source use builds upon and enhances, and complies with licenses | 🟡 | Track in `THIRD_PARTY_NOTICES.md` |
| B8 | No malicious code (§7) | ✅ | The "non-compliant app", "tracker dongle" and "tamper demo" are benign simulations inside our own processes, labelled as such |

## C. Submission requirements (§4)

| # | Requirement | Status | Evidence / action |
|---|---|---|---|
| C1 | Public GitHub repo with all source, assets and instructions | ⏳ | Make `SnappyRon/qnx-self-healing-cockpit` public before submitting (consider renaming to `telltale`) |
| C2 | OSI license **detected in the GitHub About section** | ✅ | MIT `LICENSE` at the root; verify the About panel shows "MIT" once public |
| C3 | Repo **shows it genuinely builds/runs on QNX 8.0** (not just named) | 🟡 | Makefile using `qcc -Vgcc_ntoaarch64le`, QNX headers/APIs, a test script with real on-target output |
| C4 | Build and run instructions: **QNX version, target, toolchain** | ⏳ | README: QNX SDP 8.0, QEMU aarch64le (TCG) via mkqnximage, qcc/gcc_ntoaarch64le, host macOS + Linux container |
| C5 | Text description of features and functionality | ⏳ | Devpost write-up (Dec 12–13) |
| C6 | **Evidence of QNX use:** identify files, functions and output | ⏳ | README table: file → function → QNX API (resmgr_attach, iofunc_client_info_ext, name_attach/MsgSendPulse, ClockCycles, procmgr_ability, spawn…) |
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
| Technological implementation | Resource managers, kernel-verified identity, pulses at FIFO priority, supervision, signed ledger | Test results in the repo; real output |
| Design | A complete product experience: X-ray, phone view, controls, receipts, discreet alerts | Polished dashboard; coherent story |
| Potential impact | Real problem (NYT 2023, state laws CA/LA/NY); **why a real-time foundation**: SOS release that preempts everything, fail-closed restart, kernel-enforced isolation | Measured (emulated) crash-release latency, restart test |
| Innovation & AI creativity | The car proves what left it (ledger); AI detective over the ledger, BLE and OBD logs; non-obvious use of resource managers | QNX-refereed explanations (Google Gemini API once the live gate passes) with the rules fallback |
| Bonus: QNX-specific tech | Native message passing, resource managers, microkernel restart, real-time priorities, ability controls | README QNX-API table |

## E. Open questions, escalated to the Operator

| # | Question | Why it matters | Captain's recommendation |
|---|---|---|---|
| ✅E1 | **RESOLVED Dec 5:** Devpost/QNX replied that AI use is OK, and recommend disclosing it (`clarification-reply.md`). Action: a clear AI-disclosure section in the README and the Devpost text. *History:* **AI-assisted development.** **Clarification email SENT by the Operator to support@devpost.com on Dec 4, 2026 (awaiting a reply; save it as `clarification-reply.md`).** The rules don't mention AI coding tools. They allow "technical assistance" if the submission is "the Entrant's ideas and creativity" and the Entrant "owns all rights" (§4 IP). Prize verification checks "the role of the potential winner in the creation" (§8) | Ambiguity, and §11 says entrants "must submit a written request for clarification" | (1) The Operator sends a short written clarification request to Devpost support (draft provided). (2) Disclose AI assistance honestly in the README. (3) The Operator keeps directing the product decisions and must be able to explain the design. |
| ✅E2 | Eligibility A1–A3, A5 | Resolved Dec 4 | Confirmed by the Operator |
| ❓E3 | Naming real companies/products in the **text** description (e.g. citing the NYT story, OEM privacy modes, patents as prior art) | Trademark rule applies to the video explicitly; nominative citation in text is normally fine | Cite in the README/Devpost text as references only, with no logos; keep the video brand-free |

## Devpost disclosure draft

Telltale's optional AI explainer uses the Google Gemini API. Only counts with fixed fact and placeholder labels are sent. Free-tier prompts may be used by the provider. QNX supplies every number, and the AI's wording must pass a fixed vocabulary check on QNX before it is shown. Use the provider disclosure with the external AI flow after the Captain verifies the recorded run.
