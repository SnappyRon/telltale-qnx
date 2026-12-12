# Telltale video voice-over (read-aloud script)

**Total:** 2:51 (narration ends 2:45; 6 s silent end card). Read at a calm pace. Beats 2, 5 and 9 are the tightest.
**Recording:** one audio file per beat (`beat-0.m4a` … `beat-9.m4a`), so the editor can fit each line to its shot.

## How to record (about 15 minutes)

1. Use a quiet room. Voice Memos or QuickTime on the Mac is fine. Hold the mic about a hand's width away.
2. Record each beat as its own file. Leave one second of silence at the start and the end.
3. If you stumble, just pause and read the sentence again; the editor keeps the clean take.
4. If you finish a beat early, that's fine. If you run over the "max" time, read it a little faster or tell the Captain.
5. Save the files to `~/Desktop/telltale-vo/` and tell the Captain. Don't commit them.

Words in *italics* are stressed. Pronunciation: **QNX** = "Q-N-X"; **QEMU** = "KEE-moo"; **SOS** = "S-O-S".

---

### Beat 0 · 0:00–0:20 (max 20 s)
*On screen: a car crossing a bridge at night; the camera lifts to reveal the bridge is on someone else's phone beside a coffee cup ("Carmaker app"); a flat map with one pin; the real Telltale screen. Labelled "ILLUSTRATION · not a real incident or place"; source "Reported: The New York Times, Dec 31, 2023".*

Read as if pointing something out to one person. **Stay silent for about 2.5 s after "That's your car."** while the camera lifts.

> That's your car.
> *(pause)*
> This isn't your *phone*.
> Your car can share its location through the carmaker's app.
> Abusive partners have used that access to follow people.
> Drivers may never *see* this.
> Telltale shows the app.
> *Unfollow* stops that sharing.

### Beat 1 · 0:20–0:37 (max 17 s)
*On screen: QNX console with the running processes, then the Telltale screen.*

> *It* runs live on *QNX 8.0*, in QEMU, as separate processes. Its *guardian* decides which clients get location, through QNX device paths.
> The sensor inputs here are *simulated*.

### Beat 2 · 0:37–0:48 (max 11 s)
*On screen: Discovery findings, then the QNX X-ray blocking the unknown port device.*

> First, discovery. Telltale flags a simulated tag and a port dongle asking for location.
> QNX reports each caller's *user ID*, so we *block* that dongle.

### Beat 3 · 0:48–1:11 (max 23 s)
*On screen: Unfollow is switched on; the X-ray shows the refused connection and retries.*

> Now, *Unfollow*. It cuts off the demo cloud.
> Navigation stays exact; the insurer gets speed only. Since Unfollow began, *zero* locations have been sent to the demo cloud.
> Even the connection the cloud already had open is *refused*, and when the demo client retries, the guardian keeps refusing.

### Beat 4 · 1:11–1:33 (max 22 s)
*On screen: Crash pulse; the SOS lane turns red; the cloud stays cut off.*

> But what about a *crash*?
> The crash process sends a *high-priority* QNX pulse, and the guardian gives the simulated SOS client the exact fix. The timings on screen come from QEMU, so they're labelled *emulated*.
> And the demo cloud? It *stays* cut off.

### Beat 5 · 1:33–1:49 (max 16 s)
*On screen: the guardian is killed and restarts, still in Unfollow.*

> Next, we *kill the guardian itself*.
> Telltale's supervisor gets a QNX death notification and restarts it. The guardian reloads its saved mode, checks the signed log, and comes back *still in Unfollow*.

### Beat 6 · 1:49–2:05 (max 16 s)
*On screen: Sharing is requested and held; the app's user is refused; the in-car control confirms.*

> Turning sharing back on is different. The request is *held*.
> The dashboard's identity, user 200, is *refused*. The in-car control, user 205, confirms it.

### Beat 7 · 2:05–2:24 (max 19 s)
*On screen: Verify chain; then the tamper test on a copy.*

> Telltale *signs* its disclosure records and mode changes. Here, the live chain verifies.
> Now we edit one byte in a *copy* of the log, and the verifier points to the *exact* entry. The live log is untouched.

### Beat 8 · 2:24–2:39 (max 15 s)
*On screen: the AI referee rejects a bad AI answer.*

> QNX *rejects* our bad test answer. A *real* Gemini answer passes.
> QNX supplies every number; the AI's wording must pass a fixed vocabulary check on QNX before it is shown.

(Read the last sentence exactly as written. It is the approved claim.)

### Beat 9 · 2:39–2:45 (max 6 s)
*On screen: the Unfollow proof, then the end card.*

> Telltale: location privacy you can *check*, built on QNX. Open source, MIT licensed.
