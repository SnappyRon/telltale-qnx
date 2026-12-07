# R3-FIX adversarial source review

**Reviewer** `tt-backup-codex-1` · **Baseline** `tt/r3@59358a4`, diff `05ae774..59358a4` · **Disposition** Hold unrestricted AI prose pending semantic validation.

Reviewed the full pinned `detect.c` and `vocab.h`, R3-FIX changes, proof replay, supervisor locking, and prior findings in `docs/audits/AUDIT-R3.md` §§3–6. These are source-derived acceptance and race findings. No service, model, external API, or QNX target was used. The referee entries describe the sentence constructions as defensive regression cases and give the exact acceptance branches.

## Referee

Unless stated otherwise, an acceptance path requires the relevant fact to be present, a verified chain, an otherwise valid ASCII template, and authorized submission. The common acceptance gate is `detect.c:1048–1054,1063–1075`: `nr = referee(..., false)`, then on zero reasons the server stores `rendered` and returns `"accepted":true`. `referee()` requires at least one citation at lines 887–890. `insight_json()` labels the output `"verified":"numbers-and-receipts"` at lines 1025–1031. That label cannot make the surrounding proposition true.

### R3F-01 · BLOCKER · An authentic value can be attached to a different actor or action

**Sentence class.** A model attributes the overnight cloud receipt count to a different client, reverses sender and recipient, or presents a request tally as successful disclosure. A related case uses a valid field or receipt as a standalone citation for an unrelated conclusion about a particular owner or driver.

**Why it is accepted.** In `detect.c:419–440`, `fact_raw()` tests whether each fact exists and retrieves the named value. In `referee():704–709`, only the preceding word is checked for counts/hours, and the accepted value is appended followed by `cite(cited, cited_cap, fid)`. In lines 835–853, the remaining words need to pass positional and lexical tests only. Lines 887–890 check for any citation and return the number of reasons. There is no actor, action, direction, or clause-to-fact check. Thus a citation can satisfy the gate even when it supports a different proposition. F1 is specifically cloud receipts (`scan_ledger():253–270`), F2 is tracker sightings and F3 is OBD requests (`scan_devices():351–375`). None establishes a particular human's identity, intent, or causal responsibility.

**Minimal fix.** Accept a bounded QNX-owned sentence form per fact with fixed actor, action and units. If multiple forms are needed, let the model select a form ID. Require the cited fact and typed slots for each form before QNX renders the wording. Add rejection checks for swapped actor/direction and receipt-versus-request confusion.

### R3F-02 · MAJOR · Quantity drift survives with distinct fields and grammatical scope

**Sentence class.** Negating a reported observation, using an exact count as an estimate or boundary via a longer construction, presenting unrelated numbers as equal or alternatives, doubling the underlying evidence by adding its total to a component, or swapping duration/count roles. These are distinct from the old repeated-identical-field and adjacent-quantifier bypasses.

**Why it is accepted.** `detect.c:696–706` compares `used[i] == ph` and checks only `last_word` against `pre_ok`. The registry at lines 392–406 treats F1 total, live, synthetic, and nights as distinct entries. `scan_ledger():273–275` explicitly computes `f->f1_count = syn.count + live.count`, yet nothing prevents treating the total and a component as independent. The connectors in `pre_ok` and `post_ok` (lines 572–584) are positional rather than witnesses of a proven relation. `vocab.h:37–42,47–49,60–69,72–79` retains negation, uncertainty, relation and attribution language. The referee has no predicate for negation, numerical relation, subset overlap, or the order and meaning of slots.

**Minimal fix.** Make quantity, duration, and time-bound slots distinct in the accepted grammar. Disallow expressions that combine totals and their components unless a QNX-owned form explicitly labels them as total and breakdown. Fix the positive statement's meaning at the template level. Test negatives and a reordered pair, a comparison of different units, and a total paired with an overlapping subset.

### R3F-03 · MAJOR · Time and rate acceptance depends on token order and punctuation

**Sentence class.** A front-loaded time frame incorrectly narrows an aggregate to a particular period or associates it with a single event. A later clause supplies a frequency or unsupported time relation for the count. The same risk covers relative time or parking language that the detector does not measure.

