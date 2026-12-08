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

## D10 r4

The prompt and fixtures were aligned to `tt/r4` at `13c92c4`. The offline tests compared the positive template with that revision's `run_ai.sh` and `vocab.h`, checked rejection-format coverage from `detect.c`, and exercised the four mock outcomes. Verification used no real credential file, provider request or QNX target.

`env -u GEMINI_API_KEY -u ANTHROPIC_API_KEY npm --offline test` exited 0.

```text
> telltale-ai@0.1.0 test
> node --import tsx --test test/*.test.ts

✔ Gemini stores the fake key only in its header and requests structured low-temperature JSON (16.544875ms)
✔ fake key never escapes thrown strings on native errors, HTTP errors, redirects or malformed output (3.77775ms)
✔ optional Claude transport has fixed origin and headers with no internal retries (0.647583ms)
✔ Gemini key loading parses the exact dotenv assignment from temp files (1.068916ms)
✔ projected fact prompt excludes untrusted strings, timestamps, UIDs and receipt IDs (5.4845ms)
✔ malformed typed counts or enum values prevent any outbound provider request (2.317917ms)
✔ only fixed QNX methods and paths are used across distinct configured origins, without redirects (1.779542ms)
✔ QNX receives normalized ASCII and only one retry with classified 422 feedback (2.341959ms)
✔ typed idle, malformed/echoed output, and invalid referee verdicts end the snapshot safely (2.580375ms)
✔ canonical snapshot cache suppresses equivalent and previously processed facts (0.437291ms)
✔ one-shot mode makes only one provider call even when QNX supplies retry feedback (0.173542ms)
✔ only typed F1 subset counts are listed as provider facts (0.074208ms)
✔ the four mock fixtures cover a valid template, wrong number, unknown fact, and coordinates (1.175667ms)
✔ AI_MOCK=1 CLI is offline, skips credential reads, and reports one accepted and three rejected (116.099542ms)
✔ live fixture mode checks the strict POST body and logs independent 200 and 422 fixture verdicts (9.351958ms)
✔ a live acceptance needs the insight contract and a negative fixture needs classified reason evidence (1.655458ms)
✔ valid template with typed placeholders (no units after) passes (1.153209ms)
✔ template with raw digits fails (1.049709ms)
✔ template with number words fails (referee bypass) (0.490958ms)
✔ template with "two" fails (0.103209ms)
✔ template with "fifty" fails (0.080917ms)
✔ template with deny-list prefix "stalked" fails (0.122084ms)
✔ template with deny-list prefix "proves" fails (0.072958ms)
✔ template with deny-list word "guarantee" fails (0.063917ms)
✔ template with deny-list word "always" fails (0.165708ms)
✔ template with deny-list word "never" fails (0.127875ms)
✔ template with coordinate-like pattern fails (0.113125ms)
✔ template with no fact reference fails (0.065041ms)
✔ template exceeding 600 chars fails (0.055083ms)
✔ valid template with F2 and F3 placeholders passes (0.082166ms)
✔ template with fact-based receipt citation [#{F1.seq_from}] passes (0.059041ms)
✔ template with number word in middle of word passes (e.g., "someone") (0.074708ms)
✔ template with "tracking" (deny-list exact) fails (0.050167ms)
✔ template with "surveillance" (deny-list exact) fails (0.054208ms)
✔ template with "criminal" (deny-list prefix) fails (0.05325ms)
✔ template with "all trackers" (deny-list exact phrase) fails (0.052292ms)
✔ normalization replaces common punctuation and spaces, then rejects remaining Unicode (0.551917ms)
✔ the prompt and valid mock use the R4 control and every prose word is in vocab.h (24.771209ms)
✔ each R4 detect.c rejection format has a specific safe feedback code (15.300291ms)
ℹ tests 39
ℹ suites 0
ℹ pass 39
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 477.16275
```

`env -u GEMINI_API_KEY -u ANTHROPIC_API_KEY npm --offline run typecheck` exited 0.

```text
> telltale-ai@0.1.0 typecheck
> tsc --noEmit
```

The separate strict TypeScript check for the tests also exited 0.

### R4B-03 and R4B-04 follow-up

The prompt and local validator use a 400-character cap before QNX expands placeholders. Tests cover 400 and 401 characters, lowercase starts, and missing or incorrect final punctuation. Verification was offline.

