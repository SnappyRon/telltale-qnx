/* T-AI-1: "QNX referees the AI" - detectors, facts, and the insight referee.
 *
 * Privilege separation: starts as root (spawned by tt_super), opens the ledger
 * HMAC key, the ledger (read-only) and the event log, attaches its paths, then
 * drops to its own uid TT_DETECT (290) and denies every ability.
 *
 *   /dev/detect           read (uid 200/root): facts, one JSON object per line
 *   /dev/detect-insights  read (uid 200/root): accepted insights (AI + rules)
 *   /dev/detect-verify    write an insight (uid 200/root), then read the verdict
 *
 * Facts are counts only (no coordinates) and computed on demand from:
 *   F1 overnight cloud polling  <- the HMAC-verified ledger (receipt seq range)
 *   F2 Bluetooth tag following  <- /dev/ble (ble_sim's counters)
 *   F3 OBD location requests    <- /dev/obd (obd_gw's counters)
 *
 * Insight format written to /dev/detect-verify:
 *   "source=ai\n" or "source=rules\n", then a template. The template may only
 *   carry numbers through fact placeholders {F1.count} and receipt citations
 *   [#123]. QNX substitutes the values itself, so the LLM never supplies a
 *   number. Rejected: unknown fact ids, any digit outside a placeholder or a
 *   citation, a receipt outside a fact's range of the verified chain, or a
 *   ledger that fails verification. Rejections are logged and emitted as
 *   refusal events; accepted insights become "insight" events. */
#include "telltale.h"
#include "ledger.h"

struct detect_ocb;
#define IOFUNC_OCB_T struct detect_ocb
#include <sys/iofunc.h>
#include <sys/dispatch.h>

#include <ctype.h>
#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/procmgr.h>
#include <sys/stat.h>
#include <unistd.h>

enum { OUT_CAP = 32768, /* G3a-05: 16 x (2 x 600 + 200) + rules */ VERDICT_CAP = 2048, TEXT_MAX = 600, AI_MAX = 16, LINE_MAX_LEDGER = 256 };

struct detect_ocb {
    iofunc_ocb_t base;
    char *out;        /* snapshot served by reads, built at offset 0 */
    size_t out_len;
    char verdict[VERDICT_CAP];
    size_t verdict_len;
};

static iofunc_attr_t facts_attr, insights_attr, verify_attr;
static uint8_t key[TT_KEY_BYTES];
static int ledger_fd = -1, events_fd = -1;
/* Minor (Captain G1 decisions): the process that parses untrusted insight text
 * does not hold the HMAC key. A forked verifier child keeps the key and the
 * ledger fd and answers "verify the chain" over a pipe; the parent wipes its
 * copy. If the child dies, verification fails closed (chain_ok = false). */
static int verify_req = -1, verify_rep = -1;
struct verify_result {
    int32_t status;   /* tt_verify(): 0 intact, 1 bad entry, -1 error */
    uint64_t entries;
    int64_t size;
};

static void verifier_loop(void)
{
    char op;
    for (;;) {
        ssize_t n = read(verify_req, &op, 1);
        if (n == -1 && errno == EINTR)
            continue;
        if (n <= 0)
            _exit(0); /* parent gone */
        struct tt_chain chain;
        int st = tt_verify(ledger_fd, key, &chain);
        struct verify_result r = {.status = st, .entries = chain.entries, .size = (int64_t)chain.size};
        if (tt_write_all(verify_rep, &r, sizeof r) == -1)
            _exit(1);
    }
}

/* D7 note (Captain): cache the chain verification and re-verify only when the
 * ledger head changes. The key is the file's size AND mtime/ctime: an append
 * grows it; an in-place byte edit (same size) changes the times, so a tamper
 * is never served from the cache. */
static struct {
    bool valid;
    off_t size;
    struct timespec mtime, ctime;
    struct verify_result r;
} verify_cache;
static uint64_t verify_runs, verify_hits;

static int request_verify_uncached(struct verify_result *r);

static int request_verify(struct verify_result *r)
{
    struct stat st;
    if (fstat(ledger_fd, &st) == 0 && verify_cache.valid && st.st_size == verify_cache.size &&
        st.st_mtim.tv_sec == verify_cache.mtime.tv_sec && st.st_mtim.tv_nsec == verify_cache.mtime.tv_nsec &&
        st.st_ctim.tv_sec == verify_cache.ctime.tv_sec && st.st_ctim.tv_nsec == verify_cache.ctime.tv_nsec) {
        *r = verify_cache.r;
        ++verify_hits;
        return 0;
    }
    int rc = request_verify_uncached(r);
    ++verify_runs;
    verify_cache.valid = rc == 0 && fstat(ledger_fd, &st) == 0 && r->size == (int64_t)st.st_size;
    if (verify_cache.valid) {
        verify_cache.size = st.st_size;
        verify_cache.mtime = st.st_mtim;
        verify_cache.ctime = st.st_ctim;
        verify_cache.r = *r;
    }
    return rc;
}

static int request_verify_uncached(struct verify_result *r)
{
    char op = 'v';
    if (verify_req == -1 || tt_write_all(verify_req, &op, 1) == -1 ||
        tt_read_exact(verify_rep, r, sizeof *r) == -1) {
        r->status = -1;
        r->entries = 0;
        r->size = 0;
        return -1;
    }
    return 0;
}

/* ---------- facts ---------- */

struct facts {
    bool chain_ok;
    uint64_t chain_entries;
    /* F1 */
    bool f1;
    uint64_t f1_count, f1_nights, f1_seq_from, f1_seq_to;
    uint64_t f1_count_synthetic, f1_count_live; /* G3a-04: split, deduplicated */
    int64_t f1_first_ts, f1_last_ts;
    bool f1_synthetic;  /* R2-03: true if ANY counted receipt is synthetic */
    bool f1_mixed;      /* R2-03: live receipts counted alongside synthetic ones */
    /* F2 */
    bool f2;
    char f2_tag[32];
    uint64_t f2_trips, f2_days;
    /* F3 */
    bool f3;
    char f3_device[32], f3_status[16];
    uint64_t f3_uid, f3_requests;
};

static struct facts cur, last_emitted;

static int64_t effective_ts(int64_t ts, const char *data)
{
    if (strncmp(data, "syn@", 4) == 0) {
        char *end;
        long long sim = strtoll(data + 4, &end, 10);
        if (end != data + 4 && *end == ':' && sim > 0)
            return (int64_t)sim;
    }
    return ts;
}

/* F1: cloud receipts whose (simulated) local time is 00:00-05:00, scoped to
 * the current demo session (R2-06): synthetic rows count only after the last
 * guardian|seed-synthetic receipt, live rows only after the last
 * driver|demo-reset. Each simulated time counts once (G3a-04). */
struct f1_tally {
    uint64_t count, seq_from, seq_to;
    int64_t first_ts, last_ts;
    uint64_t nights[64];
    size_t nn;
};

static void tally_add(struct f1_tally *t, uint64_t seq, int64_t ts, uint64_t night)
{
    if (t->count == 0) {
        t->seq_from = seq;
        t->first_ts = ts;
    }
    ++t->count;
    t->seq_to = seq;
    t->last_ts = ts;
    bool seen = false;
    for (size_t j = 0; j < t->nn; ++j)
        seen = seen || t->nights[j] == night;
    if (!seen && t->nn < sizeof t->nights / sizeof t->nights[0])
        t->nights[t->nn++] = night;
}

static void scan_ledger(struct facts *f)
{
    struct verify_result vr;
    (void)request_verify(&vr);
    struct tt_chain chain = {.entries = vr.entries, .size = (off_t)vr.size};
    int status = vr.status;
    f->chain_ok = status == 0;
    f->chain_entries = chain.entries;
    if (status < 0)
        return;
    const int64_t day = 86400000, hour = 3600000, tz = (int64_t)TT_LOCAL_UTC_OFFSET_MIN * 60000;
    static struct f1_tally syn, live;
    static int64_t seen_syn[4096];
    size_t nseen = 0;
    memset(&syn, 0, sizeof syn);
    memset(&live, 0, sizeof live);
    char buf[4096], line[LINE_MAX_LEDGER + 1];
    size_t len = 0;
    off_t off = 0;
    /* Only the verified prefix (chain.size) counts as evidence. */
    while (off < chain.size) {
        size_t want = (size_t)(chain.size - off) < sizeof buf ? (size_t)(chain.size - off) : sizeof buf;
        ssize_t n = pread(ledger_fd, buf, want, off);
        if (n <= 0) {
            if (n == -1 && errno == EINTR)
                continue;
            break;
        }
        off += n;
        for (ssize_t i = 0; i < n; ++i) {
            if (buf[i] != '\n') {
                if (len < LINE_MAX_LEDGER)
                    line[len++] = buf[i];
                continue;
            }
            line[len] = '\0';
            len = 0;
            char *fld[6];
            char *p = line;
            int k = 0;
            for (; k < 6 && p != NULL; ++k) {
                fld[k] = p;
                p = strchr(p, '|');
                if (p != NULL)
                    *p++ = '\0';
            }
            if (k < 6)
                continue;
            /* R2-06: session boundaries */
            if (strcmp(fld[2], "guardian") == 0 && strcmp(fld[3], "seed-synthetic") == 0) {
                memset(&syn, 0, sizeof syn);
                nseen = 0;
                continue;
            }
            if (strcmp(fld[2], "driver") == 0 && strcmp(fld[3], "demo-reset") == 0) {
                memset(&live, 0, sizeof live);
                continue;
            }
            if (strcmp(fld[2], "cloud") != 0)
                continue;
            uint64_t seq = strtoull(fld[0], NULL, 10);
            int64_t ts = effective_ts(strtoll(fld[1], NULL, 10), fld[4]);
            int64_t local = ts + tz;
            if (local < 0 || (local % day) >= 5 * hour)
                continue;
            bool is_syn = strncmp(fld[4], "syn@", 4) == 0;
            if (is_syn) {
                bool dup = false;
                for (size_t j = 0; j < nseen && !dup; ++j)
                    dup = seen_syn[j] == ts;
                if (dup)
                    continue;
                if (nseen < sizeof seen_syn / sizeof seen_syn[0])
                    seen_syn[nseen++] = ts;
            }
            tally_add(is_syn ? &syn : &live, seq, ts, (uint64_t)(local / day));
        }
    }
    f->f1_count_synthetic = syn.count;
    f->f1_count_live = live.count;
    f->f1_count = syn.count + live.count;
    f->f1 = f->f1_count > 0;
    if (!f->f1)
        return;
    const struct f1_tally *a1 = syn.count ? &syn : &live, *b1 = syn.count && live.count ? &live : a1;
    f->f1_seq_from = a1->seq_from < b1->seq_from ? a1->seq_from : b1->seq_from;
    f->f1_seq_to = a1->seq_to > b1->seq_to ? a1->seq_to : b1->seq_to;
    f->f1_first_ts = a1->first_ts < b1->first_ts ? a1->first_ts : b1->first_ts;
    f->f1_last_ts = a1->last_ts > b1->last_ts ? a1->last_ts : b1->last_ts;
    /* nights: the union of both tallies */
    uint64_t all[128];
    size_t na = 0;
    for (size_t j = 0; j < syn.nn; ++j)
        all[na++] = syn.nights[j];
    for (size_t j = 0; j < live.nn; ++j) {
        bool seen = false;
        for (size_t q = 0; q < na; ++q)
            seen = seen || all[q] == live.nights[j];
        if (!seen && na < sizeof all / sizeof all[0])
            all[na++] = live.nights[j];
    }
    f->f1_nights = na;
    f->f1_synthetic = syn.count > 0;               /* R2-03 */
    f->f1_mixed = syn.count > 0 && live.count > 0;
}

