# Telltale (formerly "Unfollow"): project brief (Dec 4, 2026)

Status: leading candidate. The Operator approved the prior-art check and the core feasibility test; the full build is not yet approved. Research: `docs/research/round5-results.md`, `docs/research/round6-unfollow-prior-art.md`, `docs/research/competitor-repos-2026-12-04.md`.

**Name:** Telltale (Operator's choice, Dec 4; a dashboard warning light + "telltale sign"). Avoid "SignalSweep" (existing ESP32 tracker scanner) and Haven.
**Tagline:** "The warning light your car never had: see who's tracking your car, cut them off, and get proof it's really off, while your SOS keeps working."
**Category:** Automotive & Mobility.
**Bonus target:** Best use of QNX-specific technologies.

## The problem
- **NYT, Dec 31, 2023:** a woman with a restraining order couldn't stop her husband tracking her car through the carmaker's app (his name was on the loan). A $400 mechanic disconnect also killed her SOS.
- **Reuters, Dec 2023:** a Tesla co-owner tracking case. The judge ruled both owners had a right to the app.
- **Laws:**
  - California SB 1394 (2024): in-car switch; only a driver in the car can re-enable it. Delayed by SB 719 (2026) to MY2031 for new cars and Jul 1, 2027 for existing cars.
  - Louisiana and New York laws (2025).
  - EU eCall Art. 6 requires eCall to stay dormant and separate.
- **Abusers also hide AirTag-style tags and plug-in OBD trackers in cars.** Sources: eSafety Australia (Dec 2025), NNEDV Safety Net, NYU VehicleSec 2025.

## What already exists (credit it)
- **In-car privacy modes that keep SOS:** GM OnStar, Toyota, Porsche, BMW, Cupra, Mazda, Mitsubishi.
- **Ford patent US10531341B1** ("eCall Only" mode).
- **Phone alerts for unknown AirTags** (Apple/Google, the IETF DULT draft, AirGuard).
- **Car detecting trackers:**
  - FCA patent **US 12696094** (granted Jul 2026; vehicle radios find unknown BLE/UWB devices against a registry, naming AirTag/Tile/SmartTag);
  - Ford application US 2022/0250582;
  - Toyota application US 2017/0208074 (unauthorized OBD device detection);
  - ProCMotive (2017) and Man-in-the-OBD (2022), which profile and filter dongle requests;
  - Stellantis Secure Gateway.
- **No shipping car does BLE tracker detection** (none found as of Dec 2026).
- **Honest wording:** "Automakers have patented the idea (e.g. FCA US 12696094); we found no production car that does it today. Sweep is a working prototype on QNX 8.0 that uses the car's own trip history." Never say "first ever" or "blocks all OBD trackers".
- **What's missing:** all of these are *promises*. The car's software chooses to obey the setting, nothing proves to the driver what left the car, and nothing finds the stalking for them.

## What Unfollow does
1. **X-ray:** shows every place the car's location goes (carmaker cloud/owner app, insurer, navigation, SOS).
2. **Detect:** the AI finds stalking patterns.
   - **App tracking:** from the receipt log, e.g. "checked 47 times overnight near one address".
   - **Sweep, Bluetooth:** an unknown BLE tag (AirTag-type) that travels with the car on trip after trip and isn't one of the driver's devices.
   - **Sweep, OBD port:** an unknown device in the diagnostic port repeatedly requesting speed/location is logged and **flagged**. Don't claim it blocks: read-only OBD access must stay open for legitimate scan tools. Blocking only after the driver confirms is optional.
   - Alerts are **discreet**, with a safety-plan suggestion (removing a tracker suddenly can escalate danger).
3. **Cut off:** the driver holds Unfollow.
   - The cloud/owner app gets nothing, or the city only in *discreet mode* (no sudden freeze).
   - Navigation keeps exact location (it stays in the car); the insurer gets speed only.
4. **Enforce:** a non-compliant cloud app that keeps asking is refused by QNX, using kernel-verified identity. It's not a promise.
5. **Prove:** a hash-chained, signed receipt log of every disclosure. Editing one entry breaks the chain.
6. **SOS is guaranteed.**
   - A crash pulse releases exact location to SOS instantly.
   - If the location guardian crashes, the supervisor restarts it: privacy stays on (fail-closed) and SOS keeps working (measured).

## QNX architecture
- `gnss-sim`: replays a drive; the only GPS source.
- `locd`: the **location guardian**, a resource manager at `/dev/location`.
  - Clients are identified by kernel-supplied credentials (`iofunc_client_info_ext`).
  - A per-client precision policy.
  - Revocation through generation counters (proven in the Dec 3 spike).
  - A crash pulse at SCHED_FIFO.
  - A signed ledger.
- **Clients (separate processes, separate uids):** nav, cloud uplink (has a "non-compliant" mode), insurer, SOS (highest priority).
- `obd-gw`: a simulated OBD gateway resource manager (`/dev/obd`). It logs and blocks unknown requesters.
- `ble-scan-sim`: simulated BLE scan feed (realistic tag advertisements per trip).
- **Supervisor:** restart, fail-closed.
- **HTTP/SSE server:** feeds the web dashboard (X-ray map, owner-phone view, Unfollow button, receipt viewer, Sweep results).
- **AI on the Mac:** pattern detection over the ledger, Sweep and OBD logs, with plain-English explanations. Claude API or a local model (Operator's choice).

## Honest scope
- Applies to cars where the main computer owns the GPS (central compute, zonal, a QNX hypervisor host). Many current cars put GPS and the modem in a separate TCU.
- Cloud account controls are still needed.
- Hidden trackers with their own SIM and no Bluetooth are mostly undetectable.
- Bluetooth and OBD data are simulated (no hardware); the video says so.
- **No decoy locations** (rejected as unsafe and possibly illegal).

## Video (under 3 min)

| Time | Scene |
|---|---|
| 0:00 | The real story |
| 0:20 | X-ray of data flows |
| 0:40 | AI discovery: app tracking + Sweep finds a hidden tag and an OBD tracker |
| 1:05 | Unfollow |
| 1:20 | Non-compliant app refused |
| 1:40 | Crash: SOS gets location instantly |
| 2:00 | Guardian crash: restart, privacy kept |
| 2:15 | Receipt log + tamper test |
| 2:35 | Tagline |

## Plan

| Dates | Work |
|---|---|
| Dec 4–5 | Prior-art check (Sweep) + 2-hour core test |
| Dec 5–8 | QNX side |
| Dec 8–11 | Dashboard + AI |
| Dec 12–13 | README + video |
| Dec 14 | Submit |
