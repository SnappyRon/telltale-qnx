# D10 r3 results

Reviewed against R4 at `f0f1369`. The prompt and valid mock use the R4 control template from `telltale/qnx/test/run_ai.sh`. The host tests compare it to the shell fixture and parse the word list in `vocab.h`. They check reason-format coverage directly against `detect.c` and verify that the fixture runner requires the complete accepted insight and classifies every negative verdict. Test HTTP responses were injected. The live QNX referee run and the Captain's recorded provider call remain pending.

The dashboard wording still describes checks performed by QNX. The setup now documents the loopback Host allowlist and HTTP Origin. Verification used no QNX target, live API, or real credential file.

## Unit tests

`env -u GEMINI_API_KEY -u ANTHROPIC_API_KEY npm --offline test` exited 0.

```text
> telltale-ai@0.1.0 test
> node --import tsx --test test/*.test.ts

✔ Gemini stores the fake key only in its header and requests structured low-temperature JSON (9.33775ms)
✔ fake key never escapes thrown strings on native errors, HTTP errors, redirects or malformed output (2.704833ms)
✔ optional Claude transport has fixed origin and headers with no internal retries (0.241417ms)
✔ Gemini key loading parses the exact dotenv assignment from temp files (0.868167ms)
✔ projected fact prompt excludes untrusted strings, timestamps, UIDs and receipt IDs (4.672292ms)
✔ malformed typed counts or enum values prevent any outbound provider request (2.365334ms)
✔ only fixed QNX methods and paths are used across distinct configured origins, without redirects (0.895458ms)
✔ QNX receives normalized ASCII and only one retry with classified 422 feedback (1.566375ms)
✔ typed idle, malformed/echoed output, and invalid referee verdicts end the snapshot safely (2.2465ms)
✔ canonical snapshot cache suppresses equivalent and previously processed facts (0.384167ms)
✔ one-shot mode makes only one provider call even when QNX supplies retry feedback (0.156833ms)
✔ the four mock fixtures cover a valid template, wrong number, unknown fact, and coordinates (2.028709ms)
✔ AI_MOCK=1 CLI is offline, skips credential reads, and reports one accepted and three rejected (83.127625ms)
✔ live fixture mode checks the strict POST body and logs independent 200 and 422 fixture verdicts (7.925416ms)
✔ a live acceptance needs the insight contract and a negative fixture needs classified reason evidence (1.472041ms)
✔ valid template with typed placeholders (no units after) passes (1.10025ms)
✔ template with raw digits fails (0.259625ms)
✔ template with number words fails (referee bypass) (0.299584ms)
✔ template with "two" fails (0.09175ms)
✔ template with "fifty" fails (0.078208ms)
✔ template with deny-list prefix "stalked" fails (0.118083ms)
✔ template with deny-list prefix "proves" fails (0.071209ms)
✔ template with deny-list word "guarantee" fails (0.069125ms)
✔ template with deny-list word "always" fails (0.163083ms)
✔ template with deny-list word "never" fails (1.195375ms)
✔ template with coordinate-like pattern fails (0.197375ms)
✔ template with no fact reference fails (0.0795ms)
✔ template exceeding 600 chars fails (0.063125ms)
✔ valid template with F2 and F3 placeholders passes (0.061291ms)
✔ template with fact-based receipt citation [#{F1.seq_from}] passes (0.056ms)
✔ template with number word in middle of word passes (e.g., "someone") (0.063416ms)
✔ template with "tracking" (deny-list exact) fails (0.045625ms)
✔ template with "surveillance" (deny-list exact) fails (0.052542ms)
✔ template with "criminal" (deny-list prefix) fails (0.047875ms)
✔ template with "all trackers" (deny-list exact phrase) fails (0.051333ms)
✔ normalization replaces common punctuation and spaces, then rejects remaining Unicode (0.602375ms)
✔ the prompt and valid mock use the R4 control and every prose word is in vocab.h (16.074542ms)
✔ each R4 detect.c rejection format has a specific safe feedback code (7.429ms)
ℹ tests 38
ℹ suites 0
ℹ pass 38
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 276.690917
```

## Typecheck

`env -u GEMINI_API_KEY -u ANTHROPIC_API_KEY npm --offline run typecheck` exited 0.

```text
> telltale-ai@0.1.0 typecheck
> tsc --noEmit
```

## Offline mock

`env -u GEMINI_API_KEY -u ANTHROPIC_API_KEY AI_MOCK=1 node --import tsx src/index.ts` exited 0.

```text
valid: accepted
wrong_number: rejected - Template contains raw digits
unknown_fact: rejected - Template uses an unknown fact field or malformed citation
coordinates: rejected - Template contains coordinates
Offline validation: 1 accepted / 3 rejected
```

The separate strict TypeScript check for `test/*.test.ts` also exited 0 with no output.