static ssize_t slurp(const char *path, char *buf, size_t cap)
{
    int fd = open(path, O_RDONLY | O_CLOEXEC);
    if (fd == -1)
        return -1;
    size_t got = 0;
    while (got + 1 < cap) {
        ssize_t n = read(fd, buf + got, cap - 1 - got);
        if (n == -1 && errno == EINTR)
            continue;
        if (n <= 0)
            break;
        got += (size_t)n;
    }
    buf[got] = '\0';
    (void)close(fd);
    return (ssize_t)got;
}

/* Minimal extractors for the flat NDJSON that obd_gw and ble_sim emit. */
static bool json_str(const char *obj, const char *key_name, char *out, size_t cap)
{
    char pat[48];
    snprintf(pat, sizeof pat, "\"%s\":\"", key_name);
    const char *p = strstr(obj, pat);
    if (p == NULL)
        return false;
    p += strlen(pat);
    size_t i = 0;
    while (*p != '\0' && *p != '"' && i + 1 < cap)
        out[i++] = *p++;
    out[i] = '\0';
    return *p == '"';
}

static bool json_u64(const char *obj, const char *key_name, uint64_t *out)
{
    char pat[48];
    snprintf(pat, sizeof pat, "\"%s\":", key_name);
    const char *p = strstr(obj, pat);
    if (p == NULL)
        return false;
    char *end;
    unsigned long long v = strtoull(p + strlen(pat), &end, 10);
    if (end == p + strlen(pat))
        return false;
    *out = v;
    return true;
}

static void scan_devices(struct facts *f)
{
    char buf[4096];
    if (slurp(TT_BLE_DEV, buf, sizeof buf) > 0) {
        for (char *line = strtok(buf, "\n"); line != NULL; line = strtok(NULL, "\n")) {
            if (strstr(line, "\"known\":false") == NULL)
                continue;
            if (json_str(line, "tag", f->f2_tag, sizeof f->f2_tag) &&
                json_u64(line, "trips_seen", &f->f2_trips) && json_u64(line, "days", &f->f2_days)) {
                f->f2 = true;
                break;
            }
        }
    }
    if (slurp(TT_OBD, buf, sizeof buf) > 0) {
        for (char *line = strtok(buf, "\n"); line != NULL; line = strtok(NULL, "\n")) {
            char status[16];
            if (!json_str(line, "status", status, sizeof status) || strcmp(status, "known") == 0)
                continue;
            if (json_str(line, "device", f->f3_device, sizeof f->f3_device) &&
                json_u64(line, "uid", &f->f3_uid) && json_u64(line, "requests", &f->f3_requests)) {
                snprintf(f->f3_status, sizeof f->f3_status, "%s", status);
                f->f3 = true;
                break;
            }
        }
    }
}

/* Placeholder lookup. Returns false for an unknown or absent fact field. */
/* G3a-02: every placeholder is TYPED and renders its own unit, so a verified
 * value cannot be put in the wrong slot ("1977 times on 271 nights"):
 *   counts      -> "84 signed receipts", "7 nights", "3 trips", "1 day", ...
 *   receipt ids -> "receipt #N" (or bare N inside a [#{...}] citation only)
 *   device uid  -> "uid N"; hours -> "midnight" / "5 am"; strings as is. */
enum ph_kind { PH_COUNT, PH_SEQ, PH_UID, PH_HOUR, PH_STR };
struct placeholder {
    const char *name;
    enum ph_kind kind;
    const char *one, *many; /* unit, for PH_COUNT */
};
static const struct placeholder placeholders[] = {
    {"F1.count", PH_COUNT, "signed receipt", "signed receipts"},
    {"F1.count_live", PH_COUNT, "live signed receipt", "live signed receipts"},           /* R2-03 */
    {"F1.count_synthetic", PH_COUNT, "synthetic signed receipt", "synthetic signed receipts"},
    {"F1.nights", PH_COUNT, "night", "nights"},
    {"F1.seq_from", PH_SEQ, NULL, NULL},
    {"F1.seq_to", PH_SEQ, NULL, NULL},
    {"F1.window_start_h", PH_HOUR, NULL, NULL},
    {"F1.window_end_h", PH_HOUR, NULL, NULL},
    {"F2.tag", PH_STR, NULL, NULL},
    {"F2.trips", PH_COUNT, "trip", "trips"},
    {"F2.days", PH_COUNT, "day", "days"},
    {"F3.device", PH_STR, NULL, NULL},
    {"F3.uid", PH_UID, NULL, NULL},
    {"F3.requests", PH_COUNT, "location request", "location requests"},
    {"F3.status", PH_STR, NULL, NULL},
};

static const struct placeholder *find_placeholder(const char *id)
{
    for (size_t i = 0; i < sizeof placeholders / sizeof placeholders[0]; ++i)
        if (strcmp(id, placeholders[i].name) == 0)
            return &placeholders[i];
    return NULL;
}

/* Raw value of a fact field (numbers as u64, strings in *str). */
static bool fact_raw(const struct facts *f, const char *id, uint64_t *u, const char **str)
{
    *str = NULL;
    if (strncmp(id, "F1.", 3) == 0 && !f->f1) return false;
    if (strncmp(id, "F2.", 3) == 0 && !f->f2) return false;
    if (strncmp(id, "F3.", 3) == 0 && !f->f3) return false;
    if (!strcmp(id, "F1.count")) *u = f->f1_count;
    else if (!strcmp(id, "F1.count_live")) *u = f->f1_count_live;
    else if (!strcmp(id, "F1.count_synthetic")) *u = f->f1_count_synthetic;
    else if (!strcmp(id, "F1.nights")) *u = f->f1_nights;
    else if (!strcmp(id, "F1.seq_from")) *u = f->f1_seq_from;
    else if (!strcmp(id, "F1.seq_to")) *u = f->f1_seq_to;
    else if (!strcmp(id, "F1.window_start_h")) *u = 0;
    else if (!strcmp(id, "F1.window_end_h")) *u = 5;
    else if (!strcmp(id, "F2.tag")) *str = f->f2_tag;
    else if (!strcmp(id, "F2.trips")) *u = f->f2_trips;
    else if (!strcmp(id, "F2.days")) *u = f->f2_days;
    else if (!strcmp(id, "F3.device")) *str = f->f3_device;
    else if (!strcmp(id, "F3.uid")) *u = f->f3_uid;
    else if (!strcmp(id, "F3.requests")) *u = f->f3_requests;
    else if (!strcmp(id, "F3.status")) *str = f->f3_status;
    else return false;
    return true;
}

/* Renders a placeholder WITH its unit. */
static bool fact_render(const struct facts *f, const struct placeholder *ph, char *out, size_t cap)
{
    uint64_t u = 0;
    const char *str;
    if (!fact_raw(f, ph->name, &u, &str))
        return false;
    int n;
    switch (ph->kind) {
    case PH_COUNT: n = snprintf(out, cap, "%" PRIu64 " %s", u, u == 1 ? ph->one : ph->many); break;
    case PH_SEQ: n = snprintf(out, cap, "receipt #%" PRIu64, u); break;
    case PH_UID: n = snprintf(out, cap, "uid %" PRIu64, u); break;
    case PH_HOUR: n = u == 0 ? snprintf(out, cap, "midnight") : snprintf(out, cap, "%" PRIu64 " am", u); break;
    default: n = snprintf(out, cap, "%s", str); break;
    }
    return n > 0 && (size_t)n < cap;
}

/* ---------- JSON helpers ---------- */

static size_t json_escape(char *dst, size_t cap, const char *src)
{
    size_t o = 0;
    for (const unsigned char *p = (const unsigned char *)src; *p != '\0' && o + 7 < cap; ++p) {
        if (*p == '"' || *p == '\\') {
            dst[o++] = '\\';
            dst[o++] = (char)*p;
        } else if (*p < 0x20) {
            o += (size_t)snprintf(dst + o, cap - o, "\\u%04x", *p);
        } else {
            dst[o++] = (char)*p;
        }
    }
    dst[o] = '\0';
    return o;
}

static int facts_json(const struct facts *f, char *out, size_t cap)
{
    size_t o = 0;
    int n;
    if (f->f1) {
        n = snprintf(out + o, cap - o,
                     "{\"id\":\"F1\",\"kind\":\"overnight_polling\",\"client\":\"cloud\",\"count\":%" PRIu64
                     ",\"nights\":%" PRIu64 ",\"window_start_h\":0,\"window_end_h\":5,\"first_ts_ms\":%" PRId64
                     ",\"last_ts_ms\":%" PRId64 ",\"seq_from\":%" PRIu64 ",\"seq_to\":%" PRIu64
                     ",\"synthetic\":%s,\"mixed\":%s,\"count_synthetic\":%" PRIu64 ",\"count_live\":%" PRIu64
                     ",\"chain_verified\":%s,\"source\":\"ledger\",\"evidence\":\"signed-receipts\"}\n",
                     f->f1_count, f->f1_nights, f->f1_first_ts, f->f1_last_ts, f->f1_seq_from,
                     f->f1_seq_to, f->f1_synthetic ? "true" : "false", f->f1_mixed ? "true" : "false",
                     f->f1_count_synthetic,
                     f->f1_count_live, f->chain_ok ? "true" : "false");
        if (n < 0 || (size_t)n >= cap - o)
            return -1;
        o += (size_t)n;
    }
    if (f->f2) {
        n = snprintf(out + o, cap - o,
                     "{\"id\":\"F2\",\"kind\":\"ble_following\",\"tag\":\"%s\",\"trips\":%" PRIu64
                     ",\"days\":%" PRIu64 ",\"source\":\"ble\",\"evidence\":\"simulator-counter\"}\n", f->f2_tag, f->f2_trips, f->f2_days);
        if (n < 0 || (size_t)n >= cap - o)
            return -1;
        o += (size_t)n;
    }
    if (f->f3) {
        n = snprintf(out + o, cap - o,
                     "{\"id\":\"F3\",\"kind\":\"obd_location_requests\",\"device\":\"%s\",\"uid\":%" PRIu64
                     ",\"requests\":%" PRIu64 ",\"status\":\"%s\",\"source\":\"obd\",\"evidence\":\"simulator-counter\"}\n",
                     f->f3_device, f->f3_uid, f->f3_requests, f->f3_status);
        if (n < 0 || (size_t)n >= cap - o)
            return -1;
        o += (size_t)n;
    }
    return (int)o;
}

