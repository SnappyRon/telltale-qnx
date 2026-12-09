# D10 Gemini explainer rebuild results

The rebuild starts from `tt/ai` at `fc8bb97` and addresses the findings in `docs/audits/CODEX-D10-review.md`. Verification used Node.js 24.12.0, injected HTTP responses, and temporary credential fixtures. No real key file was read, no provider call was made, and no QNX target was used.

- The provider and QNX clients pin their request routes, refuse redirects and replace raw failure details with fixed messages. Fake-credential tests check thrown errors, causes, stacks, logs, prompt bodies and request URLs.
- Only validated counts and fixed labels enter the prompt. Referee feedback is classified into fixed instructions. A verified 422 can trigger at most one retry in continuous mode, and `--once` makes at most one provider request.
- The offline mock completes with **1 accepted and 3 rejected**. The fixture transport test exercises four HTTP verdicts with injected responses. Live I1 still requires the Captain's authorized target-B run after R3 merges. I4 is the Captain's single recorded provider call.
- The root README, explainer README, T-AI-2 task card, and compliance scorecard carry the updated disclosure. The Devpost copy is drafted in the compliance file.

## Raw output

### Unit tests

`npm test` exited 0.

```text
> telltale-ai@0.1.0 test
> node --import tsx --test test/*.test.ts

✔ Gemini stores the fake key only in its header and requests structured low-temperature JSON (89.479292ms)
✔ fake key never escapes thrown strings on native errors, HTTP errors, redirects or malformed output (10.341875ms)
✔ optional Claude transport has fixed origin and headers with no internal retries (0.836041ms)
✔ Gemini key loading parses the exact dotenv assignment from temp files (2.2465ms)
✔ projected fact prompt excludes untrusted strings, timestamps, UIDs and receipt IDs (5.111084ms)
✔ malformed typed counts or enum values prevent any outbound provider request (3.6695ms)
✔ only fixed QNX methods and paths are used across distinct configured origins, without redirects (1.349625ms)
✔ QNX receives normalized ASCII and only one retry with classified 422 feedback (2.042125ms)
✔ typed idle, malformed/echoed output, and invalid referee verdicts end the snapshot safely (4.189625ms)
✔ canonical snapshot cache suppresses equivalent and previously processed facts (0.480083ms)
✔ one-shot mode makes only one provider call even when QNX supplies retry feedback (0.881334ms)
✔ the four mock fixtures cover a valid template, wrong number, unknown fact, and coordinates (1.006209ms)
✔ AI_MOCK=1 CLI is offline, skips credential reads, and reports one accepted and three rejected (288.990042ms)
✔ live fixture mode sends all four verdict cases to its injected referee transport (15.253792ms)
✔ valid template with typed placeholders (no units after) passes (0.943875ms)
✔ template with raw digits fails (0.289166ms)
✔ template with number words fails (referee bypass) (0.461292ms)
✔ template with "two" fails (0.085125ms)
✔ template with "fifty" fails (0.052084ms)
✔ template with deny-list prefix "stalked" fails (0.133375ms)
✔ template with deny-list prefix "proves" fails (0.047625ms)
✔ template with deny-list word "guarantee" fails (0.086166ms)
✔ template with deny-list word "always" fails (0.090125ms)
✔ template with deny-list word "never" fails (0.070291ms)
✔ template with coordinate-like pattern fails (0.060167ms)
✔ template with no fact reference fails (0.128292ms)
✔ template exceeding 600 chars fails (0.056166ms)
✔ valid template with F2 and F3 placeholders passes (0.041334ms)
✔ template with fact-based receipt citation [#{F1.seq_from}] passes (0.028208ms)
✔ template with number word in middle of word passes (e.g., "someone") (0.024417ms)
✔ template with "tracking" (deny-list exact) fails (0.024167ms)
✔ template with "surveillance" (deny-list exact) fails (0.033625ms)
✔ template with "criminal" (deny-list prefix) fails (0.02375ms)
✔ template with "all trackers" (deny-list exact phrase) fails (0.020333ms)
✔ normalization replaces common punctuation and spaces, then rejects remaining Unicode (0.317ms)
ℹ tests 35
ℹ suites 0
ℹ pass 35
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 493.83025
```

### Strict TypeScript

`npm run typecheck` exited 0.

```text
> telltale-ai@0.1.0 typecheck
> tsc --noEmit
```

### Build

`npm run build` exited 0.

```text
> telltale-ai@0.1.0 build
> tsc
```

### Offline mock CLI

`AI_MOCK=1 npm start` exited 0.

```text
> telltale-ai@0.1.0 start
> node dist/index.js

valid: accepted
wrong_number: rejected - Template contains raw digits
unknown_fact: rejected - Template uses an unknown fact field or malformed citation
coordinates: rejected - Template contains coordinates
Offline validation: 1 accepted / 3 rejected
```

### No-key CLI

`env -u GEMINI_API_KEY -u AI_MOCK EXPLAINER_PROVIDER=gemini GEMINI_ENV_FILE=/dev/null npm start -- --once` exited 0.

```text
> telltale-ai@0.1.0 start
> node dist/index.js --once

AI explainer idle (no key)
```

### Credential-pattern scan

`Value-suppressed filename and tracked key-file checks` exited 0.

```text
No configured credential-pattern matches.
No tracked gemini.env file.
```

The strict TypeScript check also compiled `test/*.test.ts` with `tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --skipLibCheck`. It exited 0 with no output.