`env -u GEMINI_API_KEY -u ANTHROPIC_API_KEY npm --offline test` exited 0.

```text
> telltale-ai@0.1.0 test
> node --import tsx --test test/*.test.ts

✔ Gemini stores the fake key only in its header and requests structured low-temperature JSON (15.044708ms)
✔ fake key never escapes thrown strings on native errors, HTTP errors, redirects or malformed output (3.647125ms)
✔ optional Claude transport has fixed origin and headers with no internal retries (0.250042ms)
✔ Gemini key loading parses the exact dotenv assignment from temp files (1.0635ms)
✔ projected fact prompt excludes untrusted strings, timestamps, UIDs and receipt IDs (4.054125ms)
✔ malformed typed counts or enum values prevent any outbound provider request (2.494917ms)
✔ only fixed QNX methods and paths are used across distinct configured origins, without redirects (1.647333ms)
✔ QNX receives normalized ASCII and only one retry with classified 422 feedback (1.778167ms)
✔ typed idle, malformed/echoed output, and invalid referee verdicts end the snapshot safely (1.350125ms)
✔ canonical snapshot cache suppresses equivalent and previously processed facts (1.508333ms)
✔ one-shot mode makes only one provider call even when QNX supplies retry feedback (0.439ms)
✔ only typed F1 subset counts are listed as provider facts (0.159041ms)
✔ the four mock fixtures cover a valid template, wrong number, unknown fact, and coordinates (1.208292ms)
✔ AI_MOCK=1 CLI is offline, skips credential reads, and reports one accepted and three rejected (81.853ms)
✔ live fixture mode checks the strict POST body and logs independent 200 and 422 fixture verdicts (7.389792ms)
✔ a live acceptance needs the insight contract and a negative fixture needs classified reason evidence (2.035791ms)
✔ valid template with typed placeholders (no units after) passes (1.783416ms)
✔ template with raw digits fails (0.146542ms)
✔ template with number words fails (referee bypass) (0.281166ms)
✔ template with "two" fails (0.159375ms)
✔ template with "fifty" fails (0.054042ms)
✔ template with deny-list prefix "stalked" fails (0.059666ms)
✔ template with deny-list prefix "proves" fails (0.031458ms)
✔ template with deny-list word "guarantee" fails (0.028ms)
✔ template with deny-list word "always" fails (0.07175ms)
✔ template with deny-list word "never" fails (0.059333ms)
✔ template with coordinate-like pattern fails (0.050625ms)
✔ template with no fact reference fails (0.02825ms)
✔ the prompt and local validator enforce an inclusive 400-character template cap (0.307375ms)
✔ the prompt and local validator require an opening capital and a final period (0.046375ms)
✔ valid template with F2 and F3 placeholders passes (0.024417ms)
✔ template with fact-based receipt citation [#{F1.seq_from}] passes (0.027417ms)
✔ template with number word in middle of word passes (e.g., "someone") (0.033709ms)
✔ template with "tracking" (deny-list exact) fails (0.045125ms)
✔ template with "surveillance" (deny-list exact) fails (0.025334ms)
✔ template with "criminal" (deny-list prefix) fails (0.021958ms)
✔ template with "all trackers" (deny-list exact phrase) fails (0.120875ms)
✔ normalization replaces common punctuation and spaces, then rejects remaining Unicode (0.611375ms)
✔ the prompt and valid mock use the R4 control and every prose word is in vocab.h (20.886666ms)
✔ each R4 detect.c rejection format has a specific safe feedback code (8.38975ms)
ℹ tests 40
ℹ suites 0
ℹ pass 40
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 239.225458
```

`env -u GEMINI_API_KEY -u ANTHROPIC_API_KEY npm --offline run typecheck` exited 0.

```text
> telltale-ai@0.1.0 typecheck
> tsc --noEmit
```

## D10 r5

The explainer collapses ordinary and mixed whitespace before the 400-character cap. The synthetic-key regressions exercise native fetch validation and redirects, provider decoding, QNX transport failures, a post-normalization echo, and CLI fatal logging. The tests used local fixtures and in-memory transports. No real credential file, external API or QNX target was used.

`env -u GEMINI_API_KEY -u ANTHROPIC_API_KEY GEMINI_ENV_FILE=/fixture-only-key-file npm --offline test` exited 0.