/* ---------- referee ---------- */

struct insight {
    bool used;
    char id[16];
    char source[8];
    char text[TEXT_MAX + 1];
    char facts[32];   /* e.g. "F1,F2" */
    int64_t ts_ms;
    /* G3a-03 / G3a-07: honesty labels and provenance */
    bool synthetic;        /* any cited fact rests on the synthetic week */
    char evidence[20];     /* signed-receipts | simulator-counter | mixed */
    uint64_t chain_head;   /* verified ledger entries when accepted */
    char receipts[40];     /* "#a-#b" when F1 is cited */
    bool stale;            /* G3a-07: a cited fact changed since checked */
    char sig[320];         /* cited fact values when accepted (stale check) */
};
static struct insight ai_insights[AI_MAX], rules_insights[3];
static unsigned ai_next, insight_counter;

/* ADR-0021 allow-list (Deputy; Captain G3a decisions). AI wording may use
 * ONLY these lowercase words; unknown words fail closed (vocab.h lists what
 * is deliberately absent: number words, multipliers, absolutes, accusations). */
#include "vocab.h"
/* Capitalised tokens other than sentence starts: these acronyms only. */
static const char *const acronyms[] = {"AI", "GPS", "ID", "OBD", "QNX", "SOS"};
/* G3a-02 / R2-05: a unit word right after a rendered value (it has its own). */
static const char *const unit_words[] = {
    "time", "times", "night", "nights", "trip", "trips", "day", "days", "request", "requests",
    "receipt", "receipts", "read", "reads", "poll", "polls", "visit", "visits", "uid", "am", "pm",
    /* R3-FIX (R3A-03): rate nouns */
    "week", "weeks", "hour", "hours", "minute", "minutes", "evening", "evenings", "morning",
    "mornings", "afternoon", "afternoons", "journey", "journeys", "drive", "drives", "period",
    "periods",
};

/* R3-FIX (R3A-03): four positional rules that guard a rendered value's own
 * slot. They do NOT by themselves stop meaning-changing words elsewhere in a
 * sentence (AUDIT-R3-r2 R3r2-01/02 found ~30 such sentences); that is the job
 * of the R4 value-clause grammar and the insight-wide rules G1-G5 below.
 *   V1 stand-alone: a value is its own token. Only start, space, tab or '('
 *      may come before it; only end, space, tab , ; : ) or a sentence-ending
 *      '.' may come after it. Closes -84, --84, 84-night, 84.84, un84.
 *      '-' is allowed only between two letters (no minus sign anywhere).
 *   V2 slots: the word right before a count or an hour must be a verb or a
 *      preposition from pre_ok; the word right after any value (before a
 *      , ) . ; or :) must be a connector from post_ok. Closes about/close to/some/only/just/a further/
 *      an exact/even 84 and 84 a/an/the/per/again. Unknown words fail closed.
 *   V3 no rates: from a value to the end of its sentence, no time or trip
 *      noun (time_words). Closes "84 ... in a night / the night / a given
 *      night / during the week".
 *   V4 one mention: each placeholder at most once per insight. Closes
 *      "84 ... and then 84", "added 84 to 84". */
static const char *const pre_ok[] = {
    "across", "after", "and", "are", "as", "at", "be", "been", "before", "between", "but", "by",
    "collected", "counted", "during", "for", "from", "gave", "got", "had", "has", "have", "in",
    "is", "logged", "made", "of", "on", "polled", "read", "reads", "received",
    "receives", "recorded", "records", "requested", "saw", "see", "seen", "sent", "sends", "show",
    "showed", "shows", "since", "the", "these", "those", "to", "took", "via", "was",
    "were", "while", "with",
};
static const char *const post_ok[] = {
    "across", "after", "and", "are", "as", "at", "before", "between", "but", "by", "during", "for",
    "from", "had", "has", "have", "in", "is", "on", "since", "so", "that", "then", "to",
    "via", "was", "were", "when", "which", "while", "with",
};
static const char *const time_words[] = {
    "time", "times", "night", "nights", "day", "days", "daytime", "overnight", "week", "weeks",
    "hour", "hours", "minute", "minutes", "evening", "evenings", "morning", "mornings",
    "afternoon", "afternoons", "trip", "trips", "journey", "journeys", "drive", "drives",
    "period", "periods",
};
#define NWORDS(a) (sizeof (a) / sizeof (a)[0])

static bool value_open_ok(const char *tpl, const char *p)
{
    return p == tpl || p[-1] == ' ' || p[-1] == '\t' || p[-1] == '(';
}

static bool value_close_ok(const char *q)
{
    if (*q == '.')
        return q[1] == '\0' || q[1] == ' ' || q[1] == '\t' || q[1] == ')';
    return *q == '\0' || *q == ' ' || *q == '\t' || *q == ',' || *q == ';' || *q == ':' || *q == ')';
}

static int cmp_word(const void *k, const void *e)
{
    return strcmp((const char *)k, *(const char *const *)e);
}

static bool in_vocab(const char *lower)
{
    return bsearch(lower, vocab, sizeof vocab / sizeof vocab[0], sizeof vocab[0], cmp_word) != NULL;
}

static bool word_in(const char *w, const char *const *list, size_t n)
{
    for (size_t i = 0; i < n; ++i)
        if (strcmp(w, list[i]) == 0)
            return true;
    return false;
}

/* Next token: letters, with an apostrophe allowed between letters (car's,
 * don't). Copies it as-is into w; returns its length in the template. */
static size_t next_token(const char *p, char *w, size_t cap)
{
    size_t n = 0;
    while (n + 1 < cap && (isalpha((unsigned char)p[n]) ||
                           (p[n] == '\'' && n > 0 && isalpha((unsigned char)p[n + 1])))) {
        w[n] = p[n];
        ++n;
    }
    w[n] = '\0';
    return n;
}

static void cite(char *cited, size_t cap, const char *fid)
{
    if (strstr(cited, fid) == NULL && strlen(cited) + 4 < cap)
        snprintf(cited + strlen(cited), cap - strlen(cited), "%s%s", cited[0] ? "," : "", fid);
}

/* ---------- R4 (AUDIT-R3-r2 R3r2-01): a positive grammar for value clauses ----------
 * V1-V4 above only guard the slot right around a value. R4 adds a positive
 * grammar: the insight is split into clauses at . ; : and every clause that
 * renders a value must match one fixed pattern taken from the fact it cites:
 *
 *   F1: [Between {start_h} and {end_h},] Telltale recorded COUNT1 for CLOUD [MODS]
 *       CLOUD: the cloud [service | provider | server | app]
 *       MODS (each at most once, any order, ONLY after {F1.count}):
 *            on {F1.nights} | between {F1.window_start_h} and {F1.window_end_h}
 *            | ( from receipt [#{F1.seq_from}] )
 *            | ( receipts [#{F1.seq_from}] to [#{F1.seq_to}] )
 *       (an hour window requires "on {F1.nights}", R3F-03)
 *   F2: SUBJECT2 (was seen on | was detected on) {F2.trips} [(across | on) {F2.days}]
 *   F3: SUBJECT3 [( {F3.uid} )] (made | sent) {F3.requests}
 *
 * COUNT1 is one of {F1.count}, {F1.count_live}, {F1.count_synthetic}; the
 * live/synthetic parts stand alone because F1's nights and receipt span
 * describe all of F1 (R4A-04, Codex R4-A02). F1 is receipt-level: a signed
 * receipt shows that Telltale recorded a cloud read, not that a reply was
 * delivered, so the cloud is never the subject (R4A-03, Codex R4-A03). Nothing
 * else may sit in a value clause, so negation, hedges, approximations,
 * subsets, ranges and comparisons cannot attach to a value. Insight-wide:
 *   G1 negation and hedging words are rejected anywhere (also in prose);
 *   G2 at most one F1 count quantity per insight (count/live/synthetic);
 *   G3 no time or trip noun anywhere in an insight with a value (no rates,
 *      even across sentences);
 *   G4 a sentence that says "cloud" may not render an F2 or F3 value;
 *   G5 hour windows run start_h -> end_h; receipt ranges run low -> high.
 * G6 no free prose: every clause that has a word must be a value clause, so
 * nothing outside these patterns can refer back to a value and change it
 * ("…; these were blocked").
 * R4 fix: the tokenizer must consume the whole template or the insight is
 * rejected (R4A-01); a clause may not be empty or punctuation only, except
 * after the final '.', and no more than 3 punctuation marks may run together
 * (R4A-06); an apostrophe outside a word is rejected (R4A-02); present-tense
 * action verbs are rejected (R4A-03).
 * The referee therefore verifies whole statements of the form above; an
 * interpretation the AI wants to add has no place in a verified insight. */
static const char *const hedge_words[] = {
    "not", "no", "nor", "never", "without", "none", "nothing", "nobody", "neither",
    "aren't", "can't", "couldn't", "didn't", "doesn't", "don't", "hasn't", "haven't", "isn't",
    "wasn't", "weren't", "won't", "wouldn't", "shouldn't",
    "might", "may", "could", "would", "should", "seem", "seems", "seemed", "appear", "appears",
    "appeared", "suggest", "suggests", "suggested", "if", "whether", "unless", "perhaps",
    "possibly", "probably", "maybe", "likely", "unlikely", "roughly", "nearly", "almost",
    "approximately", "about", "around",
};