**Why it is accepted.** `detect.c:670` initializes `value_in_sentence = false`. Lines 711–713 set it only after rendering a numeric field. The branch at lines 842–843 only checks `value_in_sentence && word_in(lw, time_words, ...)`, so it cannot apply retrospectively to earlier words. At lines 868–878, sentence punctuation clears the time state and other punctuation can terminate the next-word slot. The time list at lines 585–589 also omits relative-time language retained in `vocab.h:36,62–66,70,75–76`. The source only filters a 00:00 to before 05:00 window and counts distinct days (`detect.c:255–270,284–298`). It does not establish a per-night rate, recency claim, parking state, or contiguous observation.

**Minimal fix.** Render the observation window from QNX in the same form as the total; do not accept generated rate or time clauses. As a stopgap, check time words across the complete clause on both sides of a value and require an approved relation between the count, distinct-day tally, and window endpoints. Add front-loaded, multi-clause and punctuation-boundary rejection cases.

### R3F-04 · MAJOR · Removing pronouns and certainty words leaves personalized allegations expressible

**Sentence class.** A model infers an intentional privacy violation, identifies a particular person's activity or whereabouts, or claims a service is still acting now based only on historical entries. Treat personalized second-person or possessive claims as part of this test, along with causal and certainty framing. No additional gendered pronoun acceptance was confirmed in the exact vocabulary.

**Why it is accepted.** `detect.c:846–853` checks approved acronyms, capitalization and `in_vocab(lw)`; it does not interpret a subject or predicate. `vocab.h:40,43–50,55–69,75–86` still permits causal, temporal, person-role and possessive language. `detect.c:925–936` computes synthetic/evidence metadata from fact IDs only and never evaluates the text's implied identity or intent. `vocab.h:27` removes the parked adjective, while the retained parking noun at line 65 can still carry an unsupported parking implication in free prose.

**Minimal fix.** Keep interpretation, personal attribution, parking status and blame out of the accepted grammar. Use QNX-defined subjects such as a simulated device or service, and surface the separate evidence label. Avoid a new list of synonyms as the primary control.

### R3F-05 · MAJOR · A receipt in an endpoint range need not be evidence for F1

**Sentence class.** The insight describes an interior ledger entry as a specific overnight cloud receipt or treats multiple references to the same underlying entry as distinct evidence. An isolated numeric receipt reference can also satisfy the mandatory F1 citation requirement without a qualifying assertion.

**Why it is accepted.** `detect.c:253–270,279–281` builds a *sparse* qualifying set but retains its min/max sequence as a range. In `referee():755–770`, the literal branch uses `strtoull(p + 2, &end, 10)` and then tests only syntax, chain size and `seq >= f->f1_seq_from && seq <= f->f1_seq_to`. The range can contain valid receipts for other clients, daytime records and mode receipts. The literal branch does not add to `used[]`. The placeholder branch deduplicates by field pointer at lines 738–747, so distinct endpoint fields can designate one identical sequence. Bare `PH_SEQ` placeholders take the general render path at lines 689–709 and `fact_render():454`, without the citation membership branch.

**Minimal fix.** Track membership in the exact F1 sequence set and prove a reference belongs to the selected statement. Require receipt placeholders where possible, normalize all citations into sequence IDs, and deduplicate on sequence ID. Bind an evidence citation to a supporting claim; an outer range remains display metadata.

### R3F-06 · MINOR · The citation lexer and boundary lexer do not share one grammar

**Sentence/encoding class.** A receipt number whose internal formatting would fail the standalone-number rules can be normalized by the citation reader. Clause punctuation can also change the scope a human reads without changing the referee's lexical result. This is separate from the Unicode and minus tests already in the prior audit.

**Why it is accepted.** `detect.c:755–764` only checks that `strtoull` consumed something up to the closing bracket, then applies exterior boundaries. There is no digits-only, overflow, or canonical decimal check on the interior. As soon as the citation is recognized, the loop advances past it at lines 772–779, before the generic ASCII, symbol and hyphen rules at lines 798–824. Through HTTP, `tt_httpd.c:1944–1972` rejects raw/escaped Unicode outside printable ASCII and normalizes some whitespace escapes before calling the referee. It does not change the citation grammar. `tt_httpd.c:1922–1926,1940–1942` additionally searches for the first text key-shaped span and returns on its closing quote rather than validating a full top-level JSON object. Normalization of an admissible receipt number by itself is not evidence of a newly fabricated value.

**Minimal fix.** Parse the whole documented JSON shape at the HTTP boundary, share one ASCII tokenizer for values and citations, and forbid literal citation IDs or parse their canonical digits with bounds and end checks. Use explicit grammar separators instead of resetting semantics on punctuation.

