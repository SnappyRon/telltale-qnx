# Telltale demo video: narration

This is the narration spoken in the final demo video (176.8 s). The video's 3D opening is an illustration; everything after "That was the idea" is the live QNX 8.0 prototype in QEMU with simulated sensors.

## Opening (01-opening.mp3)
That dot on your dashboard helps you find your way. You may not know who else sees it. The New York Times reported that abusers tracked partners through car apps. The car itself sends its location. The carmaker's app shows it live. The driver can't see that line or cut it. Telltale, a guardian running inside the car, on QNX, checks each location request against the driver's settings. The driver switches Telltale to Unfollow. The carmaker's app is cut off from the car's location. On the phone following the car, the dot stays at the pool, on Thursday. In the car, navigation continues with the exact location.

## 1 · It's real (02-beat-1.mp3)
That was the idea. Now here is the real software. Telltale is running live on QNX 8.0, in an emulator, with simulated sensors. Every app that wants the car's location has to ask Telltale first, and QNX tells Telltale which app is asking.

## 2 · Who's watching (03-beat-2-v2.mp3)
First, Telltale shows the driver who is tracking the car. It finds a tracking tag that keeps showing up, and a device in the car's port asking for location. QNX tells Telltale exactly which device is asking, so the driver can block that one device, and everything else keeps working.

## 3 · Unfollow (04-beat-3-v2.mp3)
Then the driver turns on Unfollow. The carmaker app stops getting the car's location. Navigation still gets the exact location, and the insurer gets speed only. The carmaker app gets zero locations, and even when it tries again, it is refused.

## 4 · A crash (05-beat-4-v2.mp3)
But what if the car crashes and the driver needs help? The crash sensor sends a high-priority QNX signal, so the SOS goes ahead of lower-priority apps. The simulated SOS gets the exact location, while the carmaker app still gets nothing. So the driver keeps their privacy and still gets help.

## 5 · Killing the guardian (06-beat-5-v2.mp3)
Next, we test a failure: we kill the guardian. QNX alerts Telltale's supervisor, which restarts it in about fifty milliseconds, still in Unfollow. The driver's choice stays in place, even after a failure.

## 6 · Turning sharing back on (07-beat-6.mp3)
Turning sharing back on is harder on purpose. A request from the dashboard, user 200, is refused. Only the control inside the car, user 205, can confirm it. Next, the proof.

## 7 · The proof (08-beat-7-v2.mp3)
Telltale keeps a signed record of what it shares. We change one byte in a copy of that record, and the checker finds the exact record that changed. The real record is untouched. So the record can be trusted.

## 8 · AI (09-beat-8-v2.mp3)
Telltale also uses AI to write the driver a simple summary of who got their location, and when. QNX fills in every number from the signed record, and only approved wording is shown.

## 9 · Close (10-beat-9.mp3)
So with Telltale, the driver can see who is tracking the car, stop it, and check the record. Telltale: location privacy you can check, built on QNX. Open source, MIT licensed.