enum gkind { G_WORD, G_VAL, G_CITE, G_PUNCT };
struct gtok {
    enum gkind kind;
    char w[24];                    /* G_WORD lower case; G_PUNCT in w[0] */
    const struct placeholder *ph;  /* G_VAL; G_CITE when it cites a placeholder */
    unsigned long long lit;        /* G_CITE literal receipt number */
};
enum { G_MAX = 320 };
enum g_err { G_OK, G_OVERFLOW, G_MALFORMED };

/* R4A-01 / Codex R4-A01: the tokenizer must consume the WHOLE template or the
 * insight is rejected (fail closed). It used to stop silently at G_MAX tokens,
 * so G2-G6 checked only a prefix. *err reports why it could not finish:
 * G_OVERFLOW (more than G_MAX tokens) or G_MALFORMED (an unclosed { or [#,
 * an unknown or over-long placeholder, an over-long word, or a character the
 * grammar has no token for). */
static int g_tokenize(const char *tpl, struct gtok *t, enum g_err *err)
{
    int n = 0;
    *err = G_OK;
    for (const char *p = tpl; *p != '\0';) {
        if (*p == ' ' || *p == '\t') {
            ++p;
            continue;
        }
        if (n == G_MAX) {
            *err = G_OVERFLOW;
            return n;
        }
        struct gtok *k = &t[n];
        memset(k, 0, sizeof *k);
        if (*p == '{') {
            const char *e = strchr(p, '}');
            char id[32];
            size_t l = e != NULL ? (size_t)(e - p - 1) : 0;
            if (e == NULL || l == 0 || l >= sizeof id) {
                *err = G_MALFORMED;
                return n;
            }
            memcpy(id, p + 1, l);
            id[l] = '\0';
            k->kind = G_VAL;
            if ((k->ph = find_placeholder(id)) == NULL) {
                *err = G_MALFORMED;
                return n;
            }
            ++n;
            p = e + 1;
        } else if (p[0] == '[' && p[1] == '#') {
            const char *e = strchr(p, ']');
            if (e == NULL) {
                *err = G_MALFORMED;
                return n;
            }
            k->kind = G_CITE;
            if (p[2] == '{' && e > p + 4 && e[-1] == '}') {
                char id[32];
                size_t l = (size_t)(e - p - 4);
                if (l >= sizeof id) {
                    *err = G_MALFORMED;
                    return n;
                }
                memcpy(id, p + 3, l);
                id[l] = '\0';
                if ((k->ph = find_placeholder(id)) == NULL) {
                    *err = G_MALFORMED;
                    return n;
                }
            } else {
                k->lit = strtoull(p + 2, NULL, 10);
            }
            ++n;
            p = e + 1;
        } else if (isalpha((unsigned char)*p)) {
            char w[48];
            size_t l = next_token(p, w, sizeof w);
            if (l >= sizeof k->w) { /* no allowed word is that long */
                *err = G_MALFORMED;
                return n;
            }
            for (size_t i = 0; i < l; ++i)
                k->w[i] = (char)tolower((unsigned char)w[i]);
            k->kind = G_WORD;
            ++n;
            p += l;
        } else if (strchr(".;:,()-'", *p) != NULL) {
            /* R4A-02 / R4-A04: an apostrophe that is not inside a word (car's)
             * is a token of its own, so scare quotes cannot hide from the
             * clause patterns (the renderer keeps it, so the grammar must see it). */
            k->kind = G_PUNCT;
            k->w[0] = *p;
            ++n;
            ++p;
        } else {
            *err = G_MALFORMED; /* referee() has rejected it too; never skip it silently */
            return n;
        }
    }
    return n;
}

static bool gw(const struct gtok *t, int end, int i, const char *w)
{
    return i < end && t[i].kind == G_WORD && strcmp(t[i].w, w) == 0;
}
static bool gp(const struct gtok *t, int end, int i, char c)
{
    return i < end && t[i].kind == G_PUNCT && t[i].w[0] == c;
}
static bool gv(const struct gtok *t, int end, int i, const char *name)
{
    return i < end && t[i].kind == G_VAL && strcmp(t[i].ph->name, name) == 0;
}
/* A citation of exactly this receipt placeholder (R4A-05: roles are bound). */
static bool gc(const struct gtok *t, int end, int i, const char *name)
{
    return i < end && t[i].kind == G_CITE && t[i].ph != NULL && strcmp(t[i].ph->name, name) == 0;
}
static bool g_is_count1(const struct placeholder *ph)
{
    return ph != NULL && (strcmp(ph->name, "F1.count") == 0 || strcmp(ph->name, "F1.count_live") == 0 ||
                          strcmp(ph->name, "F1.count_synthetic") == 0);
}

/* Matches one of the space-separated word phrases at i; longest wins.
 * Returns the index after it, or -1. */
static int g_phrase(const struct gtok *t, int end, int i, const char *const *alts, size_t na)
{
    int best = -1;
    for (size_t a = 0; a < na; ++a) {
        char buf[64];
        snprintf(buf, sizeof buf, "%s", alts[a]);
        int j = i;
        bool ok = true;
        for (char *save = NULL, *w = strtok_r(buf, " ", &save); w != NULL; w = strtok_r(NULL, " ", &save)) {
            if (!gw(t, end, j, w)) {
                ok = false;
                break;
            }
            ++j;
        }
        if (ok && j > best)
            best = j;
    }
    return best;
}

static uint64_t g_seq(const struct facts *f, const struct gtok *k)
{
    if (k->ph == NULL)
        return k->lit;
    return strcmp(k->ph->name, "F1.seq_to") == 0 ? f->f1_seq_to : f->f1_seq_from;
}

/* R4A-05: ( from receipt [#{F1.seq_from}] ) | ( receipts [#{F1.seq_from}] to [#{F1.seq_to}] ).
 * The span is F1's first and last receipt, never a single receipt standing
 * for the whole count. Returns the index after it, -1 if no citation is here,
 * -2 if it is a citation in the wrong role. */
static int g_citep(const struct gtok *t, int end, int i)
{
    if (!gp(t, end, i, '('))
        return -1;
    int j = i + 1;
    if (gw(t, end, j, "from") && gw(t, end, j + 1, "receipt") && j + 2 < end && t[j + 2].kind == G_CITE &&
        gp(t, end, j + 3, ')'))
        return gc(t, end, j + 2, "F1.seq_from") ? j + 4 : -2;
    if (gw(t, end, j, "receipts") && j + 1 < end && t[j + 1].kind == G_CITE && gw(t, end, j + 2, "to") &&
        j + 3 < end && t[j + 3].kind == G_CITE && gp(t, end, j + 4, ')'))
        return gc(t, end, j + 1, "F1.seq_from") && gc(t, end, j + 3, "F1.seq_to") ? j + 5 : -2;
    for (int m = j; m < end && !gp(t, end, m, ')'); ++m)
        if (t[m].kind == G_CITE)
            return -2;
    return -1;
}

static bool g_window(const struct gtok *t, int end, int i)
{
    return gw(t, end, i, "between") && gv(t, end, i + 1, "F1.window_start_h") && gw(t, end, i + 2, "and") &&
           gv(t, end, i + 3, "F1.window_end_h");
}

/* R4 fix (AUDIT-R4 R4A-03/04/05, Codex R4-A02/A03): F1 is a tally of signed
 * receipts that Telltale recorded for the cloud client. A receipt does not
 * prove that a read completed or that anything was delivered, so the only F1
 * form is receipt-level and past tense:
 *   [Between {start_h} and {end_h},] Telltale recorded COUNT for CLOUD [MODS]
 * MODS (nights, hour window, receipt span) describe the WHOLE of F1, so they
 * may follow {F1.count} only; {F1.count_live} / {F1.count_synthetic} stand
 * alone. *why gets a specific reason when the clause is close but wrong. */
static bool g_clause_f1(const struct gtok *t, int i, int end, const char **why)
{
    static const char *const subj[] = {"telltale recorded"};
    static const char *const cloud[] = {"the cloud", "the cloud service", "the cloud provider",
                                        "the cloud server", "the cloud app"};
    bool win = false, on = false, cite = false, mods = false;
    if (g_window(t, end, i) && gp(t, end, i + 4, ',')) {
        win = mods = true;
        i += 5;
    }
    int k = g_phrase(t, end, i, subj, NWORDS(subj));
    if (k < 0 || k >= end || t[k].kind != G_VAL || !g_is_count1(t[k].ph))
        return false;
    bool total = strcmp(t[k].ph->name, "F1.count") == 0;
    if (!gw(t, end, k + 1, "for") || (k = g_phrase(t, end, k + 2, cloud, NWORDS(cloud))) < 0)
        return false;
    while (k < end) {
        int m;
        if (!on && gw(t, end, k, "on") && gv(t, end, k + 1, "F1.nights")) {
            on = mods = true;
            k += 2;
        } else if (!win && g_window(t, end, k)) {
            win = mods = true;
            k += 4;
        } else if (!cite && (m = g_citep(t, end, k)) != -1) {
            if (m == -2) {
                *why = "receipt citation in the wrong role; start at [#{F1.seq_from}] (R4A-05)";
                return false;
            }
            cite = mods = true;
            k = m;
        } else {
            return false;
        }
    }
    if (mods && !total) {
        *why = "a live or synthetic count stands alone, no nights/hours/receipts (R4A-04)";
        return false;
    }
    /* R3F-03: a count with an hour window must also say on how many nights,
     * or "between midnight and 5 am, 84 receipts" reads as one night. */
    if (win && !on) {
        *why = "an hour window needs on {F1.nights} (R3F-03)";
        return false;
    }
    return true;
}

static bool g_clause_f2(const struct gtok *t, int i, int end)
{
    static const char *const subj[] = {"an unknown tag", "the unknown tag", "an unknown tracker",
                                       "the unknown tracker"};
    /* Codex R4-A04: "appeared on" removed (G1 rejects "appeared"). */
    static const char *const verb[] = {"was seen on", "was detected on"};
    int j;
    if (gv(t, end, i, "F2.tag")) {
        j = i + 1;
    } else {
        if ((j = g_phrase(t, end, i, subj, NWORDS(subj))) < 0)
            return false;
        if (gp(t, end, j, '(') && gv(t, end, j + 1, "F2.tag") && gp(t, end, j + 2, ')'))
            j += 3;
    }
    if ((j = g_phrase(t, end, j, verb, NWORDS(verb))) < 0 || !gv(t, end, j, "F2.trips"))
        return false;
    j += 1;
    if ((gw(t, end, j, "across") || gw(t, end, j, "on")) && gv(t, end, j + 1, "F2.days"))
        j += 2;
    return j == end;
}

