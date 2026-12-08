# D10 Gemini explainer re-review

**Reviewer** `tt-backup-codex-1` · **Baseline** `tt/ai@db9086c`, diff `fc8bb97..db9086c` · **Verdict** CHANGES REQUESTED

The transport, outbound fact projection and offline mock are substantially improved. The production prompt and live fixture still use an example the real referee rejects. That blocks I1 and the one-shot provider demonstration. The checked-in tests passed with injected transports and local fixtures. No external API or QNX target was contacted, and the real credential file was never read. QNX compatibility was checked against the pinned branch source and the separately pinned R3-FIX referee at `59358a4`.

## Original findings

All paths in the code references below are relative to `telltale/ai/` unless otherwise specified.

| Original finding | Status | Evidence and remaining work |
|---|---|---|
| Credential-bearing errors, exceptions and logs | **FIXED in the application paths reviewed** | `src/provider.ts:38–45` checks `url.includes(key) \|\| json.includes(key)` and assigns `[keyHeader]: key`; Gemini supplies `'x-goog-api-key'` at `src/gemini.ts:23`. The model is constrained before assembling the fixed-origin URL (lines 16–19). `src/http.ts:30–47` uses `redirect: 'manual'`, replaces fetch failures with `new ExplainerError('network')`, discards non-accepted response bodies and classifies decode errors. `src/gemini.ts:38–39` rejects a raw template echo and `src/service.ts:93–96` checks again after normalization. `src/qnx-api.ts:21–46` replaces recognized feedback with fixed strings. `src/index.ts:28–32` and `src/service.ts:79–85,99–105` emit fixed messages or those strings. A filename-only check for common credential signatures returned no matches in the reviewed AI and disclosure files. This is source-level verification with bounded test coverage, detailed below. |
| Fact strings can inject instructions or send coordinates | **FIXED** | `src/facts.ts:4–5,15–32` requires safe non-negative integers, recognized IDs and fixed enums, rejects duplicates and projects fields into explicit records such as `facts.push({ id, trips, days })`. `src/prompt.ts:37–49` emits static labels and validated counts. The prompt names receipt placeholder slots but does not send sequence values. `test/boundary.test.ts:121–155` exercises ignored strings and coordinates and proves malformed required fields stop before the provider. Retry feedback uses separate fixed messages. |
| QNX allowlist only covers the initial URL | **FIXED** | `src/qnx-api.ts:7–16,53–80` rejects URL paths, query, fragment, userinfo and non-HTTP(S) schemes, builds fixed `'/api/facts'` and `'/api/insights'` suffixes for `GET` and `POST`, and uses the configured POST origin with the required headers. `src/config.ts:35–39` defaults the POST origin to the facts origin. `src/http.ts:31,40` refuses redirects. The remaining deployment-origin documentation issue is below. |
| Output not normalized to ASCII before submission | **FIXED** | `src/provider.ts:16–27` decodes a single-field JSON object with a text string. `src/prompt.ts:52–64` maps common typographic punctuation/spacing and rejects `/[^\x20-\x7e]/` in validation. `src/service.ts:92–99` normalizes, validates and posts in that order. `test/boundary.test.ts:189–209` checks the actual outgoing ASCII body. |
| Error-text-based idle, retry limits and snapshot handling | **FIXED** | `src/http.ts:35–46` checks numeric 429 before body decoding and maps transport failures to fixed codes. `src/service.ts:61–85` uses a canonical, bounded snapshot cache, records the attempt before provider I/O and has just one optional additional `submit` behind a false verdict with recognized feedback. `src/qnx-api.ts:81–87` requires 422 plus `accepted === false`. `src/service.ts:35` disables retry in `--once`. Claude uses the shared transport at `src/anthropic.ts:11–18`, removing SDK retries. See the remaining reason-coverage and verdict-validation issues below. |
| Mock evidence is 2/2 and fails I1 | **PARTIAL** | `src/index.ts:7–11` returns from `AI_MOCK=1` before config, credentials or client creation. `src/mock.ts:16–28` counts 1/3 offline using the exact four requested categories. `src/mock.ts:33–49` separates the live fixture path, but `valid: ACCEPTED_TEMPLATE` at line 6 selects a QNX-rejected fixture. `RESULTS.md:3–21` is still the prior 2/2 failed run and `../tasks/T-AI-2.md:16` leaves live I1 unchecked. The offline result is verified below. |
| README, compliance and submission disclosure | **PARTIAL** | Root `README.md:17`, explainer `README.md:33`, and `docs/compliance/COMPLIANCE.md:27,58,71` now use “Google Gemini API”, describe fixed labels and counts, and include the free-tier note. `../tasks/T-AI-2.md:8,22` names the provider correctly. `telltale/web/src/components/AiInsights.tsx:68` still says “Explained by AI”. No provider-logo change is in the diff. The actual Devpost entry and video were outside this local review. |
| HOME and loose dotenv parsing | **FIXED** | `src/config.ts:13–24` prefers trimmed environment value, otherwise uses the override or `home = homedir` with `isAbsolute(directory)` and `join(directory, '.config', 'telltale', 'gemini.env')`. It calls `parseEnv(readFile(file, 'utf8')).GEMINI_API_KEY?.trim()` and discards read/parse failures. The mock branch precedes the real credential loader (`src/index.ts:7–11,20–21`). `test/boundary.test.ts:100–118` uses its own temporary fake-key files. |

