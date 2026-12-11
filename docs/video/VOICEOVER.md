# Telltale video voice-over (read-aloud script)

**Total:** 2:50. Read at a calm pace; each beat has spare time.
**Recording:** one audio file per beat (`beat-1.m4a` … `beat-9.m4a`), so the editor can fit each line to its shot.

## How to record (about 15 minutes)

1. Use a quiet room. Voice Memos or QuickTime on the Mac is fine. Hold the mic about a hand's width away.
2. Record each beat as its own file. Leave one second of silence at the start and the end.
3. If you stumble, just pause and read the sentence again; the editor keeps the clean take.
4. If you finish a beat early, that's fine. If you run over the "max" time, read it a little faster or tell the Captain.
5. Save the files to `~/Desktop/telltale-vo/` and tell the Captain. Don't commit them.

Words in *italics* are stressed. Pronunciation: **QNX** = "Q-N-X"; **QEMU** = "KEE-moo"; **SOS** = "S-O-S".

---

### Beat 1 · 0:00–0:20 (max 20 s)
*On screen: QNX console with the running processes, then the Telltale screen.*

> A car's location can be used to *follow* someone.
> In this demo, several clients ask for location. Telltale runs live on *QNX 8.0* in QEMU, where separate processes and QNX device paths control who gets access.
> The sensor inputs in this demo are *simulated*.

### Beat 2 · 0:20–0:40 (max 20 s)
*On screen: Discovery findings, then the QNX X-ray blocking the unknown port device.*

> First, discovery. In this simulation, Telltale flags a Bluetooth tag seen across trips, and a dongle on the diagnostic port asking for location.
> QNX reports each caller's *user ID*. We click Block, and the demo dongle is *blocked*.

### Beat 3 · 0:40–1:05 (max 25 s)
*On screen: Unfollow is switched on; the X-ray shows the refused connection and retries.*

> Now, *Unfollow*. It cuts off the demo cloud.
> Navigation stays exact, and the insurer gets speed data only. This Unfollow window shows *zero* cloud disclosures.
> The already-open cloud handle is *refused*, and the guardian refuses the demo client's retries.

### Beat 4 · 1:05–1:30 (max 25 s)
*On screen: Crash pulse; the SOS lane turns red; the cloud stays cut off.*

> But what about a *crash*?
> The crash process sends a *high-priority* QNX pulse. The guardian gives the local simulated SOS client the exact fix, while the demo cloud *stays* cut off.
> These timings come from QEMU, so they're labelled *emulated*.

### Beat 5 · 1:30–1:50 (max 20 s)
*On screen: the guardian is killed and restarts, still in Unfollow.*

> Next, we *kill the guardian itself*.
> Telltale's supervisor gets a QNX death notification and restarts it. The guardian reloads its saved mode, checks the signed log, and comes back *still in Unfollow*.

### Beat 6 · 1:50–2:04 (max 14 s)
*On screen: Sharing is requested and held; the app's user is refused; the in-car control confirms.*

> Turning sharing back on is different. The request is *held*.
> The dashboard's identity, user 200, is *refused*. The in-car console, user 205, confirms it.

### Beat 7 · 2:04–2:24 (max 20 s)
*On screen: Verify chain; then the tamper test on a copy.*

> Telltale *signs* its disclosure records and mode changes. Here, the live chain verifies.
> Now we edit one byte in a *copy* of the log, and the verifier points to the *exact* entry. The live log is untouched.

### Beat 8 · 2:24–2:42 (max 18 s)
*On screen: the AI referee rejects a bad AI answer.*

> Telltale can explain its findings with AI, but QNX checks the wording first. Here, QNX rejects a bad canned answer *live*.
> QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown.

(Read the last sentence exactly as written. It is the approved claim.)

### Beat 9 · 2:42–2:50 (max 8 s)
*On screen: the Unfollow proof, then the end card.*

> Telltale: location privacy you can *check*, built on QNX. Open source, MIT licensed.
