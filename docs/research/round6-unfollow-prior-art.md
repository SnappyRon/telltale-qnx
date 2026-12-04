# Round 6: Unfollow prior-art and red-team review (Dec 4, 2026)

Four independent agents worked on this round: an OEM/regulation analyst, a patent/academic researcher, an E/E architect, and two red-team judges.

## Verdict: the idea as pitched is NOT novel
- **Already shipped:** an in-car privacy mode where SOS still works. GM OnStar Location Services off, Toyota Privacy Mode, Porsche Privacy Mode (eCall kept), BMW, SEAT/Cupra, Mazda, Mitsubishi. Tesla shows which app is viewing the car's location (2024.20).
- **Patented:** Ford US10531341B1 "eCall Plus to eCall Only" (granted 2020); Ford's "Stealth mode" application (abandoned). Phone patents that keep E911 location.
- **Mandated:**
  - California SB 1394 (in-car switch; only a driver inside the car can turn it back on). SB 719 (2026) delayed this to MY2031 for new cars and Jul 1, 2027 for existing cars.
  - Louisiana Act 225 and New York GBL laws.
  - EU eCall Reg 2015/758 Art. 6 requires eCall to be dormant and separate.
- **The mechanism is old:** revocable capabilities (Redell 1974), L4/seL4 unmap/revoke, CHERI. QNX documents `shm_revoke` "secure buffers".
- **Architecture flaw:** in most cars the TCU owns both the GNSS receiver and the modem, so revoking on the cockpit OS does nothing to cloud tracking. This is valid only for central-compute/zonal cars, QNX Hypervisor hosts that own the GNSS, or TCUs running QNX.
- **Threat-model flaw:** abusers use the OEM cloud/app account, aftermarket trackers and AirTags, not compromised in-car processes.
- **Mechanism looks contrived:** shared memory for about 40 bytes at 1–10 Hz, and SIGSEGV as the enforcement method. A resource manager plus kernel credentials is more natural.
- **Safety flaw:** "Location unavailable" in the abuser's app can trigger escalation.

## What is still genuinely open (gaps)
1. Every shipped mode is a policy the TCU/cloud chooses to honour. No architecture guarantee was found.
2. There's no proof to the driver that data really stopped flowing.
3. US law doesn't mandate keeping SOS working.
4. "Technologically infeasible" exemptions leave older cars without the feature.

## Improved concept proposed by the reviewers ("Location Guardian" / "Driver Data Firewall")
- `/dev/location` resource manager as the only source of position, with a policy table keyed on kernel-verified identity.
- Per-recipient precision: navigation full, cloud coarse or none, insurer speed-only, SOS released only on a crash pulse.
- A hash-chained, HMAC-signed disclosure ledger: proof of what left the car.
- Supervisor restart that is fail-closed for privacy and keeps SOS working, with measured timing.
- AI that flags covert-tracking patterns in the ledger, and turns plain language into a validated policy.
- Survivor-safe UX: no decoy location (rejected on ethical and legal grounds).
- Honest scope: applies to central-compute/QNX-owned GNSS architectures; cloud controls are still needed.
- **Red-team estimates (subjective):** as-is ~5–8% chance of any award; improved ~15–22%.