## New or remaining integration issues

### BLOCKER · The accepted example guarantees a rejection when replayed as the valid fixture

`src/prompt.ts:26` puts `under` immediately before `{F1.count}`. Line 34 labels that exact text “Accepted example”. `src/mock.ts:5–9,41–46` reuses it as the valid case and posts it directly in fixture mode. `db9086c:telltale/qnx/src/vocab.h:13–15` explicitly removes `under`, and `detect.c:737–750` rejects out-of-vocabulary tokens. R3-FIX at `59358a4:telltale/qnx/src/detect.c:572–578,704–706,851–852` also excludes it from the allowed preceding words. A model following the example literally is therefore rejected as well. The 1/3 mock is a truthful statement about the local validator, which does not check the QNX vocabulary. `test/mock.test.ts:41–58` is circular as integration evidence because the stub's verdict is `validateTemplate(text).valid ? ...`.

Use the supported positive fixture already maintained in `59358a4:telltale/qnx/test/run_ai.sh:147–152`. Use that fixture for the prompt and the live suite and tie the host-side contract check to the pinned referee vocabulary. Keep I1 and I4 pending until the authorized runs. The R3-FIX semantic acceptance gaps in the separate audit also remain relevant before enabling unrestricted provider prose.

### MINOR · The rebuild classifies some referee failures away

`src/qnx-api.ts:21–46` drops the R3-FIX slot-before/after, duplicate, value-boundary and time-word reasons emitted in `59358a4:telltale/qnx/src/detect.c:692–706,764,838–843`. The resulting empty list reaches `verdict.feedback.length > 0` at `src/service.ts:75` and suppresses the repair. This respects the retry ceiling, but it also means the live fixture runner can count a rejected case without displaying a reason (`src/mock.ts:12–14,41–49`). Classify the active referee's reason set into fixed safe codes/messages, and require nonempty reason evidence for each negative fixture in the recorded I1 run.

### MINOR · The configured-origin docs overstate compatibility with QNX

`README.md:21` says the HTTP(S) origin settings and request headers satisfy the gate. `src/qnx-api.ts:11,76` permits HTTPS or arbitrary HTTP hosts and copies the POST scheme and authority into Origin. The actual gate in `db9086c:telltale/qnx/src/tt_httpd.c:1712–1728,1756–1782` requires an allowlisted loopback Host and an `http://` Origin from that allowlist. The URL/path boundary is sound, but the operator needs the approved loopback host and forwarded port, including the matching deployment allowlist. Update the setup wording accordingly.

### MINOR · A success boolean alone counts as a referee verdict

`src/qnx-api.ts:81–87` returns success on `status === 200 && body.accepted === true` without requiring the contract's `insight` object. The fixture runner increments its acceptance count from that boolean at `src/mock.ts:41–49`. `test/mock.test.ts:52–58` depends on the incomplete reply, so this test would also pass if the wrong service returned only a success flag. Require the contract's accepted verdict shape for counting a live acceptance. The I4 recording still needs the separate readback from QNX.

## Fake-key test coverage

**The fake-key tests cover the main leak paths. They do not exhaust every error path.**

