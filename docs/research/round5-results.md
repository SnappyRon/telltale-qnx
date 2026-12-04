# Round 5 results (Dec 4, 2026)

**Method:**
1. Three blind persona researchers (pitch coach, QNX engineer, QNX judge) applied the 8-test brief, producing 15 concepts.
2. Captain shortlist plus a competitor scan (`competitor-repos-2026-12-04.md`).
3. An independent harsh judge panel verified the claims and scored the candidates.

**Panel ranking:**

| Rank | Candidate | Win % (rough) |
|---|---|---|
| 1 | **Unfollow** | ~6 |
| 2 | SafeVoice | ~4 |
| 3 | Firebreak | ~3 |
| 4 | Kneel | ~2 |
| 5 | Holding Pattern | ~2 |
| 6 | Clockwork Heart | ~2 |

## Unfollow
- **Tagline:** "One tap cuts every stalker out of your car, and your SOS keeps working."
- **Verified facts:**
  - The Dowdall/Mercedes story appeared in the **NYT on Dec 31, 2023** (not The Markup).
  - Tesla co-owner case (Reuters/CNBC, Dec 2023): Tesla was dismissed and the couple settled.
  - FCC 24-38 is an FNPRM: questions, no final rule.
  - **California SB 1394 (2024)** mandates an in-car disable for connected-vehicle location access, phased in from July 2026.
- **`shm_revoke`:** there's no direct Linux primitive, but the same outcome is achievable by other designs. Say "no direct Linux primitive".
- **Android Automotive** has a global location switch plus an ADAS location bypass. The real gap is the **cloud upload path in the TCU vs the SOS path**. Model that, not an in-car abuser app.
- **The demo must include a non-compliant telematics process that ignores the stop command and is cut off by the kernel anyway.** Otherwise it's just a toggle.
- **Tone:** sober. Cite the NYT and SB 1394, no re-enacted victim or dramatized abuser, and show a map, not a person in fear.

## Fatal objections to the others
- **SafeVoice:** 8+ "AI proposes, QNX gate decides" repos exist, and Lynk fixed its incident with one rule. CHAI is a navigation hijack, so say "inspired by".
- **Clockwork Heart:** a textbook demo with no real user, in a crowded medical/trace space.
- **Holding Pattern:** NATS failed safe on purpose; isolation doesn't fix a logic error.
- **Firebreak:** "you built QNX's brochure"; crowded.
- **Kneel:** execution risk.