```text
> telltale-ai@0.1.0 test
> node --import tsx --test test/*.test.ts

✔ Gemini stores the fake key only in its header and requests structured low-temperature JSON (11.129833ms)
✔ fake key never escapes thrown strings on transport errors, HTTP errors, redirects or malformed output (3.915667ms)
✔ a native fetch header validation error is replaced without exposing the fake credential (0.920916ms)
✔ native fetch refuses a redirect without dispatching a second provider request (2.14875ms)
✔ optional Claude transport has fixed origin and headers with no internal retries (0.26775ms)
✔ optional Claude sanitizes errors across the shared transport and its response decoder (2.070916ms)
✔ Gemini key loading parses the exact dotenv assignment from temp files (1.140833ms)
✔ projected fact prompt excludes untrusted strings, timestamps, UIDs and receipt IDs (4.113583ms)
✔ malformed typed counts or enum values prevent any outbound provider request (1.655ms)
✔ only fixed QNX methods and paths are used across distinct configured origins, without redirects (1.247542ms)
✔ QNX GET and POST sanitize rejected fetches and response stream failures (0.320708ms)
✔ QNX receives normalized ASCII and only one retry with classified 422 feedback (2.238125ms)
✔ a fake credential revealed only after normalization is withheld from QNX and the logs (0.271583ms)
✔ the CLI fatal handler prints fixed errors for typed and unexpected failures (101.846792ms)
✔ typed idle, malformed/echoed output, and invalid referee verdicts end the snapshot safely (1.551667ms)
✔ canonical snapshot cache suppresses equivalent and previously processed facts (0.41075ms)
✔ one-shot mode makes only one provider call even when QNX supplies retry feedback (0.178084ms)
✔ only typed F1 subset counts are listed as provider facts (0.05925ms)
✔ the four mock fixtures cover a valid template, wrong number, unknown fact, and coordinates (1.184542ms)
✔ AI_MOCK=1 CLI is offline, skips credential reads, and reports one accepted and three rejected (90.014958ms)
✔ live fixture mode checks the strict POST body and logs independent 200 and 422 fixture verdicts (7.473333ms)
✔ a live acceptance needs the insight contract and a negative fixture needs classified reason evidence (2.119208ms)
✔ valid template with typed placeholders (no units after) passes (0.640833ms)
✔ template with raw digits fails (0.109ms)
✔ template with number words fails (referee bypass) (0.131375ms)
✔ template with "two" fails (0.185792ms)
✔ template with "fifty" fails (0.058375ms)
✔ template with deny-list prefix "stalked" fails (0.082833ms)
✔ template with deny-list prefix "proves" fails (0.04525ms)
✔ template with deny-list word "guarantee" fails (0.038042ms)
✔ template with deny-list word "always" fails (0.13425ms)
✔ template with deny-list word "never" fails (0.071334ms)
✔ template with coordinate-like pattern fails (0.049667ms)
✔ template with no fact reference fails (0.038875ms)
✔ the prompt and local validator enforce an inclusive 400-character template cap (0.372625ms)
✔ the prompt and local validator require an opening capital and a final period (0.0545ms)
✔ valid template with F2 and F3 placeholders passes (0.029291ms)
✔ template with fact-based receipt citation [#{F1.seq_from}] passes (0.026583ms)
✔ template with number word in middle of word passes (e.g., "someone") (0.023959ms)
✔ template with "tracking" (deny-list exact) fails (0.026125ms)
✔ template with "surveillance" (deny-list exact) fails (0.01825ms)
✔ template with "criminal" (deny-list prefix) fails (0.024792ms)
✔ template with "all trackers" (deny-list exact phrase) fails (0.017333ms)
✔ normalization replaces common punctuation and spaces, then rejects remaining Unicode (0.113875ms)
✔ normalization collapses ordinary and mixed whitespace before the template cap (0.258667ms)
✔ the prompt and valid mock use the R4 control and every prose word is in vocab.h (30.571833ms)
✔ each R4 detect.c rejection format has a specific safe feedback code (9.723792ms)
ℹ tests 47
ℹ suites 0
ℹ pass 47
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 292.869459
```

`env -u GEMINI_API_KEY -u ANTHROPIC_API_KEY GEMINI_ENV_FILE=/fixture-only-key-file npm --offline run typecheck` exited 0.

```text
> telltale-ai@0.1.0 typecheck
> tsc --noEmit

```