static bool g_clause_f3(const struct gtok *t, int i, int end)
{
    static const char *const subj[] = {"an unknown device", "the unknown device", "an unknown dongle",
                                       "the unknown dongle"};
    static const char *const verb[] = {"made", "sent"};
    int j;
    if (gv(t, end, i, "F3.device"))
        j = i + 1;
    else if ((j = g_phrase(t, end, i, subj, NWORDS(subj))) < 0)
        return false;
    if (gp(t, end, j, '(') && gv(t, end, j + 1, "F3.uid") && gp(t, end, j + 2, ')'))
        j += 3;
    if ((j = g_phrase(t, end, j, verb, NWORDS(verb))) < 0 || !gv(t, end, j, "F3.requests"))
        return false;
    return j + 1 == end;
}

/* R4A-03: verified insights are past tense; a present-tense action claims the
 * client is still doing it now. */
static const char *const present_words[] = {
    "reads", "receives", "collects", "records", "requests", "sends", "shares", "tracks", "polls",
};

/* Adds R4 reasons for AI text (internal rules text is QNX's own). */
static int g_check(const struct facts *f, const char *tpl, char reasons[][96], int nr, int max_reasons)
{
#define GREASON(...) do { if (nr < max_reasons) snprintf(reasons[nr++], 96, __VA_ARGS__); } while (0)
    static struct gtok t[G_MAX];
    enum g_err err;
    int n = g_tokenize(tpl, t, &err);
    if (err != G_OK) { /* R4A-01: fail closed, the whole insight is rejected */
        if (err == G_OVERFLOW)
            GREASON("insight too long for the grammar (more than %d tokens, R4A-01)", G_MAX);
        else
            GREASON("insight could not be parsed to the end by the grammar (R4A-01)");
        return nr;
    }
    bool any_value = false;
    int count1 = 0, run = 0;
    bool quote = false, tense = false, long_run = false;
    for (int i = 0; i < n; ++i) {
        if (t[i].kind == G_CITE || (t[i].kind == G_VAL && t[i].ph->kind != PH_STR))
            any_value = true;
        if (t[i].kind == G_VAL && g_is_count1(t[i].ph))
            ++count1;
        if (!quote && gp(t, n, i, '\'')) {
            GREASON("quote mark outside a word is not allowed (scare quotes, R4A-02)");
            quote = true;
        }
        if (!tense && t[i].kind == G_WORD && word_in(t[i].w, present_words, NWORDS(present_words))) {
            GREASON("present-tense '%.20s' is not allowed; verified insights are past tense (R4A-03)", t[i].w);
            tense = true;
        }
        run = t[i].kind == G_PUNCT ? run + 1 : 0;
        if (!long_run && run > 3) { /* R4A-06: ")." is the longest run the patterns need */
            GREASON("more than 3 punctuation marks in a row (R4A-06)");
            long_run = true;
        }
    }
    if (count1 > 1) /* G2 */
        GREASON("only one of {F1.count}/{F1.count_live}/{F1.count_synthetic} per insight (G2)");
    for (int i = 0; any_value && i < n; ++i) /* G3: whole insight */
        if (t[i].kind == G_WORD && word_in(t[i].w, time_words, NWORDS(time_words))) {
            GREASON("time word '%.20s' in an insight with a rendered value (no rates, G3)", t[i].w);
            break;
        }
    for (int i = 0; i < n; ++i) { /* G5 */
        if (gw(t, n, i, "between") && i + 3 < n && t[i + 1].kind == G_VAL && t[i + 1].ph->kind == PH_HOUR &&
            t[i + 3].kind == G_VAL && t[i + 3].ph->kind == PH_HOUR && !g_window(t, n, i))
            GREASON("hour window must run {F1.window_start_h} to {F1.window_end_h} (G5)");
        if (t[i].kind == G_CITE && gw(t, n, i + 1, "to") && i + 2 < n && t[i + 2].kind == G_CITE &&
            g_seq(f, &t[i]) >= g_seq(f, &t[i + 2]))
            GREASON("receipt range must run from the lower to the higher receipt (G5)");
    }
    /* G4: sentences (split at '.') */
    for (int s0 = 0; s0 < n;) {
        int s1 = s0;
        while (s1 < n && !gp(t, n, s1, '.'))
            ++s1;
        bool cloud = false, other = false;
        for (int i = s0; i < s1; ++i) {
            cloud = cloud || gw(t, n, i, "cloud");
            other = other || (t[i].kind == G_VAL && (t[i].ph->name[1] == '2' || t[i].ph->name[1] == '3'));
        }
        if (cloud && other)
            GREASON("an F2/F3 value may not share a sentence with 'cloud' (G4)");
        s0 = s1 + 1;
    }
    /* Value clauses (split at . ; :) must match the grammar. */
    int clause = 0;
    bool empty_reported = false;
    for (int c0 = 0; c0 < n;) {
        int c1 = c0;
        while (c1 < n && !gp(t, n, c1, '.') && !gp(t, n, c1, ';') && !gp(t, n, c1, ':'))
            ++c1;
        ++clause;
        bool has_value = false, has_word = false;
        for (int i = c0; i < c1; ++i) {
            has_value = has_value || t[i].kind == G_VAL || t[i].kind == G_CITE;
            has_word = has_word || t[i].kind == G_WORD;
        }
        const char *why = NULL;
        if (has_value && !g_clause_f1(t, c0, c1, &why) && !g_clause_f2(t, c0, c1) && !g_clause_f3(t, c0, c1)) {
            if (why != NULL)
                GREASON("clause %d: %s", clause, why);
            else
                GREASON("clause %d does not match an allowed value pattern (subject verb value window citation)",
                        clause);
        } else if (!has_value && has_word) { /* G6 */
            GREASON("clause %d has no value: free prose is not allowed in an insight (G6)", clause);
        } else if (!has_value && !empty_reported) { /* R4A-06: only the final '.' may end an empty clause */
            GREASON("clause %d is empty or punctuation only (R4A-06)", clause);
            empty_reported = true;
        }
        c0 = c1 + 1;
    }
#undef GREASON
    return nr;
}

/* Renders the template into out. Returns the number of reasons added.
 * internal: QNX's own rules text (may say "Rule-based summary"). */