- `test/boundary.test.ts:34–44,48–83` checks the fake key's absence from URL/body, the actual header name, fixed error code, lack of a cause, inspected error and stack. It drives an injected fetch rejection with a nested cause, a real `Response.json()` rejection on a failing body stream, 429, 500, redirect, malformed response JSON, malformed model JSON/schema, a literal echo, missing key, and invalid model/request input.
- `test/boundary.test.ts:86–118,184–255` checks optional Claude's 429, injected file read errors, rejected/unsafe model output, reflected 422 reasons, invalid referee verdicts and service logs. The cases use synthetic values.
- Gaps include real native fetch header-construction failure (line 67 manufactures the TypeError), actual redirect behavior (the test checks the passed policy and simulates a 302), outer provider envelope/part-selection failure cases, the post-normalization-only echo guard, QNX fetch/body-read exceptions at both call sites and fatal CLI exception logging. The suite also does not exercise the complete Claude error matrix. Shared code and fixed-error paths support the static review. Add offline boundary cases for these paths before treating the test as exhaustive.

## Independently observed raw results

Node `v24.12.0`, npm `11.6.2`. Tests and typecheck ran in the pinned worktree's `telltale/ai`, with credential variables removed and npm offline. The mock command loaded the real TypeScript CLI with a preload that aborts on fetch, TCP/TLS connects, UDP socket creation or a Gemini credential-file read. It also passed `--referee-fixtures` and deliberately invalid live configuration, confirming the early mock return. No files were written to either reviewed code branch.

**`npm test` · exit 0**

```text
> telltale-ai@0.1.0 test
> node --import tsx --test test/*.test.ts

✔ Gemini stores the fake key only in its header and requests structured low-temperature JSON (14.439875ms)
✔ fake key never escapes thrown strings on native errors, HTTP errors, redirects or malformed output (2.477666ms)
✔ optional Claude transport has fixed origin and headers with no internal retries (0.239916ms)
✔ Gemini key loading parses the exact dotenv assignment from temp files (0.9645ms)
✔ projected fact prompt excludes untrusted strings, timestamps, UIDs and receipt IDs (4.038834ms)
✔ malformed typed counts or enum values prevent any outbound provider request (4.527834ms)
✔ only fixed QNX methods and paths are used across distinct configured origins, without redirects (0.852709ms)
✔ QNX receives normalized ASCII and only one retry with classified 422 feedback (1.232584ms)
✔ typed idle, malformed/echoed output, and invalid referee verdicts end the snapshot safely (2.194125ms)
✔ canonical snapshot cache suppresses equivalent and previously processed facts (0.322ms)
✔ one-shot mode makes only one provider call even when QNX supplies retry feedback (0.134917ms)
✔ the four mock fixtures cover a valid template, wrong number, unknown fact, and coordinates (1.6755ms)
✔ AI_MOCK=1 CLI is offline, skips credential reads, and reports one accepted and three rejected (76.097459ms)
✔ live fixture mode sends all four verdict cases to its injected referee transport (7.833084ms)
✔ valid template with typed placeholders (no units after) passes (1.244584ms)
✔ template with raw digits fails (0.107875ms)
✔ template with number words fails (referee bypass) (0.142334ms)
✔ template with "two" fails (0.03125ms)
✔ template with "fifty" fails (0.038208ms)
✔ template with deny-list prefix "stalked" fails (0.20775ms)
✔ template with deny-list prefix "proves" fails (0.091459ms)
✔ template with deny-list word "guarantee" fails (0.062042ms)
✔ template with deny-list word "always" fails (0.172292ms)
✔ template with deny-list word "never" fails (0.115667ms)
✔ template with coordinate-like pattern fails (0.106541ms)
✔ template with no fact reference fails (0.067708ms)
✔ template exceeding 600 chars fails (0.058041ms)
✔ valid template with F2 and F3 placeholders passes (0.069125ms)
✔ template with fact-based receipt citation [#{F1.seq_from}] passes (0.048583ms)
✔ template with number word in middle of word passes (e.g., "someone") (0.046875ms)
✔ template with "tracking" (deny-list exact) fails (0.063458ms)
✔ template with "surveillance" (deny-list exact) fails (0.062167ms)
✔ template with "criminal" (deny-list prefix) fails (0.0495ms)
✔ template with "all trackers" (deny-list exact phrase) fails (0.060209ms)
✔ normalization replaces common punctuation and spaces, then rejects remaining Unicode (0.347333ms)
ℹ tests 35
ℹ suites 0
ℹ pass 35
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 206.095583
```

**`npm run typecheck` · exit 0**

```text
> telltale-ai@0.1.0 typecheck
> tsc --noEmit
```

**Guarded `AI_MOCK=1` CLI · exit 0**

```text
valid: accepted
wrong_number: rejected - Template contains raw digits
unknown_fact: rejected - Template uses an unknown fact field or malformed citation
coordinates: rejected - Template contains coordinates
Offline validation: 1 accepted / 3 rejected
```