### R3F-07 · MAJOR · An accepted status or evidence label can become false without becoming stale

**Sentence class.** An OBD status that originally matched stops matching after a policy change that leaves the request count unchanged. A tag/device identifier or F1 breakdown can also change while the tracked signature remains equal. The UI's currentness signal can then falsely accompany genuine old wording.

**Why it is accepted or remains current.** Fields including status are accepted by `fact_raw():425–439` and rendered by `fact_render():453–457`. `fact_sig():912–922` includes only F3 requests, F2 trips/days, and selected aggregate F1 fields. `insight_json():1021–1031` sets `stale` using only `strcmp(now_sig, in->sig) != 0`. The signature excludes F3 status/device/UID, the F2 tag, the two F1 components, and current verification state. Fixed-size concatenation can also truncate combinations of large counts. On a chain-verification failure it is possible to retain the same F1 signature if the previously qualifying entries all lie in the still-valid prefix.

**Minimal fix.** Record the exact cited fields and evidence/verification state in an unambiguous typed snapshot. On read, compare those values, fail closed for a changed verification generation, and drop or mark stale prior insights before presentation. Test block/unblock without a new OBD request and a chain failure beyond the last cited qualifying receipt.

### Existing controls and residual scope

The branch rejects glued signs and decimal-like adjacency at `detect.c:593–602,691–692,820–824`, exact repeated placeholders at lines 696–703, and external `source=rules` at lines 1037–1047. HTTP rejects Unicode/control escapes outside the allowed range, and the device rejects embedded NUL at `detect.c:1198–1201`. `vocab.h:22–27` removes the previously reported hedge, certainty, pronoun, and parked tokens. These are valid local controls. The remaining findings concern the meaning of combinations, the underlying evidence, and state after acceptance. The highest-value release check is that every accepted form has exactly one permitted factual reading.

## Proof replay and source consistency

### R3F-08 · PASS for the R3-FIX synthetic-prefix change

`ledger.c:243–259` limits replay to the signed Unfollow window and counts cloud rows only when `strncmp(data, "syn@", 4) != 0`. `locd.c:694–696` is the seed writer with that exact prefix. `locd.c:1095–1099` increments the live Unfollow disclosure counter on its real read path. Under the supervised single-writer design, startup scans the verified prefix before attaching the guardian's devices, and the detector/supervisor do not append live receipts. I found no race introduced by the prefix predicate. `run_proof.sh:35–103` checks a prior Sharing read and synthetic rows after Unfollow, with live refusals allowed during one clean restart. It does not exercise interrupted persistence.

### R3F-09 · MAJOR · Refusal replay is not idempotent across a guardian crash

**Symptom.** The signed replay can count a buffered refusal batch again if the guardian dies after its receipt is durable and before it retires the saved batch. A partial restore that committed only some clients' batches has the same ambiguity.

**Code path.** `locd.c:163–175` calls `tt_receipt(..., "guardian", "refused", data)` before clearing the window and calling `save_refusal_windows()`. In startup recovery, lines 1764–1778 append each pending count before unlinking `TT_REFUSAL_FILE`. `ledger.c:327–339` writes and fsyncs the signed receipt. `ledger.c:246–253` blindly adds each signed refusal count without a batch identity. A failed normal append can also clear a pending window at `locd.c:167–175`, losing its later replay. The synthetic filter does not affect these paths.

**Minimal fix.** Add a stable batch ID and Unfollow epoch to the saved window and signed batch. Use the verified ledger to recognize committed IDs before replay, and retire the saved window only after a confirmed durable append. Exercise interruption at the append/retire boundary and a write-failure case in a deterministic test.

### R3F-10 · MAJOR · Verification and consumption use separate reads of mutable bytes

**Symptom.** A fact can be derived from a different snapshot than the verifier approved, or from a silently shortened scan. Ordinary complete appends past the verified length are excluded by the scan bound. In-place mutation or a read error is the relevant exception.

**Code path.** `detect.c:77–79` returns only status, entry count and length from the key-holding child. `request_verify():108–115` associates that result with metadata sampled afterward, checking size only at cache fill. `scan_ledger():197–222` marks the chain OK before the second `pread` pass and breaks on a short EOF or non-EINTR read error without clearing `chain_ok`. `tt_ledger_scan():273–294` also returns success after an early EOF on its verified-length prefix. The in-place mutation case presumes a privileged writer or storage fault; normal demo tampering is on a copy. This is a snapshot-integrity issue, not evidence of a live target failure.