static int referee(const struct facts *f, const char *tpl, char *out, size_t cap,
                   char reasons[][96], int max_reasons, char *cited, size_t cited_cap, bool internal)
{
    int nr = 0;
    size_t o = 0;
    cited[0] = '\0';
#define REASON(...) do { if (nr < max_reasons) snprintf(reasons[nr++], 96, __VA_ARGS__); } while (0)
    if (!f->chain_ok)
        REASON("signed ledger fails verification at entry %" PRIu64, f->chain_entries);
    /* R2-04: the "Rule-based" label check runs on letters only, lower case,
     * so "Rule  based", "Rulebased", "Rules-based" are all caught. ("rule" is
     * also outside the vocabulary, so the allow-list fails them anyway.) */
    char norm[TEXT_MAX + 1];
    size_t nl = 0;
    for (const char *q = tpl; *q != '\0' && nl + 1 < sizeof norm; ++q)
        if (isalpha((unsigned char)*q))
            norm[nl++] = (char)tolower((unsigned char)*q);
    norm[nl] = '\0';
    if (!internal && (strstr(norm, "rulebased") || strstr(norm, "rulesbased")))
        REASON("only QNX writes 'Rule-based' text");
    bool after_value = false;    /* the previous token was a rendered number */
    bool sentence_start = true;  /* capitals are allowed only here */
    bool non_ascii_reported = false;
    bool symbol_reported = false;
    bool post_slot = false;      /* V2: the next word directly follows a value */
    bool value_in_sentence = false; /* V3 */
    char last_word[48] = "";     /* V2: the word before a value ("" = none) */
    const struct placeholder *used[16]; /* V4 */
    size_t nused = 0;
    for (const char *p = tpl; *p != '\0';) {
        if (o + 48 >= cap) {
            REASON("insight too long");
            break;
        }
        if (*p == '{') {
            const char *e = strchr(p, '}');
            char id[32];
            size_t idl = e == NULL ? 0 : (size_t)(e - p - 1);
            if (e == NULL || idl == 0 || idl >= sizeof id) {
                REASON("malformed placeholder");
                break;
            }
            memcpy(id, p + 1, idl);
            id[idl] = '\0';
            const struct placeholder *ph = find_placeholder(id);
            char val[64];
            if (!value_open_ok(tpl, p) || !value_close_ok(e + 1))
                REASON("value {%.20s} must stand alone (no sign, hyphen or letter touching it)", id);
            if (ph == NULL || !fact_render(f, ph, val, sizeof val)) {
                REASON("unknown fact id %.40s", id);
            } else {
                bool numeric = ph->kind != PH_STR;
                bool twice = false;
                for (size_t i = 0; i < nused; ++i)
                    twice = twice || used[i] == ph;
                if (twice)
                    REASON("{%.30s} is used twice (one value, one mention)", id);
                else if (nused < sizeof used / sizeof used[0])
                    used[nused++] = ph;
                if (!internal && (ph->kind == PH_COUNT || ph->kind == PH_HOUR) && last_word[0] != '\0' &&
                    !word_in(last_word, pre_ok, NWORDS(pre_ok)))
                    REASON("word '%.30s' may not come right before a rendered value", last_word[0] == 1 ? "(a value)" : last_word);
                o += (size_t)snprintf(out + o, cap - o, "%s", val);
                char fid[3] = {id[0], id[1], '\0'};
                cite(cited, cited_cap, fid);
                /* G3a-02: no unit may follow ANY rendered number (count, receipt, uid). */
                after_value = numeric; /* R2-05: hours too */
                post_slot = numeric;
                value_in_sentence = value_in_sentence || numeric;
                if (numeric) {
                    last_word[0] = 1; /* "a value": a second value right after fails V2 */
                    last_word[1] = '\0';
                }
                sentence_start = false;
            }
            p = e + 1;
            continue;
        }
        if (p[0] == '[' && p[1] == '#') {
            /* [#123] or [#{F1.seq_from}]: only receipt-id fields may be cited. */
            char *end;
            unsigned long long seq = 0;
            const char *close;
            if (p[2] == '{') {
                const char *e = strchr(p + 3, '}');
                char id[32];
                size_t idl = e == NULL ? 0 : (size_t)(e - (p + 3));
                if (e == NULL || idl == 0 || idl >= sizeof id || e[1] != ']') {
                    REASON("malformed receipt citation");
                    break;
                }
                memcpy(id, p + 3, idl);
                id[idl] = '\0';
                const struct placeholder *ph = find_placeholder(id);
                uint64_t u;
                const char *str;
                for (size_t i = 0; ph != NULL && i < nused; ++i)
                    if (used[i] == ph) {
                        REASON("{%.30s} is used twice (one value, one mention)", id);
                        break;
                    }
                if (ph != NULL && nused < sizeof used / sizeof used[0])
                    used[nused++] = ph;
                if (ph == NULL || ph->kind != PH_SEQ || !fact_raw(f, id, &u, &str)) {
                    REASON("%.40s is not a receipt field", id);
                    p = e + 2;
                    continue;
                }
                seq = u;
                close = e + 1;
            } else {
                /* R3F-05/06 (Codex-1): a literal number inside the F1 range need not
                 * be an F1 receipt, and strtoull accepts "+12"/" 12". AI text may cite
                 * only [#{F1.seq_from}] / [#{F1.seq_to}], which ARE F1 receipts. */
                if (!internal)
                    REASON("literal receipt numbers are not allowed; cite [#{F1.seq_from}] or [#{F1.seq_to}]");
                seq = strtoull(p + 2, &end, 10);
                if (end == p + 2 || *end != ']' || !isdigit((unsigned char)p[2])) {
                    REASON("malformed receipt citation");
                    break;
                }
                close = end;
            }
            if (!value_open_ok(tpl, p) || !value_close_ok(close + 1))
                REASON("receipt citation must stand alone (no sign, hyphen, decimal or letter touching it)");
            bool in_range = f->f1 && seq >= f->f1_seq_from && seq <= f->f1_seq_to;
            if (!f->chain_ok || seq >= f->chain_entries || !in_range) {
                REASON("receipt #%llu is not in a fact's range of the verified chain", seq);
            } else {
                o += (size_t)snprintf(out + o, cap - o, "#%llu", seq);
                cite(cited, cited_cap, "F1");
            }
            after_value = true; /* R2-05: "#105 times" is a wrong slot too */
            post_slot = true;
            value_in_sentence = true;
            last_word[0] = 1;
            last_word[1] = '\0';
            sentence_start = false;
            p = close + 1;
            continue;
        }
        if (isdigit((unsigned char)*p)) {
            char num[24];
            size_t k = 0;
            while (isdigit((unsigned char)p[k]) && k + 1 < sizeof num) {
                num[k] = p[k];
                ++k;
            }
            num[k] = '\0';
            REASON("number '%s' is not from a fact (use a placeholder)", num);
            p += k;
            continue;
        }
        if (*p == '%') {
            REASON("number word '%%' is not from a fact (use a placeholder)");
            ++p;
            continue;
        }
        /* R2-01: ASCII only - Unicode digits (٤٧, ４７, ²), smart punctuation
         * and homoglyphs never reach a reader as "verified". */
        unsigned char ch = (unsigned char)*p;
        if (ch >= 0x80 || (ch < 0x20 && ch != ' ' && ch != '\t')) {
            if (!non_ascii_reported)
                REASON("non-ASCII or control byte 0x%02x is not allowed (ASCII only)", ch);
            non_ascii_reported = true;
            ++p;
            continue;
        }
        /* R3-01: punctuation/symbol allow-list. Only space, tab, and . , ; : ' ( ) -
         * are allowed outside placeholders and citations. Reject everything else
         * (< > ~ + * = / \ $ & ^ | @ _ ` and bare # [ ]). */
        if (!isalpha(ch) && !isdigit(ch) && ch != ' ' && ch != '\t' &&
            ch != '.' && ch != ',' && ch != ';' && ch != ':' &&
            ch != '\'' && ch != '(' && ch != ')' && ch != '-') {
            if (!symbol_reported) /* R3A-08: the symbol itself, once per insight */
                REASON("symbol '%c' is not allowed (punctuation allow-list)", ch);
            symbol_reported = true;
            ++p;
            continue;
        }
        /* V1 (R3A-03): '-' only joins two letters (late-night); never a sign. */
        if (ch == '-' && !(p > tpl && isalpha((unsigned char)p[-1]) && isalpha((unsigned char)p[1]))) {
            REASON("'-' is allowed only between two letters (no minus sign)");
            ++p;
            continue;
        }
        if (isalpha(ch)) {
            char w[48], lw[48];
            size_t wl = next_token(p, w, sizeof w);
            size_t upper = 0;
            for (size_t i = 0; i < wl; ++i) {
                lw[i] = (char)tolower((unsigned char)w[i]);
                upper += isupper((unsigned char)w[i]) != 0;
            }
            lw[wl] = '\0';
            if (!internal) {
                bool capitalised = upper == 1 && isupper((unsigned char)w[0]);
                bool unit = after_value && word_in(lw, unit_words, NWORDS(unit_words));
                if (post_slot && !unit && !word_in(lw, post_ok, NWORDS(post_ok)))
                    REASON("word '%.30s' may not come right after a rendered value", lw);
                if (unit)
                    REASON("unit '%.30s' after a rendered value (placeholders include their unit)", lw);
                else if (value_in_sentence && word_in(lw, time_words, NWORDS(time_words)))
                    REASON("time word '%.30s' in a sentence with a rendered value (no rates)", lw);
                else if (wl == 1 && !(lw[0] == 'a' && (upper == 0 || sentence_start || after_value)))
                    REASON("single letter '%.30s' is not allowed", w);
                else if (upper >= 2 && upper == wl) {
                    if (!word_in(w, acronyms, sizeof acronyms / sizeof acronyms[0]))
                        REASON("uppercase token '%.30s' is not allowed (e.g. Roman numerals)", w);
                } else if (upper > 0 && !(capitalised && (sentence_start || strcmp(w, "Telltale") == 0))) {
                    /* R4 fix: "Telltale" (the product, subject of the F1 form) is a
                     * proper noun, so it may be capitalised after a window too. */
                    REASON("%s '%.30s' is not allowed here", capitalised ? "capitalised word" : "mixed-case token", w);
                } else if (!in_vocab(lw)) {
                    REASON("word '%.30s' is not in the allowed vocabulary", lw);
                }
                if (word_in(lw, hedge_words, NWORDS(hedge_words))) /* R4 G1 */
                    REASON("negation or hedging word '%.30s' is not allowed (G1)", lw);
            }
            memcpy(out + o, p, wl);
            o += wl;
            p += wl;
            /* R3-01: keep after_value true across "a", "an", "per" so
             * "72 signed receipts a night" / "72 signed receipts per night" are rejected. */
            if (!(wl <= 3 && (strcmp(lw, "a") == 0 || strcmp(lw, "an") == 0 || strcmp(lw, "per") == 0 ||
                              strcmp(lw, "the") == 0)))
                after_value = false;
            post_slot = false;
            snprintf(last_word, sizeof last_word, "%s", lw);
            sentence_start = false;
            continue;
        }
        if (*p == '.' || *p == '!' || *p == '?') {
            sentence_start = true;
            value_in_sentence = false;
        }
        if (*p == '.' || *p == ';' || *p == ':') {
            post_slot = false;    /* V2 slots end with the clause */
            last_word[0] = '\0';
        }
        if (*p == ',' || *p == ')' || *p == '(') /* R4: '(' too; the value-clause grammar governs what follows */
            post_slot = false;    /* ...and the slot after a value ends with its phrase
                                   * (units and time words are still caught: after_value, V3) */
        /* R2-05 / R3-01: punctuation between a value and a unit does not hide it.
         * Only allowed punctuation (space, tab, . , ; : ' ( ) -) preserves after_value. */
        /* R4: '(' opens a new phrase ("(receipts [#a] to [#b])"); "84 (a night)"
         * is still caught by V2 (post slot) and G3 (time words, whole insight). */
        if (*p != ' ' && *p != '\t' && *p != '.' && *p != ',' && *p != ';' && *p != ':' &&
            *p != '\'' && *p != ')')
            after_value = false;
        out[o++] = *p++;
    }
    out[o] = '\0';
    if (nr == 0 && cited[0] == '\0')
        REASON("insight cites no fact");
    if (!internal)
        nr = g_check(f, tpl, reasons, nr, max_reasons); /* R4 */
#undef REASON
    return nr;
}

/* G3a-12: rejections are coalesced - at most one refusal event (with a
 * count) and one log line per second, however fast a client posts. */
static void emit_refusal(const char *source, const char *first_reason)
{
    static int64_t last_ms = -1;
    static unsigned pending;
    int64_t now = tt_ms(CLOCK_REALTIME);
    ++pending;
    if (now < 0 || (last_ms >= 0 && now - last_ms < 1000))
        return;
    fprintf(stderr, "tt_detect: REJECTED %u %s insight(s); latest: %s\n", pending, source, first_reason);
    tt_event(events_fd, "{\"type\":\"refusal\",\"client\":\"%s\",\"reason\":\"insight-rejected\","
             "\"count\":%u,\"ts_ms\":%" PRId64 "}", strcmp(source, "rules") == 0 ? "rules" : "ai",
             pending, now);
    last_ms = now;
    pending = 0;
}

/* G3a-03/07: labels and provenance from the cited facts. */
/* R3F-07 (Codex-1): the signature holds every field /api/facts shows for each
 * cited fact (Codex R4-A05: F1 now also its first/last receipt timestamps;
 * the fixed 0-5 window is a constant) plus the chain verification result, so
 * a changed status/tag/device/breakdown/receipt span or a failed chain marks
 * the insight stale. It does not include chain_head: an append that leaves
 * the cited facts unchanged keeps the insight current. Truncation makes it
 * fail closed (always stale). */
static void fact_sig(const struct facts *f, const char *cited, char *out, size_t cap)
{
    int n = snprintf(out, cap, "chain:%d;", f->chain_ok ? 1 : 0);
    if (n >= 0 && (size_t)n < cap && strstr(cited, "F1"))
        n += snprintf(out + n, cap - (size_t)n, "F1:%d:%" PRIu64 "/%" PRIu64 "/%" PRIu64 "/%" PRIu64 "/%" PRIu64
                      "-%" PRIu64 "/%d%d/%" PRId64 "-%" PRId64 ";", f->f1, f->f1_count, f->f1_count_live,
                      f->f1_count_synthetic, f->f1_nights, f->f1_seq_from, f->f1_seq_to, f->f1_synthetic,
                      f->f1_mixed, f->f1_first_ts, f->f1_last_ts);
    if (n >= 0 && (size_t)n < cap && strstr(cited, "F2"))
        n += snprintf(out + n, cap - (size_t)n, "F2:%d:%s/%" PRIu64 "/%" PRIu64 ";", f->f2, f->f2_tag,
                      f->f2_trips, f->f2_days);
    if (n >= 0 && (size_t)n < cap && strstr(cited, "F3"))
        n += snprintf(out + n, cap - (size_t)n, "F3:%d:%s/%" PRIu64 "/%" PRIu64 "/%s;", f->f3, f->f3_device,
                      f->f3_uid, f->f3_requests, f->f3_status);
    if (n < 0 || (size_t)n >= cap)
        snprintf(out, cap, "!truncated");
}

