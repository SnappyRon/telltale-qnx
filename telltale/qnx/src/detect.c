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

enum { OUT_CAP = 16384, VERDICT_CAP = 1024, TEXT_MAX = 600, AI_MAX = 16, LINE_MAX_LEDGER = 256 };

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
    int64_t f1_first_ts, f1_last_ts;
    bool f1_synthetic;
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

/* F1: cloud receipts whose (simulated) local time is 00:00-05:00. */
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
    uint64_t nights[64];
    size_t nn = 0;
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
            if (k < 6 || strcmp(fld[2], "cloud") != 0)
                continue;
            uint64_t seq = strtoull(fld[0], NULL, 10);
            int64_t ts = effective_ts(strtoll(fld[1], NULL, 10), fld[4]);
            int64_t local = ts + tz;
            if (local < 0 || (local % day) >= 5 * hour)
                continue;
            if (!f->f1) {
                f->f1 = true;
                f->f1_seq_from = seq;
                f->f1_first_ts = ts;
            }
            ++f->f1_count;
            f->f1_seq_to = seq;
            f->f1_last_ts = ts;
            if (strncmp(fld[4], "syn@", 4) == 0)
                f->f1_synthetic = true;
            uint64_t night = (uint64_t)(local / day);
            bool seen = false;
            for (size_t j = 0; j < nn; ++j)
                seen = seen || nights[j] == night;
            if (!seen && nn < sizeof nights / sizeof nights[0])
                nights[nn++] = night;
        }
    }
    f->f1_nights = nn;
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
static bool fact_value(const struct facts *f, const char *id, char *out, size_t cap)
{
    struct { const char *name; bool present; bool is_str; uint64_t u; const char *s; } t[] = {
        {"F1.count", f->f1, false, f->f1_count, NULL},
        {"F1.nights", f->f1, false, f->f1_nights, NULL},
        {"F1.seq_from", f->f1, false, f->f1_seq_from, NULL},
        {"F1.seq_to", f->f1, false, f->f1_seq_to, NULL},
        {"F1.window_start_h", f->f1, false, 0, NULL},
        {"F1.window_end_h", f->f1, false, 5, NULL},
        {"F2.tag", f->f2, true, 0, f->f2_tag},
        {"F2.trips", f->f2, false, f->f2_trips, NULL},
        {"F2.days", f->f2, false, f->f2_days, NULL},
        {"F3.device", f->f3, true, 0, f->f3_device},
        {"F3.uid", f->f3, false, f->f3_uid, NULL},
        {"F3.requests", f->f3, false, f->f3_requests, NULL},
        {"F3.status", f->f3, true, 0, f->f3_status},
    };
    for (size_t i = 0; i < sizeof t / sizeof t[0]; ++i) {
        if (strcmp(id, t[i].name) != 0)
            continue;
        if (!t[i].present)
            return false;
        int n = t[i].is_str ? snprintf(out, cap, "%s", t[i].s)
                            : snprintf(out, cap, "%" PRIu64, t[i].u);
        return n > 0 && (size_t)n < cap;
    }
    return false;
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
                     ",\"synthetic\":%s,\"chain_verified\":%s,\"source\":\"ledger\",\"evidence\":\"signed-receipts\"}\n",
                     f->f1_count, f->f1_nights, f->f1_first_ts, f->f1_last_ts, f->f1_seq_from,
                     f->f1_seq_to, f->f1_synthetic ? "true" : "false", f->chain_ok ? "true" : "false");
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
};
static struct insight ai_insights[AI_MAX], rules_insights[3];
static unsigned ai_next, insight_counter;

/* Renders the template into out. Returns the number of reasons added. */
static int referee(const struct facts *f, const char *tpl, char *out, size_t cap,
                   char reasons[][96], int max_reasons, char *cited, size_t cited_cap)
{
    int nr = 0;
    size_t o = 0;
    cited[0] = '\0';
#define REASON(...) do { if (nr < max_reasons) snprintf(reasons[nr++], 96, __VA_ARGS__); } while (0)
    if (!f->chain_ok)
        REASON("signed ledger fails verification at entry %" PRIu64, f->chain_entries);
    for (const char *p = tpl; *p != '\0';) {
        if (o + 32 >= cap) {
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
            char val[40];
            if (!fact_value(f, id, val, sizeof val)) {
                REASON("unknown fact id %.40s", id);
            } else {
                o += (size_t)snprintf(out + o, cap - o, "%s", val);
                char fid[4] = {id[0], id[1], '\0', '\0'};
                if (strstr(cited, fid) == NULL && strlen(cited) + 4 < cited_cap)
                    snprintf(cited + strlen(cited), cited_cap - strlen(cited), "%s%s",
                             cited[0] != '\0' ? "," : "", fid);
            }
            p = e + 1;
        } else if (p[0] == '[' && p[1] == '#') {
            /* [#123] or [#{F1.seq_from}]: the seq may itself come from a fact. */
            char *end;
            unsigned long long seq;
            char pval[40];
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
                if (!fact_value(f, id, pval, sizeof pval)) {
                    REASON("unknown fact id %.40s", id);
                    p = e + 2;
                    continue;
                }
                seq = strtoull(pval, &end, 10);
                if (end == pval || *end != '\0') {
                    REASON("fact %.40s is not a receipt number", id);
                    p = e + 2;
                    continue;
                }
                end = (char *)e + 1;
            } else {
                seq = strtoull(p + 2, &end, 10);
            }
            if (end == p + 2 || *end != ']') {
                REASON("malformed receipt citation");
                break;
            }
            bool in_range = f->f1 && seq >= f->f1_seq_from && seq <= f->f1_seq_to;
            if (!f->chain_ok || seq >= f->chain_entries || !in_range)
                REASON("receipt #%llu is not in a fact's range of the verified chain", seq);
            else {
                o += (size_t)snprintf(out + o, cap - o, "#%llu", seq);
                if (strstr(cited, "F1") == NULL && strlen(cited) + 4 < cited_cap) /* receipts belong to F1 */
                    snprintf(cited + strlen(cited), cited_cap - strlen(cited), "%sF1",
                             cited[0] != '\0' ? "," : "");
            }
            p = end + 1;
        } else if (isdigit((unsigned char)*p)) {
            char num[24];
            size_t k = 0;
            while (isdigit((unsigned char)p[k]) && k + 1 < sizeof num) {
                num[k] = p[k];
                ++k;
            }
            num[k] = '\0';
            REASON("number '%s' is not from a fact (use a placeholder)", num);
            p += k;
        } else {
            out[o++] = *p++;
        }
    }
    out[o] = '\0';
    if (nr == 0 && cited[0] == '\0')
        REASON("insight cites no fact");