**Minimal fix.** Reject incomplete reads and keep proof/facts unpublished on failed scans. Prefer the verifier computing aggregates while authenticating the same bytes. If retaining shared-file scanning, fence cache and pagination with a validated snapshot identity, retry on a metadata change, and never stamp a cached verdict with metadata from newer bytes.

### R3F-15 · MINOR · An interrupted synthetic seed replays as complete

**Symptom.** The guardian can refuse to finish an incomplete seed after a crash or storage error. The fact stream can show a partial synthetic week, while the normal retry path reports that the session has already been seeded.

**Code path.** `locd.c:670–681` rejects when `proof.seeded` is true and writes the signed seed marker before the data rows. Lines 688–702 append the rows individually and set the in-memory flag after the loop. `ledger.c:190–194` sets the replayed flag on the opening marker alone. `detect.c:243–247,260–276` resets the tally at that marker and publishes any qualifying rows it finds. The R3 synthetic-prefix fix keeps those partial rows out of the live disclosure proof, as intended.

**Minimal fix.** Use distinct start and completion records with a batch ID. Publish completed batches and resume or supersede interrupted ones idempotently. A start marker alone should neither block a retry nor represent a complete synthetic week.

## Supervisor C5-02 and related locking

### R3F-11 · PASS for web-thread writes under successful lock ownership

The five call sites called out in R3A-04 are now under `SUP_EVENT`: `tt_super.c:519,522,546,621,636`. `SUP_EVENT` takes and releases `sup_lock` at lines 75–76. The normal main loop invokes `maybe_rotate_events()` under the same lock at lines 843–871 and the web loop no longer rotates. `read_ready():380` writes while called from the locked main path. On manual review the wrapped write sites are reached without already holding that mutex, including reset's ledger verification after release at lines 660–665. This closes the original same-process interleaving when locking succeeds.

### R3F-12 · MAJOR · Copy/truncate still races appenders in other processes

**Symptom.** Fact, insight, refusal, and daemon events can be lost at a rotation boundary even with C5-02 in place.

**Code path.** `tt_super.c:153–172` copies to EOF, publishes the previous file, and then truncates the live inode. `events.c:40–46` uses one `O_APPEND` write per event. `detect.c:947–952` and `locd.c:231–233` call the event helper from independent processes, outside the supervisor mutex. A record appended after the copier observes EOF and before truncate is in neither resulting file. Atomic append serializes the append itself, not the copy-and-truncate pair. Also, `tt_super.c:843–858` performs the copy inside the FIFO-30 supervisory loop before reaping and respawning; a moving EOF or slow storage extends that critical section.

**Minimal fix.** Give rotation and append one owner, or use a process-shared protocol with a fixed snapshot boundary and safe descriptor handover. Keep rotation work outside the supervisor's child-state critical section without reopening the race. Test rotation with independent appenders, assert complete unique event IDs, and measure restart latency separately.

### R3F-13 · MAJOR · Shutdown mutates shared child state while the web thread can still dispatch

**Symptom.** Main can reap or signal children concurrently with a web request reading or mutating their state. The races are possible during teardown even when all mutex operations succeed in normal operation.

**Code path.** `tt_super.c:894` calls `stop_children()` after the main loop. `stop_children():432–452` accesses children and calls `reap_children(0)` without taking `sup_lock`. `reap_children():411–426` mutates PID, failure and restart bookkeeping. The web `MsgReceive` loop at lines 690–710 continues dispatching, and `handle_super_msg():575–614` snapshots or mutates the same children under the mutex. The thread creation path at lines 729–746 has no shutdown join. The lock in one participant cannot protect an unguarded teardown participant.

**Minimal fix.** Disable intake, wake the receiver, reject or drain outstanding requests, and join its thread before unlocked teardown. Alternatively, explicitly serialize shared bookkeeping during teardown and give the web thread a terminal state that prevents new control operations.

### R3F-14 · MINOR · A reported mutex failure still falls through into the critical section

**Code path.** `tt_super.c:59–76` logs failure in void `sup_lock_take()`, but `SUP_EVENT` still writes and calls unlock. `main():843–848` likewise logs a failed lock and immediately rotates and reaps. A failed acquisition is not proven under normal operation; the implementation does not enforce its stated invariant on that path.

**Minimal fix.** Make checked locking return status or terminate the affected process explicitly. Skip protected work and unlock only after successful acquisition. Keep the normal no-recursive-acquisition behavior verified above.