static void label_insight(struct insight *in, const struct facts *f)
{
    bool f1 = strstr(in->facts, "F1") != NULL;
    bool dev = strstr(in->facts, "F2") != NULL || strstr(in->facts, "F3") != NULL;
    in->synthetic = f1 && f->f1_synthetic;
    snprintf(in->evidence, sizeof in->evidence, "%s",
             f1 && dev ? "mixed" : f1 ? "signed-receipts" : "simulator-counter");
    in->chain_head = f->chain_entries;
    in->receipts[0] = '\0';
    if (f1 && f->f1)
        snprintf(in->receipts, sizeof in->receipts, "#%" PRIu64 "-#%" PRIu64, f->f1_seq_from, f->f1_seq_to);
    fact_sig(f, in->facts, in->sig, sizeof in->sig);
}

static void emit_insight(const struct insight *in)
{
    /* G3a-10: the SSE event is a refetch trigger; the full text comes from
     * GET /api/insights (tt_detect's kernel-gated resmgr). Must match
     * insight.schema.json: id, source, facts, text, ts_ms, synthetic, evidence,
     * chain_head, receipts, stale. */
    char esc[TEXT_MAX * 2];
    json_escape(esc, 240, in->text); /* keeps the event line under tt_event's 512 B */
    tt_event(events_fd, "{\"type\":\"insight\",\"id\":\"%s\",\"source\":\"%s\",\"facts\":\"%s\","
             "\"synthetic\":%s,\"evidence\":\"%s\",\"text\":\"%s\",\"ts_ms\":%" PRId64
             ",\"chain_head\":%" PRIu64 ",\"receipts\":\"%s\",\"stale\":%s}",
             in->id, in->source, in->facts,
             in->synthetic ? "true" : "false", in->evidence, esc, in->ts_ms,
             in->chain_head, in->receipts, in->stale ? "true" : "false");
}

static void refresh_facts(void)
{
    struct facts f;
    memset(&f, 0, sizeof f); /* zero padding too: changes are detected by memcmp */
    scan_ledger(&f);
    scan_devices(&f);
    cur = f;
    bool changed = memcmp(&cur, &last_emitted, sizeof cur) != 0;
    if (!changed)
        return;
    last_emitted = cur;
    int64_t now = tt_ms(CLOCK_REALTIME);
    if (cur.f1)
        tt_event(events_fd, "{\"type\":\"fact\",\"id\":\"F1\",\"count\":%" PRIu64 ",\"nights\":%" PRIu64
                 ",\"seq_from\":%" PRIu64 ",\"seq_to\":%" PRIu64 ",\"ts_ms\":%" PRId64 "}",
                 cur.f1_count, cur.f1_nights, cur.f1_seq_from, cur.f1_seq_to, now);
    if (cur.f2)
        tt_event(events_fd, "{\"type\":\"fact\",\"id\":\"F2\",\"trips\":%" PRIu64 ",\"days\":%" PRIu64
                 ",\"ts_ms\":%" PRId64 "}", cur.f2_trips, cur.f2_days, now);
    if (cur.f3)
        tt_event(events_fd, "{\"type\":\"fact\",\"id\":\"F3\",\"requests\":%" PRIu64 ",\"ts_ms\":%" PRId64 "}",
                 cur.f3_requests, now);

    /* Rules fallback: the same facts, rule-worded, through the same referee. */
    /* G3a-02/03: units come from the placeholders; synthetic data says so. */
    /* Q-DQ: capital sentence start after the prefix; counts pluralise in
     * fact_render ("1 night"); a single receipt reads "receipt #N". */
    char r1[400];
    snprintf(r1, sizeof r1,
             /* R3r2-05: no "under"; the sentence after the prefix is itself
              * in the AI grammar's F1 pattern (R4; receipt-level since the
              * R4 fix, Codex R4-A03: a receipt is not proof of a delivered read). */
             "Rule-based summary%s: Telltale recorded {F1.count} for the cloud service on {F1.nights} "
             "between {F1.window_start_h} and {F1.window_end_h} (%s).",
             cur.f1_mixed ? " (synthetic demo week, plus {F1.count_live} from this car)"
             : cur.f1_synthetic ? " (synthetic demo week)" : "",
             cur.f1_seq_from == cur.f1_seq_to ? "receipt [#{F1.seq_from}]"
                                              : "receipts [#{F1.seq_from}] to [#{F1.seq_to}]");
    const char *const tpl[3] = {
        r1,
        "Rule-based summary (from the simulated Bluetooth scanner's counter, not a signed receipt): "
        "An unknown tag ({F2.tag}) was seen on {F2.trips} over {F2.days}.",
        "Rule-based summary (from the simulated OBD gateway's counter, not a signed receipt): An "
        "unknown device ({F3.uid}) made {F3.requests}; status: {F3.status}."
    };
    const bool present[3] = {cur.f1, cur.f2, cur.f3};
    for (int i = 0; i < 3; ++i) {
        rules_insights[i].used = false;
        if (!present[i])
            continue;
        char reasons[4][96], cited[32];
        struct insight *in = &rules_insights[i];
        if (referee(&cur, tpl[i], in->text, sizeof in->text, reasons, 4, cited, sizeof cited, true) != 0) {
            fprintf(stderr, "tt_detect: rules insight %d rejected: %s\n", i + 1, reasons[0]);
            continue;
        }
        in->used = true;
        snprintf(in->id, sizeof in->id, "R%d", i + 1);
        snprintf(in->source, sizeof in->source, "rules");
        snprintf(in->facts, sizeof in->facts, "%s", cited);
        in->ts_ms = now;
        label_insight(in, &cur);
    }
}

static int insight_json(const struct insight *in, char *out, size_t cap)
{
    char esc[TEXT_MAX * 2];
    json_escape(esc, sizeof esc, in->text);
    /* G3a-07: stale when a cited fact has changed since the insight was checked. */
    char now_sig[320];
    fact_sig(&cur, in->facts, now_sig, sizeof now_sig);
    bool stale = strcmp(now_sig, in->sig) != 0 || strcmp(in->sig, "!truncated") == 0;
    /* "verified" states the referee's scope honestly: it checks every number
     * and receipt against facts and the signed chain, not interpretations. */
    return snprintf(out, cap, "{\"id\":\"%s\",\"source\":\"%s\",\"facts\":\"%s\",\"text\":\"%s\","
                    "\"verified\":\"numbers-and-receipts\",\"synthetic\":%s,\"evidence\":\"%s\","
                    "\"chain_head\":%" PRIu64 ",\"receipts\":\"%s\",\"stale\":%s,\"ts_ms\":%" PRId64 "}\n",
                    in->id, in->source, in->facts, esc, in->synthetic ? "true" : "false", in->evidence,
                    in->chain_head, in->receipts, stale ? "true" : "false", in->ts_ms);
}

/* Parses "source=ai|rules\n<template>", referees it, records and answers. */
static void verify_insight(struct detect_ocb *ocb, char *msg)
{
    /* D-AI-03: writers may only submit source=ai; rules text is produced by
     * QNX itself (refresh_facts), never accepted from a writer. */
    const char *source = strncmp(msg, "source=ai\n", 10) == 0 ? "ai" : NULL;
    char reasons[6][96], cited[32];
    char rendered[TEXT_MAX + 1];
    int nr;
    if (source == NULL) {
        nr = 1;
        snprintf(reasons[0], 96, strncmp(msg, "source=rules\n", 13) == 0
                     ? "source=rules is produced only by QNX; writers may submit source=ai"
                     : "missing source=ai line");
    } else {
        refresh_facts();
        nr = referee(&cur, msg + 10, rendered, sizeof rendered, reasons, 6, cited, sizeof cited, false);
    }
    int n;
    if (nr > 0) {
        n = snprintf(ocb->verdict, sizeof ocb->verdict, "{\"accepted\":false,\"reasons\":[");
        for (int i = 0; i < nr && n > 0 && (size_t)n < sizeof ocb->verdict; ++i) {
            char esc[200];
            json_escape(esc, sizeof esc, reasons[i]);
            n += snprintf(ocb->verdict + n, sizeof ocb->verdict - (size_t)n, "%s\"%s\"", i ? "," : "", esc);
        }
        if (n > 0 && (size_t)n < sizeof ocb->verdict)
            n += snprintf(ocb->verdict + n, sizeof ocb->verdict - (size_t)n, "]}\n");
        emit_refusal(source ? source : "ai", reasons[0]);
    } else {
        struct insight *in = &ai_insights[ai_next % AI_MAX];
        ++ai_next;
        *in = (struct insight){.used = true, .ts_ms = tt_ms(CLOCK_REALTIME)};
        snprintf(in->id, sizeof in->id, "I%u", ++insight_counter);
        snprintf(in->source, sizeof in->source, "%s", source);
        snprintf(in->facts, sizeof in->facts, "%s", cited);
        snprintf(in->text, sizeof in->text, "%s", rendered);
        label_insight(in, &cur);
        char body[VERDICT_CAP - 32];
        int bn = insight_json(in, body, sizeof body);
        n = snprintf(ocb->verdict, sizeof ocb->verdict, "{\"accepted\":true,\"insight\":%.*s}\n",
                     bn > 0 ? bn - 1 : 0, body); /* drop insight_json's newline */
        fprintf(stderr, "tt_detect: accepted %s insight %s (facts %s)\n", in->source, in->id, in->facts);
        emit_insight(in);
    }
    ocb->verdict_len = n > 0 && (size_t)n < sizeof ocb->verdict ? (size_t)n : 0;
}

/* ---------- resource manager ---------- */

static struct detect_ocb *alloc_ocb(resmgr_context_t *ctp, iofunc_attr_t *attr)
{
    (void)ctp;
    (void)attr;
    return calloc(1, sizeof(struct detect_ocb));
}

