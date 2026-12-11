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

> Your car knows where you are, and that location can be used to *follow* you.
> Telltale is a privacy guardian built on *QNX 8.0*. Here it is running live in QEMU: separate processes, each behind its own device path.
> The sensor inputs in this demo are *simulated*.

### Beat 2 · 0:20–0:40 (max 20 s)
*On screen: Discovery findings, then the QNX X-ray blocking the unknown port device.*

> First, discovery. Telltale flags a Bluetooth tag that keeps showing up on our trips, and an unknown dongle on the diagnostic port that's asking for GPS.
> Under the hood, QNX tells the guardian *which user ID* is calling. One click, and the dongle is *blocked*.

### Beat 3 · 0:40–1:05 (max 25 s)
*On screen: Unfollow is switched on; the X-ray shows the refused connection and retries.*

> Now, *Unfollow*. The carmaker app is cut off *instantly*.
> Navigation keeps exact location inside the car, and the insurer still gets speed only. The proof card shows *zero* locations sent.
> Even a connection that was already open is now denied, and every retry is *refused*.

### Beat 4 · 1:05–1:30 (max 25 s)
*On screen: Crash pulse; the SOS lane turns red; the cloud stays cut off.*

> But what about a *crash*?
> The crash process sends a *top-priority* QNX pulse. The guardian wakes the simulated emergency SOS client and hands it the exact location, while the carmaker app *stays* cut off.
> These timings come from QEMU, so they're labelled *emulated*.

### Beat 5 · 1:30–1:50 (max 20 s)
*On screen: the guardian is killed and restarts, still in Unfollow.*

> Next, we *kill the guardian itself*.
> QNX's supervisor gets a death notification and restarts it in a few milliseconds. It reloads its saved mode, checks it against the signed log, and comes back *still in Unfollow*.

### Beat 6 · 1:50–2:04 (max 14 s)
*On screen: Sharing is requested and held; the app's user is refused; the in-car control confirms.*

> Turning tracking back on is different. The request is *held*.
> The car's app service, user 200, is *refused*. It needs the in-car control, user 205, to confirm.

### Beat 7 · 2:04–2:24 (max 20 s)
*On screen: Verify chain; then the tamper test on a copy.*

> Every decision is written to a *signed*, chained log. Verify, and the chain checks out.
> Now we edit one byte in a *copy* of the log, and the verifier points to the *exact* entry. The live log is untouched.

### Beat 8 · 2:24–2:42 (max 18 s)
*On screen: the AI referee rejects a bad AI answer.*

> Telltale can explain its findings with AI, but it doesn't simply *trust* it. Here, a bad AI answer is rejected live.
> QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown.

(Read the last sentence exactly as written. It is the approved claim.)

### Beat 9 · 2:42–2:50 (max 8 s)
*On screen: the Unfollow proof, then the end card.*

> Telltale: location privacy you can *check*, built on QNX. Open source, MIT licensed.