#undef REASON
    return nr;
}

static void emit_refusal(const char *source)
{
    int64_t now = tt_ms(CLOCK_REALTIME);
    tt_event(events_fd, "{\"type\":\"refusal\",\"client\":\"%s\",\"reason\":\"insight-rejected\","
             "\"ts_ms\":%" PRId64 "}", strcmp(source, "rules") == 0 ? "rules" : "ai", now < 0 ? 0 : now);
}

static void emit_insight(const struct insight *in)
{
    char esc[TEXT_MAX * 2];
    json_escape(esc, 300, in->text); /* keeps the event line under tt_event's 512 B */
    tt_event(events_fd, "{\"type\":\"insight\",\"id\":\"%s\",\"source\":\"%s\",\"facts\":\"%s\","
             "\"text\":\"%s\",\"ts_ms\":%" PRId64 "}", in->id, in->source, in->facts, esc, in->ts_ms);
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
    static const char *const tpl[3] = {
        "Rule-based summary: this car's location went to the cloud service under {F1.count} "
        "signed receipts on {F1.nights} different nights between midnight and {F1.window_end_h} am "
        "(receipts #{F1.seq_from} to #{F1.seq_to}).",
        "Rule-based summary (from the simulated Bluetooth scanner's counter, not a signed receipt): "
        "an unknown tag ({F2.tag}) was seen on {F2.trips} trips over {F2.days} days.",
        "Rule-based summary (from the simulated OBD gateway's counter, not a signed receipt): an "
        "unknown device (uid {F3.uid}) made {F3.requests} location requests; status: {F3.status}."
    };
    const bool present[3] = {cur.f1, cur.f2, cur.f3};
    for (int i = 0; i < 3; ++i) {
        rules_insights[i].used = false;
        if (!present[i])
            continue;
        char reasons[4][96], cited[32];
        struct insight *in = &rules_insights[i];
        if (referee(&cur, tpl[i], in->text, sizeof in->text, reasons, 4, cited, sizeof cited) != 0) {
            fprintf(stderr, "tt_detect: rules insight %d rejected: %s\n", i + 1, reasons[0]);
            continue;
        }
        in->used = true;
        snprintf(in->id, sizeof in->id, "R%d", i + 1);
        snprintf(in->source, sizeof in->source, "rules");
        snprintf(in->facts, sizeof in->facts, "%s", cited);
        in->ts_ms = now;
    }
}

static int insight_json(const struct insight *in, char *out, size_t cap)
{
    char esc[TEXT_MAX * 2];
    json_escape(esc, sizeof esc, in->text);
    /* "verified" states the referee's scope honestly: it checks every number
     * and receipt against facts and the signed chain, not interpretations. */
    return snprintf(out, cap, "{\"id\":\"%s\",\"source\":\"%s\",\"facts\":\"%s\",\"text\":\"%s\","
                    "\"verified\":\"numbers-and-receipts\",\"ts_ms\":%" PRId64 "}\n",
                    in->id, in->source, in->facts, esc, in->ts_ms);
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
        nr = referee(&cur, msg + 10, rendered, sizeof rendered, reasons, 6, cited, sizeof cited);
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
        fprintf(stderr, "tt_detect: REJECTED %s insight: %s\n", source ? source : "?", reasons[0]);
        emit_refusal(source ? source : "ai");
    } else {
        struct insight *in = &ai_insights[ai_next % AI_MAX];
        ++ai_next;
        *in = (struct insight){.used = true, .ts_ms = tt_ms(CLOCK_REALTIME)};
        snprintf(in->id, sizeof in->id, "I%u", ++insight_counter);
        snprintf(in->source, sizeof in->source, "%s", source);
        snprintf(in->facts, sizeof in->facts, "%s", cited);
        snprintf(in->text, sizeof in->text, "%s", rendered);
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
        if (tt_set_identity(TT_DETECT) == -1 ||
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