static void free_ocb(struct detect_ocb *ocb)
{
    free(ocb->out);
    free(ocb);
}

static int client_uid(resmgr_context_t *ctp, uid_t *uid)
{
    struct _client_info info;
    if (ConnectClientInfo(ctp->info.scoid, &info, 0) == -1)
        return errno;
    *uid = info.cred.euid;
    return EOK;
}

static int open_detect(resmgr_context_t *ctp, io_open_t *msg, RESMGR_HANDLE_T *handle, void *extra)
{
    uid_t uid = (uid_t)-1; /* fail closed: never a driver uid */
    int status = client_uid(ctp, &uid);
    if (status != EOK)
        return status;
    if (!tt_driver(uid))   /* kernel-verified: only the driver UI (200) or root */
        return EACCES;
    return iofunc_open_default(ctp, msg, handle, extra);
}

static int read_detect(resmgr_context_t *ctp, io_read_t *msg, struct detect_ocb *ocb)
{
    uid_t uid = (uid_t)-1; /* fail closed: never a driver uid */
    int status = client_uid(ctp, &uid);
    if (status != EOK)
        return status;
    if (!tt_driver(uid))
        return EACCES;
    if ((status = iofunc_read_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL)) != EOK)
        return status;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE)
        return ENOSYS;

    const char *src;
    size_t len;
    if (ocb->base.attr == &verify_attr) {
        src = ocb->verdict;
        len = ocb->verdict_len;
    } else {
        if (ocb->base.offset == 0) {
            if (ocb->out == NULL && (ocb->out = malloc(OUT_CAP)) == NULL)
                return ENOMEM;
            refresh_facts();
            int n = 0;
            if (ocb->base.attr == &facts_attr) {
                n = facts_json(&cur, ocb->out, OUT_CAP);
            } else {
                for (int i = 0; i < 3 && n >= 0; ++i)
                    if (rules_insights[i].used) {
                        int k = insight_json(&rules_insights[i], ocb->out + n, OUT_CAP - (size_t)n);
                        n = k < 0 || (size_t)k >= OUT_CAP - (size_t)n ? -1 : n + k;
                    }
                for (unsigned i = 0; i < AI_MAX && n >= 0; ++i) {
                    const struct insight *in = &ai_insights[(ai_next + i) % AI_MAX];
                    if (!in->used)
                        continue;
                    int k = insight_json(in, ocb->out + n, OUT_CAP - (size_t)n);
                    n = k < 0 || (size_t)k >= OUT_CAP - (size_t)n ? -1 : n + k;
                }
            }
            if (n < 0)
                return EOVERFLOW;
            ocb->out_len = (size_t)n;
        }
        src = ocb->out;
        len = ocb->out == NULL ? 0 : ocb->out_len;
    }
    size_t off = ocb->base.offset < 0 ? 0 : (size_t)ocb->base.offset;
    size_t want = _IO_READ_GET_NBYTES(msg);
    size_t avail = off < len ? len - off : 0;
    size_t nb = want < avail ? want : avail;
    if (MsgReply(ctp->rcvid, (long)nb, src + off, nb) == -1) {
        if (errno != ESRCH)
            perror("tt_detect: reply");
    } else {
        ocb->base.offset += (off_t)nb;
    }
    return _RESMGR_NOREPLY;
}

static int write_detect(resmgr_context_t *ctp, io_write_t *msg, struct detect_ocb *ocb)
{
    if (ocb->base.attr != &verify_attr)
        return EBADF;
    uid_t uid = (uid_t)-1; /* fail closed: never a driver uid */
    int status = client_uid(ctp, &uid);
    if (status != EOK)
        return status;
    if (!tt_driver(uid))
        return EACCES;
    if ((status = iofunc_write_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL)) != EOK)
        return status;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE)
        return ENOSYS;
    size_t nbytes = _IO_WRITE_GET_NBYTES(msg);
    char buf[TEXT_MAX + 32];
    if (nbytes == 0 || nbytes >= sizeof buf)
        return EMSGSIZE;
    ssize_t n = resmgr_msgget(ctp, buf, nbytes, sizeof msg->i);
    if (n < 0)
        return errno;
    if ((size_t)n != nbytes || memchr(buf, '\0', (size_t)n) != NULL)
        return EINVAL;
    buf[n] = '\0';
    verify_insight(ocb, buf);
    ocb->base.offset = 0; /* the verdict is read from the start */
    _IO_SET_WRITE_NBYTES(ctp, n);
    return EOK;
}

int main(void)
{
    if (geteuid() != 0) {
        fprintf(stderr, "tt_detect: start as root (it drops to uid %d itself)\n", TT_DETECT);
        return EXIT_FAILURE;
    }
    if (tt_load_key(key) == -1) {
        perror("tt_detect: load ledger key");
        return EXIT_FAILURE;
    }
    ledger_fd = open(TT_LEDGER_FILE, O_RDONLY | O_CLOEXEC | O_NOFOLLOW);
    events_fd = open(TT_EVENT_FILE, O_WRONLY | O_APPEND | O_CLOEXEC | O_NOFOLLOW);
    if (ledger_fd == -1 || events_fd == -1) {
        perror("tt_detect: open ledger or event log");
        return EXIT_FAILURE;
    }
    int to_child[2], to_parent[2];
    if (pipe(to_child) == -1 || pipe(to_parent) == -1) {
        perror("tt_detect: pipe");
        return EXIT_FAILURE;
    }
    pid_t child = fork();
    if (child == -1) {
        perror("tt_detect: fork verifier");
        return EXIT_FAILURE;
    }
    if (child == 0) {
        /* Verifier: keeps the key and the ledger fd, nothing else. */
        (void)close(to_child[1]);
        (void)close(to_parent[0]);
        (void)close(events_fd);
        verify_req = to_child[0];
        verify_rep = to_parent[1];
        /* A-m1: never hold super.log as a non-root process. */
        int null_fd = open("/dev/null", O_WRONLY | O_CLOEXEC);
        if (null_fd == -1 || dup2(null_fd, STDOUT_FILENO) == -1 || dup2(null_fd, STDERR_FILENO) == -1)
            _exit(1);
        (void)close(null_fd);
        /* G3a-09: the key holder gets its own uid (291), so the parser (290)
         * cannot reach its memory as a same-uid process. */
        if (tt_set_identity(TT_DETECT_VERIFY) == -1 ||
            procmgr_ability(0, PROCMGR_ADN_ROOT | PROCMGR_ADN_NONROOT | PROCMGR_AOP_DENY |
                            PROCMGR_AOP_LOCK | PROCMGR_AID_EOL) != EOK)
            _exit(1);
        verifier_loop();
    }
    (void)close(to_child[0]);
    (void)close(to_parent[1]);
    verify_req = to_child[1];
    verify_rep = to_parent[0];
    if (fcntl(verify_req, F_SETFD, FD_CLOEXEC) == -1 || fcntl(verify_rep, F_SETFD, FD_CLOEXEC) == -1)
        perror("tt_detect: cloexec verifier pipe");
    /* The parser side no longer holds the key. */
    volatile uint8_t *k = key;
    for (size_t i = 0; i < sizeof key; ++i)
        k[i] = 0;

    dispatch_t *dpp = dispatch_create();
    if (dpp == NULL) {
        perror("tt_detect: dispatch_create");
        return EXIT_FAILURE;
    }
    static resmgr_connect_funcs_t connect;
    static resmgr_io_funcs_t io;
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect, _RESMGR_IO_NFUNCS, &io);
    connect.open = open_detect;
    io.read = read_detect;
    io.write = write_detect;
    static iofunc_funcs_t ocb_funcs = {
        .nfuncs = _IOFUNC_NFUNCS, .ocb_calloc = alloc_ocb, .ocb_free = free_ocb
    };
    static iofunc_mount_t mount = {.funcs = &ocb_funcs};
    struct { const char *path; iofunc_attr_t *attr; mode_t mode; } paths[] = {
        {"/dev/detect", &facts_attr, 0444},
        {"/dev/detect-insights", &insights_attr, 0444},
        {"/dev/detect-verify", &verify_attr, 0666},
    };
    resmgr_attr_t rattr = {.nparts_max = 1, .msg_max_size = 2048};
    for (size_t i = 0; i < sizeof paths / sizeof paths[0]; ++i) {
        iofunc_attr_init(paths[i].attr, S_IFREG | paths[i].mode, NULL, NULL);
        paths[i].attr->mount = &mount;
        if (resmgr_attach(dpp, &rattr, paths[i].path, _FTYPE_ANY, 0, &connect, &io, paths[i].attr) == -1) {
            perror("tt_detect: resmgr_attach");
            return EXIT_FAILURE;
        }
    }

    /* A-m1: a non-root process must not hold tt_super's super.log. Log to our
     * own append-only file (opened as root) before dropping privileges. */
    int log_fd = open(TT_HOME "/detect.log", O_WRONLY | O_APPEND | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0640);
    if (log_fd == -1 || dup2(log_fd, STDOUT_FILENO) == -1 || dup2(log_fd, STDERR_FILENO) == -1) {
        perror("tt_detect: open detect.log");
        return EXIT_FAILURE;
    }
    (void)close(log_fd);

    /* Drop to the detector's own uid, then deny every ability. */
    if (tt_set_identity(TT_DETECT) == -1) {
        perror("tt_detect: drop to detector uid");
        return EXIT_FAILURE;
    }
    int status = procmgr_ability(0, PROCMGR_ADN_ROOT | PROCMGR_ADN_NONROOT | PROCMGR_AOP_DENY |
                                 PROCMGR_AOP_LOCK | PROCMGR_AID_EOL);
    if (status != EOK) {
        fprintf(stderr, "tt_detect: drop abilities: %s\n", strerror(status));
        return EXIT_FAILURE;
    }
    refresh_facts();
    fprintf(stderr, "tt_detect: ready uid=%d facts F1=%d F2=%d F3=%d chain_verified=%d\n",
            (int)geteuid(), cur.f1, cur.f2, cur.f3, cur.chain_ok);

    dispatch_context_t *ctp = dispatch_context_alloc(dpp);
    if (ctp == NULL) {
        perror("tt_detect: dispatch_context_alloc");
        return EXIT_FAILURE;
    }
    for (;;) {
        dispatch_context_t *next = dispatch_block(ctp);
        if (next == NULL) {
            if (errno == EINTR)
                continue;
            perror("tt_detect: dispatch_block");
            return EXIT_FAILURE;
        }
        ctp = next;
        (void)dispatch_handler(ctp);
    }
}
