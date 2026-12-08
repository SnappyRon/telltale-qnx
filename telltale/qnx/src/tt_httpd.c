#include "telltale.h"
#include "ipc.h"

#include <ctype.h>
#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <limits.h>
#include <netinet/in.h>
#include <poll.h>
#include <pthread.h>
#include <signal.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

enum {
    MAX_CONNS = 48,
    MAX_SSE_CLIENTS = 24,
    MAX_HEADER_BYTES = 8192,
    MAX_BODY_BYTES = 4096,
    REQ_BUF_CAP = MAX_HEADER_BYTES + MAX_BODY_BYTES + 16,
    SSE_RING_CAP = 500,
    SSE_OUT_CAP = 131072,
    CONN_TIMEOUT_MS = 3000,
    KEEPALIVE_IDLE_MS = 5000,  /* G1-C5 */
    KEEPALIVE_MAX = 100,       /* G1-C5 */
    WORK_TIMEOUT_MS = 5000,
    SSE_IDLE_MS = 90000,
    HEARTBEAT_MS = 15000,
    LEDGER_TAIL_MAX = 200
};

enum conn_state {
    CONN_UNUSED = 0,
    CONN_READING,
    CONN_PENDING_WORK,
    CONN_WRITING,
    CONN_SSE
};

struct http_conn {
    int fd;
    enum conn_state state;
    uint64_t job_id;
    int64_t deadline_ms;
    size_t in_len;
    size_t header_len;
    size_t content_len;
    bool headers_done;
    bool keep_alive;      /* G1-C5: reuse this connection after the response */
    unsigned served;      /* G1-C5: responses sent on this connection */
    char in_buf[REQ_BUF_CAP];
    char *out_buf;
    size_t out_len;
    size_t out_sent;
    size_t out_cap;
};

enum job_kind {
    JOB_VERIFY_LEDGER = 1,
    JOB_CONTROL_ACTION = 2,
    JOB_LOG_REFUSAL = 3,
    JOB_FACTS = 4,          /* T-AI-1: GET /api/facts */
    JOB_INSIGHTS_GET = 5,   /* T-AI-1: GET /api/insights */
    JOB_INSIGHT_POST = 6,   /* T-AI-1: POST /api/insights (QNX referee) */
    JOB_HISTORY = 7         /* G3a-08: GET /api/history off the poll() thread */
};

struct work_job {
    uint64_t job_id;
    size_t conn_idx;
    enum job_kind kind;
    char arg[44];
    char *payload; /* T-AI-1: heap request body for JOB_INSIGHT_POST, freed by the worker */
};

struct work_result {
    uint64_t job_id;
    size_t conn_idx;
    int http_code;
    char json[256];
    char *big; /* T-AI-1: heap response body (facts/insights); freed after responding */
};

struct sse_item {
    uint64_t id;
    char type[24];
    char data[512];
};

struct dynbuf {
    char *data;
    size_t len;
    size_t cap;
};

struct waypoint_ref {
    double lat;
    double lon;
};

static const struct waypoint_ref sydney_loop[] = {
    {-33.868820, 151.209290}, {-33.869040, 151.208960},
    {-33.869620, 151.208410}, {-33.870050, 151.207900},
    {-33.869560, 151.206870}, {-33.868610, 151.206100},
    {-33.867710, 151.206440}, {-33.866990, 151.207000},
    {-33.866390, 151.208170}, {-33.866640, 151.209070},
    {-33.867270, 151.209760}, {-33.868140, 151.209470}
};

static volatile sig_atomic_t stop_requested;
static struct http_conn conns[MAX_CONNS];
static uint64_t next_job_id = 1;

/* Async control worker (C8/B-5): keeps every blocking IPC/device control write
 * off the single-threaded poll() loop so live SSE/state requests never stall. */
enum { WORK_QUEUE_CAP = 64 };
static pthread_mutex_t work_mtx = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t work_cv = PTHREAD_COND_INITIALIZER;
static bool worker_stop;
static struct work_job pending_jobs[WORK_QUEUE_CAP];
static size_t job_head, job_count;
static struct work_result done_jobs[WORK_QUEUE_CAP];
static size_t done_head, done_count;
static int wake_pipe[2] = {-1, -1};

static struct sse_item sse_ring[SSE_RING_CAP];
static size_t sse_ring_head;
static size_t sse_ring_count;
static uint64_t next_event_id = 1;

static int tail_fd = -1;
static ino_t tail_ino;
static dev_t tail_dev;
static off_t tail_off;
static char tail_line[1024];
static size_t tail_line_len;
static int utc_offset_min = 660;

static void on_term(int signo)
{
    (void)signo;
    stop_requested = 1;
}

static bool buf_init(struct dynbuf *b, size_t initial)
{
    b->data = malloc(initial);
    if (b->data == NULL)
        return false;
    b->data[0] = '\0';
    b->len = 0;
    b->cap = initial;
    return true;
}

static bool buf_reserve(struct dynbuf *b, size_t extra)
{
    if (extra > SIZE_MAX - b->len - 1)
        return false;
    size_t need = b->len + extra + 1;
    if (need <= b->cap)
        return true;
    size_t next = b->cap * 2;
    if (next < need)
        next = need;
    if (next > 512 * 1024)
        return false;
    char *grown = realloc(b->data, next);
    if (grown == NULL)
        return false;
    b->data = grown;
    b->cap = next;
    return true;
}

static bool buf_append(struct dynbuf *b, const void *src, size_t n)
{
    if (!buf_reserve(b, n))
        return false;
    memcpy(b->data + b->len, src, n);
    b->len += n;
    b->data[b->len] = '\0';
    return true;
}

static bool buf_printf(struct dynbuf *b, const char *fmt, ...) __attribute__((format(printf, 2, 3)));
static bool buf_printf(struct dynbuf *b, const char *fmt, ...)
{
    va_list ap, copy;
    va_start(ap, fmt);
    va_copy(copy, ap);
    int needed = vsnprintf(NULL, 0, fmt, ap);
    va_end(ap);
    if (needed < 0 || !buf_reserve(b, (size_t)needed)) {
        va_end(copy);
        return false;
    }
    vsnprintf(b->data + b->len, (size_t)needed + 1, fmt, copy);
    va_end(copy);
    b->len += (size_t)needed;
    return true;
}

static bool append_json_escaped(struct dynbuf *b, const char *s)
{
    for (const unsigned char *p = (const unsigned char *)s; *p != '\0'; ++p) {
        if (*p == '"' || *p == '\\') {
            char esc[2] = {'\\', (char)*p};
            if (!buf_append(b, esc, 2))
                return false;
        } else if (*p == '\n') {
            if (!buf_append(b, "\\n", 2))
                return false;
        } else if (*p == '\r') {
            if (!buf_append(b, "\\r", 2))
                return false;
        } else if (*p == '\t') {
            if (!buf_append(b, "\\t", 2))
                return false;
        } else if (*p >= 0x20 && *p < 0x7f) {
            if (!buf_append(b, p, 1))
                return false;
        } else {
            if (!buf_printf(b, "\\u%04x", (unsigned)*p))
                return false;
        }
    }
    return true;
}

static void close_conn(struct http_conn *c)
{
    if (c->fd != -1) {
        if (close(c->fd) == -1)
            perror("close HTTP client");
        c->fd = -1;
    }
    free(c->out_buf);
    memset(c, 0, sizeof *c);
    c->fd = -1;
}

static size_t active_sse_count(void)
{
    size_t n = 0;
    for (size_t i = 0; i < MAX_CONNS; ++i)
        if (conns[i].state == CONN_SSE)
            ++n;
    return n;
}

static bool sse_queue_raw(struct http_conn *c, const char *data, size_t len)
{
    if (c->out_sent > 0 && c->out_sent == c->out_len) {
        c->out_len = 0;
        c->out_sent = 0;
    } else if (c->out_sent > 0 && c->out_len + len > c->out_cap) {
        size_t rem = c->out_len - c->out_sent;
        memmove(c->out_buf, c->out_buf + c->out_sent, rem);
        c->out_len = rem;
        c->out_sent = 0;
    }
    if (c->out_len + len > c->out_cap)
        return false;
    memcpy(c->out_buf + c->out_len, data, len);
    c->out_len += len;
    return true;
}

static void flush_conn(struct http_conn *c, int64_t now_ms)
{
    while (c->out_sent < c->out_len) {
        ssize_t n = send(c->fd, c->out_buf + c->out_sent, c->out_len - c->out_sent, 0);
        if (n == -1) {
            if (errno == EINTR)
                continue;
            if (errno == EAGAIN || errno == EWOULDBLOCK)
                return;
            close_conn(c);
            return;
        }
        if (n == 0) {
            close_conn(c);
            return;
        }
        c->out_sent += (size_t)n;
        if (c->state == CONN_SSE && now_ms > 0)
            c->deadline_ms = now_ms + SSE_IDLE_MS;
    }
    if (c->state == CONN_WRITING) {
        /* G1-C5: HTTP/1.1 keep-alive. Fewer connections means less churn in
         * QEMU's user-mode port forwarder (resets under bursts). No
         * pipelining: if more bytes are already buffered, close instead. */
        size_t used = c->header_len + c->content_len;
        if (c->keep_alive && ++c->served < KEEPALIVE_MAX && c->in_len == used) {
            c->state = CONN_READING;
            c->in_len = c->header_len = c->content_len = 0;
            c->headers_done = false;
            c->keep_alive = false; /* re-decided for the next request */
            c->out_len = c->out_sent = 0;
            c->deadline_ms = (now_ms > 0 ? now_ms : tt_ms(CLOCK_MONOTONIC)) + KEEPALIVE_IDLE_MS;
        } else {
            close_conn(c);
        }
    } else if (c->state == CONN_SSE) {
        c->out_len = 0;
        c->out_sent = 0;
    }
}

static bool valid_sse_type(const char *t)
{
    static const char *const types[] = {
        "disclosure", "refusal", "mode", "mode_request", "crash",
        "guardian_restart", "obd", "ble", "ledger_verify",
        "fact", "insight", /* T-AI-1 */
        "obd_request" /* G1-C6 */
    };
    for (size_t i = 0; i < sizeof types / sizeof types[0]; ++i)
        if (strcmp(t, types[i]) == 0)
            return true;
    return false;
}

static bool extract_event_type(const char *json, char type_out[24])
{
    const char *p = strstr(json, "\"type\":\"");
    if (p == NULL)
        return false;
    p += 8;
    const char *end = strchr(p, '"');
    if (end == NULL)
        return false;
    size_t len = (size_t)(end - p);
    if (len == 0 || len >= 24)
        return false;
    memcpy(type_out, p, len);
    type_out[len] = '\0';
    return valid_sse_type(type_out);
}

/* Q-DQ (architect Q-2): the last crash's QNX latencies, so /api/state keeps
 * the strongest number across a reload or a late-joining browser. Filled from
 * the crash events (both files are read at start, then tailed): locd's
 * pulse-to-release event has latency_us; the SOS client's follow-up for the
 * same crash adds e2e_latency_us. */
static struct {
    bool valid;
    int64_t latency_us, e2e_latency_us, ts_ms; /* e2e < 0: not reported yet */
} last_crash = {.e2e_latency_us = -1};

static bool json_i64(const char *json, const char *key, int64_t *out)
{
    char pat[40];
    snprintf(pat, sizeof pat, "\"%s\":", key);
    const char *p = strstr(json, pat);
    if (p == NULL)
        return false;
    char *end;
    errno = 0;
    long long v = strtoll(p + strlen(pat), &end, 10);
    if (errno != 0 || end == p + strlen(pat) || v < 0)
        return false;
    *out = (int64_t)v;
    return true;
}

static void note_crash_event(const char *json)
{
    int64_t lat, ts, e2e;
    if (!json_i64(json, "latency_us", &lat) || !json_i64(json, "ts_ms", &ts))
        return;
    bool has_e2e = json_i64(json, "e2e_latency_us", &e2e);
    if (has_e2e && last_crash.valid && last_crash.latency_us == lat) {
        last_crash.e2e_latency_us = e2e; /* the same crash, end to end */
        return;
    }
    last_crash.valid = true;
    last_crash.latency_us = lat;
    last_crash.ts_ms = ts;
    last_crash.e2e_latency_us = has_e2e ? e2e : -1;
}

static void record_event_line(const char *line, size_t len, bool broadcast, int64_t now_ms)
{
    if (len == 0 || len >= sizeof sse_ring[0].data)
        return;
    char copy[512];
    memcpy(copy, line, len);
    copy[len] = '\0';

    char type[24];
    if (!extract_event_type(copy, type))
        return;
    if (strcmp(type, "crash") == 0)
        note_crash_event(copy);

    uint64_t id = next_event_id++;
    size_t slot = (sse_ring_head + sse_ring_count) % SSE_RING_CAP;
    if (sse_ring_count == SSE_RING_CAP)
        sse_ring_head = (sse_ring_head + 1) % SSE_RING_CAP;
    else
        ++sse_ring_count;

    sse_ring[slot].id = id;
    memcpy(sse_ring[slot].type, type, sizeof type);
    memcpy(sse_ring[slot].data, copy, len + 1);

    if (!broadcast)
        return;

    char frame[640];
    int flen = snprintf(frame, sizeof frame, "id: %" PRIu64 "\nevent: %s\ndata: %s\n\n",
                        id, type, copy);
    if (flen <= 0 || (size_t)flen >= sizeof frame)
        return;
    for (size_t i = 0; i < MAX_CONNS; ++i) {
        if (conns[i].state != CONN_SSE)
            continue;
        if (!sse_queue_raw(&conns[i], frame, (size_t)flen))
            close_conn(&conns[i]);
        else
            flush_conn(&conns[i], now_ms);
    }
}

static void drain_tail_fd(bool broadcast, int64_t now_ms)
{
    if (tail_fd == -1)
        return;
    char chunk[4096];
    for (;;) {
        ssize_t n = pread(tail_fd, chunk, sizeof chunk, tail_off);
        if (n == -1) {
            if (errno == EINTR)
                continue;
            return;
        }
        if (n == 0)
            return;
        tail_off += n;
        for (ssize_t i = 0; i < n; ++i) {
            if (chunk[i] == '\n') {
                record_event_line(tail_line, tail_line_len, broadcast, now_ms);
                tail_line_len = 0;
            } else if (tail_line_len + 1 < sizeof tail_line) {
                tail_line[tail_line_len++] = chunk[i];
            }
        }
    }
}

static void preload_file_events(const char *path)
{
    int fd = open(path, O_RDONLY | O_CLOEXEC | O_NOFOLLOW);
    if (fd == -1)
        return;
    char chunk[4096], line[1024];
    size_t llen = 0;
    for (;;) {
        ssize_t n = read(fd, chunk, sizeof chunk);
        if (n == -1) {
            if (errno == EINTR)
                continue;
            break;
        }
        if (n == 0)
            break;
        for (ssize_t i = 0; i < n; ++i) {
            if (chunk[i] == '\n') {
                record_event_line(line, llen, false, 0);
                llen = 0;
            } else if (llen + 1 < sizeof line) {
                line[llen++] = chunk[i];
            }
        }
    }
    (void)close(fd);
}

static void poll_events_tail(bool initial, int64_t now_ms)
{
    if (initial) {
        preload_file_events(TT_EVENT_PREV_FILE);
        tail_fd = open(TT_EVENT_FILE, O_RDONLY | O_CLOEXEC | O_NOFOLLOW);
        if (tail_fd != -1) {
            struct stat st;
            if (fstat(tail_fd, &st) == 0) {
                tail_ino = st.st_ino;
                tail_dev = st.st_dev;
            }
            tail_off = 0;
            drain_tail_fd(false, 0);
        }
        return;
    }

    drain_tail_fd(true, now_ms);
    struct stat st;
    if (stat(TT_EVENT_FILE, &st) == -1)
        return;
    if (tail_fd == -1 || st.st_ino != tail_ino || st.st_dev != tail_dev || st.st_size < tail_off) {
        drain_tail_fd(true, now_ms);
        if (tail_fd != -1 && st.st_ino == tail_ino && st.st_dev == tail_dev && st.st_size < tail_off) {
            /* G1-04: tt_super rotated in place (copy to events.1.jsonl, then
             * truncate). Lines we had not read yet live only in the copy, so
             * finish them from there, starting at our old offset. */
            int prev = open(TT_EVENT_PREV_FILE, O_RDONLY | O_CLOEXEC | O_NOFOLLOW);
            if (prev != -1) {
                int live = tail_fd;
                tail_fd = prev;
                if (lseek(prev, tail_off, SEEK_SET) == tail_off)
                    drain_tail_fd(true, now_ms);
                tail_fd = live;
                (void)close(prev);
            }
        }
        if (tail_fd != -1)
            (void)close(tail_fd);
        tail_line_len = 0;
        tail_off = 0;
        tail_fd = open(TT_EVENT_FILE, O_RDONLY | O_CLOEXEC | O_NOFOLLOW);
        if (tail_fd != -1) {
            tail_ino = st.st_ino;
            tail_dev = st.st_dev;
            drain_tail_fd(true, now_ms);
        }
    }
}

static void send_heartbeat(int64_t now_ms)
{
    static const char hb[] = ": heartbeat\n\n";
    for (size_t i = 0; i < MAX_CONNS; ++i) {
        if (conns[i].state != CONN_SSE)
            continue;
        if (!sse_queue_raw(&conns[i], hb, sizeof hb - 1))
            close_conn(&conns[i]);
        else
            flush_conn(&conns[i], now_ms);
    }
}

static const char *status_phrase(int code)
{
    switch (code) {
    case 200: return "OK";
    case 400: return "Bad Request";
    case 403: return "Forbidden";
    case 404: return "Not Found";
    case 405: return "Method Not Allowed";
    case 411: return "Length Required";
    case 413: return "Content Too Large";
    case 431: return "Request Header Fields Too Large";
    case 500: return "Internal Server Error";
    case 503: return "Service Unavailable";
    default: return "Error";
    }
}

static void respond_bytes(struct http_conn *c, int code, const char *ctype,
                          const char *extra_hdr, const void *body, size_t len, int64_t now_ms)
{
    char hdr[512];
    int hlen = snprintf(hdr, sizeof hdr,
                        "HTTP/1.1 %d %s\r\n"
                        "Content-Type: %s\r\n"
                        "Content-Length: %zu\r\n"
                        "Cache-Control: no-store\r\n"
                        "%s"
                        "%s\r\n",
                        code, status_phrase(code), ctype, len,
                        c->keep_alive ? "Connection: keep-alive\r\nKeep-Alive: timeout=5, max=100\r\n"
                                      : "Connection: close\r\n",
                        extra_hdr ? extra_hdr : "");
    if (hlen <= 0 || (size_t)hlen >= sizeof hdr) {
        close_conn(c);
        return;
    }
    size_t total = (size_t)hlen + len;
    char *buf = malloc(total);
    if (buf == NULL) {
        close_conn(c);
        return;
    }
    memcpy(buf, hdr, (size_t)hlen);
    if (len > 0 && body != NULL)
        memcpy(buf + hlen, body, len);
    free(c->out_buf);
    c->out_buf = buf;
    c->out_len = total;
    c->out_cap = total;
    c->out_sent = 0;
    c->state = CONN_WRITING;
    c->deadline_ms = now_ms + CONN_TIMEOUT_MS;
    flush_conn(c, now_ms);
}

static void respond_json(struct http_conn *c, int code, const char *json, int64_t now_ms)
{
    respond_bytes(c, code, "application/json; charset=utf-8", NULL, json, strlen(json), now_ms);
}

static void respond_error(struct http_conn *c, int code, const char *extra_hdr,
                          const char *msg, int64_t now_ms)
{
    c->keep_alive = false; /* G1-C5: errors close, so a half-read request never desyncs */
    struct dynbuf b;
    if (!buf_init(&b, 160)) {
        close_conn(c);
        return;
    }
    bool ok = buf_append(&b, "{\"ok\":false,\"error\":\"", 21) &&
              append_json_escaped(&b, msg) &&
              buf_append(&b, "\"}", 2);
    if (!ok) {
        free(b.data);
        close_conn(c);
        return;
    }
    respond_bytes(c, code, "application/json; charset=utf-8", extra_hdr, b.data, b.len, now_ms);
    free(b.data);
}

static ssize_t read_small_file(const char *path, char *buf, size_t cap)
{
    int fd = open(path, O_RDONLY | O_CLOEXEC | O_NOFOLLOW);
    if (fd == -1)
        return -1;
    size_t total = 0;
    while (total + 1 < cap) {
        ssize_t n = read(fd, buf + total, cap - 1 - total);
        if (n == -1) {
            if (errno == EINTR)
                continue;
            (void)close(fd);
            return -1;
        }
        if (n == 0)
            break;
        total += (size_t)n;
    }
    (void)close(fd);
    buf[total] = '\0';
    return (ssize_t)total;
}

/* Validates a single NDJSON object line from /dev/obd or /dev/ble (F6). */
static bool valid_ndjson_object(const char **start_out, const char *line, size_t *len_out)
{
    while (*line == ' ' || *line == '\t')
        ++line;
    size_t len = strlen(line);
    while (len > 0 && (line[len - 1] == '\r' || line[len - 1] == ' ' || line[len - 1] == '\t'))
        --len;
    if (len < 2 || len > 512 || line[0] != '{' || line[len - 1] != '}')
        return false;

    int depth = 0;
    bool in_str = false;
    bool escaped = false;
    for (size_t i = 0; i < len; ++i) {
        unsigned char ch = (unsigned char)line[i];
        if (ch < 0x20 || ch == 0x7f)
            return false;
        if (in_str) {
            if (escaped)
                escaped = false;
            else if (ch == '\\')
                escaped = true;
            else if (ch == '"')
                in_str = false;
        } else {
            if (ch == '"') {
                in_str = true;
            } else if (ch == '{') {
                ++depth;
            } else if (ch == '}') {
                --depth;
                if (depth < 0 || (depth == 0 && i + 1 < len))
                    return false;
            }
        }
    }
    if (in_str || depth != 0)
        return false;
    *start_out = line;
    *len_out = len;
    return true;
}

static bool append_ndjson_file_array(struct dynbuf *out, const char *path)
{
    char raw[4096];
    if (read_small_file(path, raw, sizeof raw) <= 0)
        return true;
    bool first = true;
    char *save = NULL;
    for (char *ln = strtok_r(raw, "\n", &save); ln != NULL; ln = strtok_r(NULL, "\n", &save)) {
        const char *obj = NULL;
        size_t olen = 0;
        if (!valid_ndjson_object(&obj, ln, &olen))
            continue;
        if (!first && !buf_append(out, ",", 1))
            return false;
        if (!buf_append(out, obj, olen))
            return false;
        first = false;
    }
    return true;
}

static void read_super_snapshot(int32_t *pid_out, uint32_t *restarts_out,
                                int64_t *last_ms_out, int64_t *uptime_s_out, int64_t now_mono)
{
    *pid_out = 0;
    *restarts_out = 0;
    *last_ms_out = -1;
    *uptime_s_out = 1;

    char raw[160];
    if (read_small_file(TT_SUPER_STATE_FILE, raw, sizeof raw) <= 0)
        return;
    int pid = 0;
    unsigned restarts = 0;
    int64_t last_ms = -1, boot_ms = 0;
    if (sscanf(raw, "pid=%d restarts=%u last_restart_ms=%" SCNd64 " boot_ms=%" SCNd64,
               &pid, &restarts, &last_ms, &boot_ms) == 4) {
        *pid_out = pid;
        *restarts_out = restarts;
        *last_ms_out = last_ms;
        if (now_mono > boot_ms) {
            int64_t s = (now_mono - boot_ms) / 1000;
            *uptime_s_out = s < 1 ? 1 : s;
        }
    }
}

static void handle_get_state(struct http_conn *c, int64_t now_ms)
{
    char mode[16] = "unfollow";
    int sos_rel = 0, has_fix = 0, kmh = 0;
    double lat = sydney_loop[0].lat, lon = sydney_loop[0].lon;
    unsigned trip = 1, ign = 0;
    uint64_t served[4] = {0}, refused[4] = {0};
    bool has_proof = false;
    uint64_t proof_seq = 0, proof_ref = 0, proof_cloud = 0;
    int64_t proof_ts = 0;
    int proof_ver = 0;
    bool has_pending = false;
    char pending_mode[16] = {0};
    int64_t pending_ts = 0;
    uint64_t pending_seq = 0;

    char ctl[1024];
    if (read_small_file(TT_CONTROL, ctl, sizeof ctl) > 0) {
        double parsed_lat = 0.0, parsed_lon = 0.0;
        int parsed_kmh = 0;
        unsigned parsed_trip = 0;
        if (sscanf(ctl,
                   "mode=%15s sos_released=%d fix=%d lat=%lf lon=%lf kmh=%d trip=%u ignition=%u",
                   mode, &sos_rel, &has_fix, &parsed_lat, &parsed_lon, &parsed_kmh,
                   &parsed_trip, &ign) == 8 && has_fix) {
            lat = parsed_lat;
            lon = parsed_lon;
            kmh = parsed_kmh;
            trip = parsed_trip > 0 ? parsed_trip : 1;
        }
        const char *names[4] = {"navigation", "cloud", "insurer", "sos"};
        for (int i = 0; i < 4; ++i) {
            char pat[32];
            snprintf(pat, sizeof pat, "\n%s served=", names[i]);
            const char *line = strstr(ctl, pat);
            if (line != NULL)
                (void)sscanf(line + 1, "%*s served=%" SCNu64 " refused=%" SCNu64,
                             &served[i], &refused[i]);
        }
        const char *pline = strstr(ctl, "\nproof ");
        if (pline != NULL &&
            sscanf(pline + 1, "proof since_seq=%" SCNu64 " refused=%" SCNu64
                   " cloud_disclosures=%" SCNu64 " verified=%d",
                   &proof_seq, &proof_ref, &proof_cloud, &proof_ver) == 4) {
            has_proof = true;
        }
        const char *pmeta = strstr(ctl, "\nproof_meta ");
        if (pmeta != NULL)
            (void)sscanf(pmeta + 1, "proof_meta since_ts_ms=%" SCNd64, &proof_ts);
        const char *pend = strstr(ctl, "\npending ");
        if (pend != NULL &&
            sscanf(pend + 1, "pending mode=%15s since_ts_ms=%" SCNd64 " seq=%" SCNu64,
                   pending_mode, &pending_ts, &pending_seq) == 3) {
            has_pending = true;
        }
    }

    const char *cloud_prec = strcmp(mode, "sharing") == 0 ? "exact" :
                             strcmp(mode, "discreet") == 0 ? "city" : "none";
    const char *sos_prec = sos_rel ? "exact" : "none";

    int32_t gpid = 0;
    uint32_t grestarts = 0;
    int64_t glast_ms = -1, uptime_s = 1;
    read_super_snapshot(&gpid, &grestarts, &glast_ms, &uptime_s, now_ms);

    struct dynbuf out;
    if (!buf_init(&out, 2048)) {
        respond_error(c, 500, NULL, "Out of memory", now_ms);
        return;
    }

    char restart_buf[32];
    if (glast_ms < 0)
        snprintf(restart_buf, sizeof restart_buf, "null");
    else
        snprintf(restart_buf, sizeof restart_buf, "%" PRId64, glast_ms);

    bool ok = buf_append(&out, "{\"source\":\"qnx\",\"mode\":\"", 24) &&
              append_json_escaped(&out, mode) &&
              buf_printf(&out,
                  "\",\"sos_released\":%s,\"uptime_s\":%" PRId64 ","
                  "\"position\":{\"lat\":%.6f,\"lon\":%.6f,\"kmh\":%d,\"trip\":%u},"
                  "\"flows\":["
                  "{\"client\":\"navigation\",\"precision\":\"exact\",\"served\":%" PRIu64 ",\"refused\":%" PRIu64 ",\"leaves_car\":false},"
                  "{\"client\":\"cloud\",\"precision\":\"%s\",\"served\":%" PRIu64 ",\"refused\":%" PRIu64 ",\"leaves_car\":true},"
                  "{\"client\":\"insurer\",\"precision\":\"speed\",\"served\":%" PRIu64 ",\"refused\":%" PRIu64 ",\"leaves_car\":true},"
                  "{\"client\":\"sos\",\"precision\":\"%s\",\"served\":%" PRIu64 ",\"refused\":%" PRIu64 ",\"leaves_car\":true}"
                  "],"
                  "\"guardian\":{\"pid\":%d,\"restarts\":%u,\"last_restart_ms\":%s},"
                  "\"obd\":[",
                  sos_rel ? "true" : "false", uptime_s,
                  lat, lon, kmh, trip,
                  served[0], refused[0],
                  cloud_prec, served[1], refused[1],
                  served[2], refused[2],
                  sos_prec, served[3], refused[3],
                  gpid, grestarts, restart_buf);

    ok = ok && append_ndjson_file_array(&out, TT_OBD);
    ok = ok && buf_append(&out, "],\"ble\":[", 9);
    ok = ok && append_ndjson_file_array(&out, TT_BLE_DEV);
    ok = ok && buf_append(&out, "]", 1);
    if (ok && !last_crash.valid) {
        ok = buf_append(&out, ",\"last_crash\":null", 18);
    } else if (ok) {
        char e2e[24];
        if (last_crash.e2e_latency_us < 0)
            snprintf(e2e, sizeof e2e, "null");
        else
            snprintf(e2e, sizeof e2e, "%" PRId64, last_crash.e2e_latency_us);
        ok = buf_printf(&out, ",\"last_crash\":{\"latency_us\":%" PRId64 ",\"e2e_latency_us\":%s"
                        ",\"ts_ms\":%" PRId64 "}", last_crash.latency_us, e2e, last_crash.ts_ms);
    }

    if (ok && strcmp(mode, "unfollow") == 0 && has_proof) {
        ok = buf_printf(&out,
            ",\"proof\":{\"since_seq\":%" PRIu64 ",\"since_ts_ms\":%" PRId64
            ",\"refused\":%" PRIu64 ",\"cloud_disclosures\":%" PRIu64 ",\"verified\":%s}",
            proof_seq, proof_ts < 0 ? 0 : proof_ts, proof_ref, proof_cloud,
            proof_ver ? "true" : "false");
    }
    if (ok && has_pending) {
        ok = buf_append(&out, ",\"pending\":{\"mode\":\"", 20) &&
             append_json_escaped(&out, pending_mode) &&
             buf_printf(&out, "\",\"since_ts_ms\":%" PRId64 ",\"seq\":%" PRIu64 "}",
                        pending_ts < 0 ? 0 : pending_ts, pending_seq);
    }
    ok = ok && buf_append(&out, "}", 1);

    if (!ok) {
        free(out.data);
        respond_error(c, 500, NULL, "State serialization failed", now_ms);
        return;
    }
    respond_bytes(c, 200, "application/json; charset=utf-8", NULL, out.data, out.len, now_ms);
    free(out.data);
}

struct ledger_row {
    uint64_t seq;
    int64_t ts_ms;
    char client[16];
    char precision[24];
    char data[96];
    char mac[TT_MAC_HEX + 1];
};

static size_t load_recent_ledger(struct ledger_row *rows, size_t max_rows)
{
    int fd = open(TT_LEDGER, O_RDONLY | O_CLOEXEC);
    if (fd == -1)
        return 0;
    size_t head = 0, count = 0;
    char chunk[4096], line[320];
    size_t llen = 0;
    for (;;) {
        ssize_t n = read(fd, chunk, sizeof chunk);
        if (n == -1) {
            if (errno == EINTR)
                continue;
            break;
        }
        if (n == 0)
            break;
        for (ssize_t i = 0; i < n; ++i) {
            if (chunk[i] == '\n') {
                line[llen] = '\0';
                char *p1 = strchr(line, '|');
                char *p2 = p1 ? strchr(p1 + 1, '|') : NULL;
                char *p3 = p2 ? strchr(p2 + 1, '|') : NULL;
                char *p4 = p3 ? strchr(p3 + 1, '|') : NULL;
                char *p5 = p4 ? strchr(p4 + 1, '|') : NULL;
                if (p5 != NULL && strlen(p5 + 1) == TT_MAC_HEX) {
                    *p1 = *p2 = *p3 = *p4 = *p5 = '\0';
                    size_t slot = (head + count) % max_rows;
                    if (count == max_rows)
                        head = (head + 1) % max_rows;
                    else
                        ++count;
                    rows[slot].seq = strtoull(line, NULL, 10);
                    rows[slot].ts_ms = strtoll(p1 + 1, NULL, 10);
                    snprintf(rows[slot].client, sizeof rows[slot].client, "%s", p2 + 1);
                    snprintf(rows[slot].precision, sizeof rows[slot].precision, "%s", p3 + 1);
                    snprintf(rows[slot].data, sizeof rows[slot].data, "%s", p4 + 1);
                    snprintf(rows[slot].mac, sizeof rows[slot].mac, "%s", p5 + 1);
                }
                llen = 0;
            } else if (llen + 1 < sizeof line) {
                line[llen++] = chunk[i];
            }
        }
    }
    (void)close(fd);
    if (head > 0 && count == max_rows) {
        struct ledger_row *tmp = malloc(count * sizeof *tmp);
        if (tmp != NULL) {
            for (size_t i = 0; i < count; ++i)
                tmp[i] = rows[(head + i) % max_rows];
            memcpy(rows, tmp, count * sizeof *tmp);
            free(tmp);
        }
    }
    return count;
}

static void handle_get_ledger(struct http_conn *c, int64_t now_ms)
{
    struct ledger_row *rows = calloc(LEDGER_TAIL_MAX, sizeof *rows);
    if (rows == NULL) {
        respond_error(c, 500, NULL, "Out of memory", now_ms);
        return;
    }
    size_t count = load_recent_ledger(rows, LEDGER_TAIL_MAX);
    struct dynbuf out;
    if (!buf_init(&out, 4096)) {
        free(rows);
        respond_error(c, 500, NULL, "Out of memory", now_ms);
        return;
    }
    bool ok = buf_append(&out, "{\"entries\":[", 12);
    for (size_t i = 0; ok && i < count; ++i) {
        ok = buf_printf(&out,
            "%s{\"seq\":%" PRIu64 ",\"ts_ms\":%" PRId64 ",\"client\":\"",
            i == 0 ? "" : ",", rows[i].seq, rows[i].ts_ms) &&
            append_json_escaped(&out, rows[i].client) &&
            buf_append(&out, "\",\"precision\":\"", 15) &&
            append_json_escaped(&out, rows[i].precision) &&
            buf_append(&out, "\",\"data\":\"", 10) &&
            append_json_escaped(&out, rows[i].data) &&
            buf_printf(&out, "\",\"mac\":\"%s\"}", rows[i].mac);
    }
    ok = ok && buf_append(&out, "]}", 2);
    free(rows);
    if (!ok) {
        free(out.data);
        respond_error(c, 500, NULL, "Ledger serialization failed", now_ms);
        return;
    }
    respond_bytes(c, 200, "application/json; charset=utf-8", NULL, out.data, out.len, now_ms);
    free(out.data);
}

struct hist_rec {
    int64_t ts_ms;
    double lat;
    double lon;
    bool parked;
    bool synthetic; /* T-AI-1: from a labelled replay receipt */
};

static int cmp_hist(const void *a, const void *b)
{
    const struct hist_rec *ra = a, *rb = b;
    return (ra->ts_ms > rb->ts_ms) - (ra->ts_ms < rb->ts_ms);
}

static bool enqueue_job(size_t conn_idx, enum job_kind kind, const char *arg, uint64_t *id_out);
static size_t conn_index(const struct http_conn *c);

/* G3a-08: built on the worker thread (it reads the whole ledger), never on
 * the poll() thread. Returns a heap JSON string, or NULL. */
static char *build_history_json(long hours)
{

    int64_t wall_ms = tt_ms(CLOCK_REALTIME);
    if (wall_ms < 0)
        wall_ms = 1796400000000;
    const int64_t day_ms = INT64_C(86400000);
    const int64_t tz_ms = (int64_t)utc_offset_min * INT64_C(60000);
    int64_t cutoff_ms = wall_ms - (int64_t)hours * INT64_C(3600000);

    /* T-AI-1 / D0-F09 / C7: history is derived from the signed ledger only.
     * Cloud receipts are the records; a synthetic replay receipt carries its
     * simulated time in the data ("syn@<ms>:<lat>,<lon>", signed by locd) and
     * counts as "parked" when it falls 00:00-05:00 local. No literals. */
    /* Grows as needed (bounded); the most recent HIST_OUT_MAX are returned. */
    enum { HIST_ROWS_MAX = 4096, HIST_OUT_MAX = 1000 };
    size_t rcap = 512, nrecs = 0;
    struct hist_rec *recs = malloc(rcap * sizeof *recs);
    if (recs == NULL)
        return NULL;
    int fd = open(TT_LEDGER, O_RDONLY | O_CLOEXEC);
    if (fd != -1) {
        char chunk[4096], line[320];
        size_t llen = 0;
        for (;;) {
            ssize_t n = read(fd, chunk, sizeof chunk);
            if (n == -1 && errno == EINTR)
                continue;
            if (n <= 0)
                break;
            for (ssize_t i = 0; i < n; ++i) {
                if (chunk[i] != '\n') {
                    if (llen + 1 < sizeof line)
                        line[llen++] = chunk[i];
                    continue;
                }
                line[llen] = '\0';
                llen = 0;
                char *f[6];
                char *q = line;
                int k = 0;
                for (; k < 6 && q != NULL; ++k) {
                    f[k] = q;
                    q = strchr(q, '|');
                    if (q != NULL)
                        *q++ = '\0';
                }
                if (k < 6 || strcmp(f[2], "cloud") != 0)
                    continue;
                int64_t ts = strtoll(f[1], NULL, 10);
                const char *coords = f[4];
                bool syn = strncmp(f[4], "syn@", 4) == 0;
                if (syn) {
                    char *e;
                    long long sim = strtoll(f[4] + 4, &e, 10);
                    if (e == f[4] + 4 || *e != ':' || sim <= 0)
                        continue;
                    ts = (int64_t)sim;
                    coords = e + 1;
                }
                double rlat = 0.0, rlon = 0.0;
                if (ts < cutoff_ms || ts > wall_ms || sscanf(coords, "%lf,%lf", &rlat, &rlon) != 2)
                    continue;
                int64_t local = ts + tz_ms;
                struct hist_rec r = {
                    .ts_ms = ts, .lat = rlat, .lon = rlon,
                    .parked = syn && local >= 0 && (local % day_ms) < INT64_C(5) * 3600000,
                    .synthetic = syn
                };
                if (nrecs == rcap && rcap < HIST_ROWS_MAX) {
                    struct hist_rec *grown = realloc(recs, rcap * 2 * sizeof *recs);
                    if (grown != NULL) {
                        recs = grown;
                        rcap *= 2;
                    }
                }
                if (nrecs < rcap)
                    recs[nrecs++] = r;
            }
        }
        (void)close(fd);
    }

    qsort(recs, nrecs, sizeof recs[0], cmp_hist);
    size_t first = nrecs > HIST_OUT_MAX ? nrecs - HIST_OUT_MAX : 0; /* most recent */

    struct dynbuf out;
    if (!buf_init(&out, 8192)) {
        free(recs);
        return NULL;
    }
    /* G3a-08 (D7 amendment): the top-level flag is computed - true only if
     * every returned record comes from the labelled synthetic week. */
    bool all_syn = nrecs > first;
    for (size_t i = first; i < nrecs; ++i)
        all_syn = all_syn && recs[i].synthetic;
    bool ok = buf_printf(&out, "{\"synthetic\":%s,\"records\":[", all_syn ? "true" : "false");
    for (size_t i = first; ok && i < nrecs; ++i) {
        ok = buf_printf(&out,
            "%s{\"ts_ms\":%" PRId64 ",\"client\":\"cloud\",\"lat\":%.6f,\"lon\":%.6f,\"parked\":%s,\"synthetic\":%s}",
            i == first ? "" : ",", recs[i].ts_ms, recs[i].lat, recs[i].lon,
            recs[i].parked ? "true" : "false", recs[i].synthetic ? "true" : "false");
    }
    ok = ok && buf_append(&out, "]}", 2) && buf_append(&out, "", 1);
    free(recs);
    if (!ok) {
        free(out.data);
        return NULL;
    }
    return out.data;
}

static void handle_get_history(struct http_conn *c, const char *query, int64_t now_ms)
{
    long hours = 168;
    if (query != NULL) {
        const char *hp = strstr(query, "hours=");
        if (hp != NULL) {
            char *end = NULL;
            long parsed = strtol(hp + 6, &end, 10);
            if (end != hp + 6 && parsed > 0)
                hours = parsed > 720 ? 720 : parsed;
        }
    }
    char arg[16];
    snprintf(arg, sizeof arg, "%ld", hours);
    uint64_t jid = 0;
    if (!enqueue_job(conn_index(c), JOB_HISTORY, arg, &jid)) {
        respond_error(c, 503, NULL, "Control queue busy", now_ms);
        return;
    }
    c->state = CONN_PENDING_WORK;
    c->job_id = jid;
    c->deadline_ms = now_ms + WORK_TIMEOUT_MS;
}

/* Worker-side helpers (never run on the poll() thread). */
static int call_super_worker(uint16_t op, const char *detail, struct tt_sup_rep *rep)
{
    int coid = name_open(TT_SUPER_NAME, 0);
    if (coid == -1)
        return -1;
    struct tt_sup_req req = {.type = TT_MSG_SUPER, .op = op};
    if (detail != NULL)
        snprintf(req.detail, sizeof req.detail, "%s", detail);
    int rc = tt_send_recv(coid, &req, sizeof req, rep, sizeof *rep, UINT64_C(2000000000));
    int saved = errno;
    tt_ipc_close(coid);
    errno = saved;
    return rc;
}

static int write_device_cmd(const char *dev_path, const char *cmd)
{
    int fd = open(dev_path, O_WRONLY | O_CLOEXEC);
    if (fd == -1)
        return -1;
    return tt_close(fd, tt_write_all(fd, cmd, strlen(cmd)));
}

/* C1/D6 (G1 integration): locd accepts a loosening write but holds it until
 * the in-car console (uid 205) confirms. A held request shows as a trailing
 * "pending mode=..." line in /dev/location-ctl; line 1 is unchanged. */
static bool loosening_held(void)
{
    char ctl[1024];
    return read_small_file(TT_CONTROL, ctl, sizeof ctl) > 0 && strstr(ctl, "\npending ") != NULL;
}

static void wait_guardian_ready_worker(uint32_t min_restarts, bool check_restarts)
{
    for (int i = 0; i < 30; ++i) {
        char raw[160], ctl[128];
        int pid = 0;
        unsigned restarts = 0;
        int64_t last_ms = -1, boot_ms = 0;
        if (read_small_file(TT_SUPER_STATE_FILE, raw, sizeof raw) > 0 &&
            sscanf(raw, "pid=%d restarts=%u last_restart_ms=%" SCNd64 " boot_ms=%" SCNd64,
                   &pid, &restarts, &last_ms, &boot_ms) == 4 &&
            pid > 0 && (!check_restarts || restarts >= min_restarts) &&
            read_small_file(TT_CONTROL, ctl, sizeof ctl) > 0) {
            return;
        }
        (void)tt_sleep_ms(15);
    }
}

/* T-AI-1: wraps NDJSON lines from a tt_detect device as {"<key>":[...]}. */
static char *ndjson_array(const char *dev, const char *key)
{
    int fd = open(dev, O_RDONLY | O_CLOEXEC);
    if (fd == -1)
        return NULL;
    size_t cap = 40000, len = 0; /* tt_detect's OUT_CAP is 32 KiB */
    char *raw = malloc(cap);
    if (raw == NULL) {
        (void)close(fd);
        return NULL;
    }
    for (;;) {
        ssize_t n = read(fd, raw + len, cap - 1 - len);
        if (n == -1 && errno == EINTR)
            continue;
        if (n == -1) { /* G3a-05: an error is a 500, never an empty list */
            (void)close(fd);
            free(raw);
            return NULL;
        }
        if (n == 0)
            break;
        len += (size_t)n;
        if (len + 1 >= cap)
            break;
    }
    (void)close(fd);
    raw[len] = '\0';
    char *out = malloc(len + strlen(key) + 32);
    if (out == NULL) {
        free(raw);
        return NULL;
    }
    size_t o = (size_t)sprintf(out, "{\"%s\":[", key);
    bool first = true;
    for (char *line = strtok(raw, "\n"); line != NULL; line = strtok(NULL, "\n")) {
        if (line[0] != '{')
            continue;
        o += (size_t)sprintf(out + o, "%s%s", first ? "" : ",", line);
        first = false;
    }
    sprintf(out + o, "]}");
    free(raw);
    return out;
}

static void run_ai_job(const struct work_job *job, struct work_result *res)
{
    res->http_code = 500;
    snprintf(res->json, sizeof res->json, "{\"ok\":false,\"error\":\"Detector unavailable\"}");
    if (job->kind == JOB_FACTS || job->kind == JOB_INSIGHTS_GET) {
        res->big = ndjson_array(job->kind == JOB_FACTS ? "/dev/detect" : "/dev/detect-insights",
                                job->kind == JOB_FACTS ? "facts" : "insights");
        if (res->big != NULL)
            res->http_code = 200;
        return;
    }
    /* JOB_INSIGHT_POST: write "source=ai\n<template>" to the referee, read the verdict. */
    int fd = open("/dev/detect-verify", O_RDWR | O_CLOEXEC);
    if (fd == -1 || job->payload == NULL) {
        if (fd != -1)
            (void)close(fd);
        return;
    }
    /* R2-02: never truncate a verdict. tt_detect's VERDICT_CAP is 2048; read
     * to EOF into a larger buffer, and if it is ever full answer 500 instead
     * of an invalid, label-less 200. */
    char verdict[4096 + 1];
    size_t got = 0;
    bool full = false;
    if (tt_write_all(fd, job->payload, strlen(job->payload)) == 0) {
        for (;;) {
            if (got == sizeof verdict - 1) {
                char extra;
                full = read(fd, &extra, 1) > 0;
                break;
            }
            ssize_t r = read(fd, verdict + got, sizeof verdict - 1 - got);
            if (r == -1 && errno == EINTR)
                continue;
            if (r <= 0)
                break;
            got += (size_t)r;
        }
    }
    (void)close(fd);
    if (got == 0 || full) {
        if (full)
            snprintf(res->json, sizeof res->json, "{\"ok\":false,\"error\":\"Verdict too large\"}");
        return; /* 500 */
    }
    verdict[got] = '\0';
    char *nl = strrchr(verdict, '\n');
    if (nl != NULL)
        *nl = '\0';
    res->big = strdup(verdict);
    if (res->big != NULL)
        res->http_code = strstr(verdict, "\"accepted\":true") != NULL ? 200 : 422;
}

static void run_work_job(const struct work_job *job, struct work_result *res)
{
    memset(res, 0, sizeof *res);
    res->job_id = job->job_id;
    res->conn_idx = job->conn_idx;

    struct tt_sup_rep rep = {0};
    if (job->kind == JOB_LOG_REFUSAL) {
        (void)call_super_worker(TT_SUP_HTTP_REFUSAL, job->arg, &rep);
        res->job_id = 0;
        return;
    }

    if (job->kind == JOB_HISTORY) {
        res->big = build_history_json(strtol(job->arg, NULL, 10));
        res->http_code = res->big != NULL ? 200 : 500;
        if (res->big == NULL)
            snprintf(res->json, sizeof res->json, "{\"ok\":false,\"error\":\"History unavailable\"}");
        return;
    }
    if (job->kind == JOB_FACTS || job->kind == JOB_INSIGHTS_GET || job->kind == JOB_INSIGHT_POST) {
        run_ai_job(job, res);
        return;
    }

    if (job->kind == JOB_VERIFY_LEDGER) {
        if (call_super_worker(TT_SUP_VERIFY_LEDGER, NULL, &rep) == -1) {
            res->http_code = 500;
            snprintf(res->json, sizeof res->json, "{\"ok\":false,\"error\":\"Ledger verify unavailable\"}");
            return;
        }
        res->http_code = 200;
        if (rep.verify_ok)
            snprintf(res->json, sizeof res->json,
                     "{\"ok\":true,\"entries\":%" PRIu64 ",\"bad_entry\":null}", rep.entries);
        else
            snprintf(res->json, sizeof res->json,
                     "{\"ok\":false,\"entries\":%" PRIu64 ",\"bad_entry\":%" PRId64 "}",
                     rep.entries, rep.bad_entry);
        return;
    }

    const char *action = job->arg;
    int rc = 0;
    bool may_hold = false; /* C1: action can leave a held loosening */
    if (strcmp(action, "unfollow_on") == 0) {
        rc = write_device_cmd(TT_CONTROL, "unfollow on\n");
    } else if (strcmp(action, "unfollow_discreet") == 0) {
        rc = write_device_cmd(TT_CONTROL, "unfollow discreet\n");
        may_hold = true;
    } else if (strcmp(action, "unfollow_off") == 0) {
        rc = write_device_cmd(TT_CONTROL, "unfollow off\n");
        may_hold = true;
    } else if (strcmp(action, "cancel_request") == 0) {
        /* C1: locd's command is "cancel"; ENOENT means nothing is held. */
        rc = write_device_cmd(TT_CONTROL, "cancel\n");
        if (rc == -1 && errno == ENOENT) {
            res->http_code = 409;
            snprintf(res->json, sizeof res->json, "{\"ok\":false,\"error\":\"No pending request\"}");
            return;
        }
    } else if (strcmp(action, "obd_block") == 0) {
        rc = write_device_cmd(TT_OBD, "block 271\n");
    } else if (strcmp(action, "obd_unblock") == 0) {
        /* G1-C6: held by locd until the in-car confirm (uid 205). */
        rc = write_device_cmd(TT_CONTROL, "obd unblock 271\n");
        may_hold = true;
    } else if (strcmp(action, "crash") == 0) {
        rc = call_super_worker(TT_SUP_CRASH, NULL, &rep);
    } else if (strcmp(action, "kill_guardian") == 0) {
        int32_t gpid = 0;
        uint32_t before = 0;
        int64_t lms = -1, up = 1;
        read_super_snapshot(&gpid, &before, &lms, &up, 0);
        rc = call_super_worker(TT_SUP_KILL_GUARDIAN, NULL, &rep);
        if (rc == 0)
            wait_guardian_ready_worker(before + 1, true);
    } else if (strcmp(action, "cloud_noncompliant_on") == 0) {
        rc = call_super_worker(TT_SUP_CLOUD_NONCOMPLIANT, NULL, &rep);
    } else if (strcmp(action, "tamper_demo") == 0) {
        if (call_super_worker(TT_SUP_TAMPER_DEMO, NULL, &rep) == -1) {
            res->http_code = 500;
            snprintf(res->json, sizeof res->json, "{\"ok\":false,\"error\":\"Tamper demo failed\"}");
            return;
        }
        res->http_code = 200;
        snprintf(res->json, sizeof res->json,
                 "{\"ok\":true,\"verify\":{\"ok\":false,\"entries\":%" PRIu64
                 ",\"bad_entry\":%" PRId64 "}}",
                 rep.entries, rep.bad_entry);
        return;
    } else if (strcmp(action, "reset_demo") == 0) {
        rc = call_super_worker(TT_SUP_RESET_DEMO, NULL, &rep);
        if (rc == 0)
            wait_guardian_ready_worker(0, false);
        may_hold = true;
    } else {
        res->http_code = 400;
        snprintf(res->json, sizeof res->json, "{\"ok\":false,\"error\":\"Unknown control action\"}");
        return;
    }

    if (rc == -1) {
        if (errno == EBUSY) {
            res->http_code = 409;
            snprintf(res->json, sizeof res->json,
                     "{\"error\":\"busy\",\"message\":\"Another request is waiting for the in-car control.\"}");
            return;
        }
        res->http_code = 500;
        snprintf(res->json, sizeof res->json, "{\"ok\":false,\"error\":\"Control action failed\"}");
        return;
    }
    res->http_code = 200;
    /* D0-F02(a)/D6: tell the UI the change waits for the in-car confirm. */
    if (may_hold && loosening_held())
        snprintf(res->json, sizeof res->json, "{\"ok\":true,\"pending\":true}");
    else
        snprintf(res->json, sizeof res->json, "{\"ok\":true}");
}

static void *control_worker(void *arg)
{
    (void)arg;
    for (;;) {
        struct work_job job;
        if (pthread_mutex_lock(&work_mtx) != EOK)
            return NULL;
        while (!worker_stop && job_count == 0)
            (void)pthread_cond_wait(&work_cv, &work_mtx);
        if (worker_stop && job_count == 0) {
            (void)pthread_mutex_unlock(&work_mtx);
            return NULL;
        }
        job = pending_jobs[job_head];
        job_head = (job_head + 1) % WORK_QUEUE_CAP;
        --job_count;
        (void)pthread_mutex_unlock(&work_mtx);

        struct work_result res;
        run_work_job(&job, &res);
        free(job.payload);
        if (res.job_id == 0) {
            free(res.big);
            continue;
        }

        if (pthread_mutex_lock(&work_mtx) == EOK) {
            if (done_count < WORK_QUEUE_CAP) {
                size_t slot = (done_head + done_count) % WORK_QUEUE_CAP;
                done_jobs[slot] = res;
                ++done_count;
            } else {
                free(res.big);
            }
            (void)pthread_mutex_unlock(&work_mtx);
        }
        char byte = 'w';
        (void)write(wake_pipe[1], &byte, 1);
    }
}

static bool enqueue_job(size_t conn_idx, enum job_kind kind, const char *arg, uint64_t *id_out)
{
    bool ok = false;
    if (pthread_mutex_lock(&work_mtx) != EOK)
        return false;
    if (job_count < WORK_QUEUE_CAP) {
        uint64_t id = kind == JOB_LOG_REFUSAL ? 0 : next_job_id++;
        size_t slot = (job_head + job_count) % WORK_QUEUE_CAP;
        pending_jobs[slot] = (struct work_job){
            .job_id = id, .conn_idx = conn_idx, .kind = kind
        };
        if (arg != NULL)
            snprintf(pending_jobs[slot].arg, sizeof pending_jobs[slot].arg, "%s", arg);
        ++job_count;
        if (id_out != NULL)
            *id_out = id;
        ok = true;
        (void)pthread_cond_signal(&work_cv);
    }
    (void)pthread_mutex_unlock(&work_mtx);
    return ok;
}

/* T-AI-1: like enqueue_job, but hands a heap payload to the worker (owned on success). */
static bool enqueue_job_payload(size_t conn_idx, enum job_kind kind, char *payload, uint64_t *id_out)
{
    bool ok = false;
    if (pthread_mutex_lock(&work_mtx) != EOK)
        return false;
    if (job_count < WORK_QUEUE_CAP) {
        uint64_t id = next_job_id++;
        size_t slot = (job_head + job_count) % WORK_QUEUE_CAP;
        pending_jobs[slot] = (struct work_job){
            .job_id = id, .conn_idx = conn_idx, .kind = kind, .payload = payload
        };
        ++job_count;
        *id_out = id;
        ok = true;
        (void)pthread_cond_signal(&work_cv);
    }
    (void)pthread_mutex_unlock(&work_mtx);
    return ok;
}

static void drain_completed_jobs(int64_t now_ms)
{
    char sink[64];
    while (read(wake_pipe[0], sink, sizeof sink) > 0)
        ;
    poll_events_tail(false, now_ms);

    for (;;) {
        struct work_result res;
        bool has = false;
        if (pthread_mutex_lock(&work_mtx) == EOK) {
            if (done_count > 0) {
                res = done_jobs[done_head];
                done_head = (done_head + 1) % WORK_QUEUE_CAP;
                --done_count;
                has = true;
            }
            (void)pthread_mutex_unlock(&work_mtx);
        }
        if (!has)
            break;
        if (res.conn_idx < MAX_CONNS) {
            struct http_conn *c = &conns[res.conn_idx];
            if (c->state == CONN_PENDING_WORK && c->job_id == res.job_id)
                respond_json(c, res.http_code, res.big != NULL ? res.big : res.json, now_ms);
        }
        free(res.big);
    }
}

/* JSON parser accepting "action" at any key position in a top-level object (B-6). */
static const char *skip_ws(const char *p, const char *end)
{
    while (p < end && (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n'))
        ++p;
    return p;
}

static const char *parse_json_string(const char *p, const char *end, char *out, size_t cap)
{
    if (p >= end || *p != '"')
        return NULL;
    ++p;
    size_t len = 0;
    while (p < end && *p != '"') {
        unsigned char ch = (unsigned char)*p++;
        if (ch < 0x20 || ch == 0x7f)
            return NULL;
        if (ch == '\\') {
            if (p >= end)
                return NULL;
            unsigned char esc = (unsigned char)*p++;
            if (out != NULL)
                return NULL; /* Action tokens never contain escapes. */
            if (esc == 'u') {
                if ((size_t)(end - p) < 4)
                    return NULL;
                for (int i = 0; i < 4; ++i)
                    if (!isxdigit((unsigned char)p[i]))
                        return NULL;
                p += 4;
            }
            continue;
        }
        if (out != NULL) {
            if (len + 1 >= cap)
                return NULL;
            out[len++] = (char)ch;
        }
    }
    if (p >= end || *p != '"')
        return NULL;
    if (out != NULL)
        out[len] = '\0';
    return p + 1;
}

static const char *skip_json_value(const char *p, const char *end, int depth);
static const char *skip_json_array(const char *p, const char *end, int depth)
{
    if (depth > 8 || p >= end || *p != '[')
        return NULL;
    p = skip_ws(p + 1, end);
    if (p < end && *p == ']')
        return p + 1;
    for (;;) {
        p = skip_json_value(p, end, depth + 1);
        if (p == NULL)
            return NULL;
        p = skip_ws(p, end);
        if (p < end && *p == ']')
            return p + 1;
        if (p >= end || *p != ',')
            return NULL;
        p = skip_ws(p + 1, end);
    }
}

static const char *skip_json_object(const char *p, const char *end, int depth)
{
    if (depth > 8 || p >= end || *p != '{')
        return NULL;
    p = skip_ws(p + 1, end);
    if (p < end && *p == '}')
        return p + 1;
    for (;;) {
        p = parse_json_string(p, end, NULL, 0);
        if (p == NULL)
            return NULL;
        p = skip_ws(p, end);
        if (p >= end || *p != ':')
            return NULL;
        p = skip_json_value(skip_ws(p + 1, end), end, depth + 1);
        if (p == NULL)
            return NULL;
        p = skip_ws(p, end);
        if (p < end && *p == '}')
            return p + 1;
        if (p >= end || *p != ',')
            return NULL;
        p = skip_ws(p + 1, end);
    }
}

static const char *skip_json_value(const char *p, const char *end, int depth)
{
    p = skip_ws(p, end);
    if (p >= end)
        return NULL;
    if (*p == '"')
        return parse_json_string(p, end, NULL, 0);
    if (*p == '{')
        return skip_json_object(p, end, depth);
    if (*p == '[')
        return skip_json_array(p, end, depth);
    if ((size_t)(end - p) >= 4 && memcmp(p, "true", 4) == 0)
        return p + 4;
    if ((size_t)(end - p) >= 5 && memcmp(p, "false", 5) == 0)
        return p + 5;
    if ((size_t)(end - p) >= 4 && memcmp(p, "null", 4) == 0)
        return p + 4;
    if (*p == '-' || isdigit((unsigned char)*p)) {
        if (*p == '-')
            ++p;
        if (p >= end || !isdigit((unsigned char)*p))
            return NULL;
        while (p < end && (isdigit((unsigned char)*p) || *p == '.' ||
                           *p == 'e' || *p == 'E' || *p == '+' || *p == '-'))
            ++p;
        return p;
    }
    return NULL;
}

static bool parse_action_json(const char *body, size_t len, char out[32])
{
    if (memchr(body, '\0', len) != NULL)
        return false;
    const char *end = body + len;
    const char *p = skip_ws(body, end);
    if (p >= end || *p != '{')
        return false;
    p = skip_ws(p + 1, end);
    if (p < end && *p == '}')
        return false;

    bool found = false;
    for (;;) {
        char key[32];
        p = parse_json_string(p, end, key, sizeof key);
        if (p == NULL)
            return false;
        p = skip_ws(p, end);
        if (p >= end || *p != ':')
            return false;
        p = skip_ws(p + 1, end);
        if (strcmp(key, "action") == 0) {
            if (found)
                return false;
            p = parse_json_string(p, end, out, 32);
            if (p == NULL || out[0] == '\0')
                return false;
            found = true;
        } else {
            p = skip_json_value(p, end, 1);
            if (p == NULL)
                return false;
        }
        p = skip_ws(p, end);
        if (p < end && *p == '}') {
            p = skip_ws(p + 1, end);
            return found && p == end;
        }
        if (p >= end || *p != ',')
            return false;
        p = skip_ws(p + 1, end);
    }
}

static bool valid_known_action(const char *action)
{
    static const char *const allowed[] = {
        "unfollow_on", "unfollow_discreet", "unfollow_off", "cancel_request",
        "crash", "kill_guardian", "cloud_noncompliant_on",
        "obd_block", "obd_unblock", "tamper_demo", "reset_demo"
    };
    for (size_t i = 0; i < sizeof allowed / sizeof allowed[0]; ++i)
        if (strcmp(action, allowed[i]) == 0)
            return true;
    return false;
}

static void trim_ows(char *s)
{
    size_t len = strlen(s);
    while (len > 0 && (s[len - 1] == ' ' || s[len - 1] == '\t'))
        s[--len] = '\0';
}

/* G0-04 / B-1 allowlist: Host must be localhost[:port] or 127.0.0.1[:port];
 * Origin is required and must be http://<an allowlisted host> (N1, G1-01); Content-Type must be
 * application/json; X-Telltale-Driver must be 1. */
static bool allowed_loopback_host(const char *host)
{
    size_t prefix = 0;
    if (strncasecmp(host, "localhost", 9) == 0)
        prefix = 9;
    else if (strncmp(host, "127.0.0.1", 9) == 0)
        prefix = 9;
    else
        return false;

    if (host[prefix] == '\0')
        return true;
    if (host[prefix] != ':')
        return false;
    const char *port = host + prefix + 1;
    if (*port == '\0')
        return false;
    unsigned long pval = 0;
    for (size_t i = 0; port[i] != '\0'; ++i) {
        if (!isdigit((unsigned char)port[i]))
            return false;
        pval = pval * 10 + (unsigned long)(port[i] - '0');
        if (pval > 65535)
            return false;
    }
    return pval >= 1 && pval <= 65535;
}

struct req_headers {
    bool has_host, dup_host;
    bool has_origin, dup_origin;
    bool has_ctype, dup_ctype;
    bool has_driver, dup_driver;
    bool has_last_id;
    bool conn_close; /* G1-C5 */
    char host[128];
    char origin[192];
    char ctype[128];
    char driver[32];
    char last_id[64];
};

/* G1-01 (AUDIT-G1-M2): a FIXED Host allowlist, applied to every request, and
 * the same list for Origin on POST. Comparing Origin with the request's own
 * Host let DNS rebinding through (Host = Origin = evil.example). Defaults are
 * the in-guest names on our port; deploy.sh adds the QEMU-forwarded names in
 * TT_HOME/http_hosts (one "host:port" per line), read once at startup. */
enum { ALLOW_MAX = 8 };
static char allow_hosts[ALLOW_MAX][64];
static size_t allow_count;

static void allow_host(const char *h)
{
    size_t n = strlen(h);
    if (n == 0 || n >= sizeof allow_hosts[0] || allow_count == ALLOW_MAX || !allowed_loopback_host(h))
        return; /* only loopback names with an explicit port can be configured */
    if (strchr(h, ':') == NULL)
        return;
    snprintf(allow_hosts[allow_count++], sizeof allow_hosts[0], "%s", h);
}

static void load_host_allowlist(void)
{
    char d[32];
    snprintf(d, sizeof d, "localhost:%d", TT_HTTP_PORT);
    allow_host(d);
    snprintf(d, sizeof d, "127.0.0.1:%d", TT_HTTP_PORT);
    allow_host(d);
    char buf[512];
    ssize_t n = read_small_file(TT_HOME "/http_hosts", buf, sizeof buf);
    if (n > 0) {
        for (char *line = strtok(buf, "\r\n"); line != NULL; line = strtok(NULL, "\r\n"))
            allow_host(line);
    }
    for (size_t i = 0; i < allow_count; ++i)
        fprintf(stderr, "tt_httpd: allowed Host/Origin %s\n", allow_hosts[i]);
}

static bool host_allowed(const char *h)
{
    for (size_t i = 0; i < allow_count; ++i)
        if (strcasecmp(h, allow_hosts[i]) == 0)
            return true;
    return false;
}

static const char *check_g0_04(const struct req_headers *h, const char **log_tag)
{
    if (!h->has_host || h->dup_host || !host_allowed(h->host)) {
        *log_tag = "bad-host";
        return "Untrusted or missing Host header";
    }
    if (h->dup_origin) {
        *log_tag = "dup-origin";
        return "Duplicate Origin header";
    }
    /* N1 (G1-integration-r1, Captain's ruling): Origin is REQUIRED on every
     * control POST. Browsers always send it on POST; a request without one is
     * not from our same-origin dashboard. */
    if (!h->has_origin) {
        *log_tag = "missing-origin";
        return "Missing Origin header";
    }
    {
        if (strncasecmp(h->origin, "http://", 7) != 0) {
            *log_tag = "bad-origin-scheme";
            return "Disallowed Origin header";
        }
        const char *ohost = h->origin + 7;
        if (strchr(ohost, '/') != NULL || strchr(ohost, '@') != NULL ||
            !host_allowed(ohost)) { /* G1-01: same fixed list, not "equals Host" */
            *log_tag = "foreign-origin";
            return "Foreign Origin rejected";
        }
    }
    if (!h->has_ctype || h->dup_ctype ||
        strncasecmp(h->ctype, "application/json", 16) != 0 ||
        (h->ctype[16] != '\0' && h->ctype[16] != ';' &&
         h->ctype[16] != ' ' && h->ctype[16] != '\t')) {
        *log_tag = "bad-content-type";
        return "Content-Type application/json required";
    }
    if (!h->has_driver || h->dup_driver || strcmp(h->driver, "1") != 0) {
        *log_tag = "missing-driver-hdr";
        return "Missing X-Telltale-Driver: 1 header";
    }
    return NULL;
}

static size_t conn_index(const struct http_conn *c)
{
    return (size_t)(c - conns);
}

static void handle_verify_ledger(struct http_conn *c, int64_t now_ms)
{
    uint64_t jid = 0;
    if (!enqueue_job(conn_index(c), JOB_VERIFY_LEDGER, NULL, &jid)) {
        respond_error(c, 503, NULL, "Control queue busy", now_ms);
        return;
    }
    c->state = CONN_PENDING_WORK;
    c->job_id = jid;
    c->deadline_ms = now_ms + WORK_TIMEOUT_MS;
}

static void handle_post_control(struct http_conn *c, const struct req_headers *hdrs,
                                const char *body, size_t len, int64_t now_ms)
{
    const char *tag = "g0-04";
    const char *deny = check_g0_04(hdrs, &tag);
    if (deny != NULL) {
        (void)enqueue_job(0, JOB_LOG_REFUSAL, tag, NULL);
        respond_error(c, 403, NULL, deny, now_ms);
        return;
    }

    char action[32];
    if (!parse_action_json(body, len, action)) {
        respond_error(c, 400, NULL, "Invalid JSON control payload", now_ms);
        return;
    }
    if (!valid_known_action(action)) {
        respond_error(c, 400, NULL, "Unknown control action", now_ms);
        return;
    }

    uint64_t jid = 0;
    if (!enqueue_job(conn_index(c), JOB_CONTROL_ACTION, action, &jid)) {
        respond_error(c, 503, NULL, "Control queue busy", now_ms);
        return;
    }
    c->state = CONN_PENDING_WORK;
    c->job_id = jid;
    c->deadline_ms = now_ms + WORK_TIMEOUT_MS;
}

/* T-AI-1: GET /api/facts and GET /api/insights run on the worker (tt_detect
 * verifies the ledger on every read, so never on the poll() thread, C8). */
static void handle_ai_get(struct http_conn *c, enum job_kind kind, int64_t now_ms)
{
    uint64_t jid = 0;
    if (!enqueue_job_payload(conn_index(c), kind, NULL, &jid)) {
        respond_error(c, 503, NULL, "Control queue busy", now_ms);
        return;
    }
    c->state = CONN_PENDING_WORK;
    c->job_id = jid;
    c->deadline_ms = now_ms + WORK_TIMEOUT_MS;
}

/* Decodes the top-level "text" string of {"text":"..."} (JSON escapes \" \\ \/
 * \n \t \r and \u00XX). Any other key is ignored. Returns false if absent. */
/* R3F-06 (Codex-1): the body must be exactly {"text":"<ASCII string>"} with
 * optional whitespace: no other keys, no trailing data, no second "text". */
static bool parse_insight_text(const char *body, size_t len, char *out, size_t cap)
{
    const char *end = body + len;
    const char *k = skip_ws(body, end);
    if (k >= end || *k != '{')
        return false;
    k = skip_ws(k + 1, end);
    if (end - k < 6 || memcmp(k, "\"text\"", 6) != 0)
        return false;
    k = skip_ws(k + 6, end);
    if (k >= end || *k != ':')
        return false;
    k = skip_ws(k + 1, end);
    if (k >= end || *k != '"')
        return false;
    size_t o = 0;
    for (const char *p = k + 1; p < end; ++p) {
        if (o + 2 >= cap)
            return false;
        unsigned char ch = (unsigned char)*p;
        if (ch == '"') {
            out[o] = '\0';
            const char *t = skip_ws(p + 1, end);
            if (t >= end || *t != '}' || skip_ws(t + 1, end) != end)
                return false; /* exactly one key, then the closing brace */
            return o > 0;
        }
        if (ch < 0x20 || ch >= 0x7f)
            return false; /* R2-01: ASCII only - raw UTF-8 (٤٧, ４７, ², en dash) is refused */
        if (ch != '\\') {
            out[o++] = (char)ch;
            continue;
        }
        if (++p >= end)
            return false;
        switch (*p) {
        case '"': out[o++] = '"'; break;
        case '\\': out[o++] = '\\'; break;
        case '/': out[o++] = '/'; break;
        case 'n': out[o++] = ' '; break;
        case 't': out[o++] = ' '; break;
        case 'r': out[o++] = ' '; break;
        case 'u': {
            if (end - p < 5)
                return false;
            unsigned v = 0;
            for (int i = 1; i <= 4; ++i) {
                if (!isxdigit((unsigned char)p[i]))
                    return false;
                v = v * 16 + (unsigned)(isdigit((unsigned char)p[i]) ? p[i] - '0' : (tolower((unsigned char)p[i]) - 'a' + 10));
            }
            if (v < 0x20 || v > 0x7e)
                return false; /* ASCII only: the referee sees exactly what is shown */
            out[o++] = (char)v;
            p += 4;
            break;
        }
        default:
            return false;
        }
    }
    return false;
}

static void handle_post_insight(struct http_conn *c, const struct req_headers *hdrs,
                                const char *body, size_t len, int64_t now_ms)
{
    const char *tag = "g0-04";
    const char *deny = check_g0_04(hdrs, &tag);
    if (deny != NULL) {
        (void)enqueue_job(0, JOB_LOG_REFUSAL, tag, NULL);
        respond_error(c, 403, NULL, deny, now_ms);
        return;
    }
    char text[601];
    if (!parse_insight_text(body, len, text, sizeof text)) {
        respond_error(c, 400, NULL, "Expected {\"text\":\"...\"} (ASCII, <= 600 chars)", now_ms);
        return;
    }
    /* Insights from HTTP are always source=ai; rules insights exist only on QNX. */
    char *payload = malloc(strlen(text) + 16);
    if (payload == NULL) {
        respond_error(c, 500, NULL, "Out of memory", now_ms);
        return;
    }
    sprintf(payload, "source=ai\n%s", text);
    uint64_t jid = 0;
    if (!enqueue_job_payload(conn_index(c), JOB_INSIGHT_POST, payload, &jid)) {
        free(payload);
        respond_error(c, 503, NULL, "Control queue busy", now_ms);
        return;
    }
    c->state = CONN_PENDING_WORK;
    c->job_id = jid;
    c->deadline_ms = now_ms + WORK_TIMEOUT_MS;
}

static bool parse_u64_strict(const char *s, uint64_t *out)
{
    while (*s == ' ' || *s == '\t')
        ++s;
    if (*s == '\0' || !isdigit((unsigned char)*s))
        return false;
    uint64_t val = 0;
    while (isdigit((unsigned char)*s)) {
        unsigned d = (unsigned)(*s - '0');
        if (val > (UINT64_MAX - d) / 10)
            return false;
        val = val * 10 + d;
        ++s;
    }
    while (*s == ' ' || *s == '\t')
        ++s;
    if (*s != '\0')
        return false;
    *out = val;
    return true;
}

static void handle_get_events(struct http_conn *c, const char *last_event_hdr, int64_t now_ms)
{
    if (active_sse_count() >= MAX_SSE_CLIENTS) {
        respond_error(c, 503, NULL, "SSE client limit reached", now_ms);
        return;
    }
    char *buf = malloc(SSE_OUT_CAP);
    if (buf == NULL) {
        respond_error(c, 500, NULL, "Out of memory", now_ms);
        return;
    }
    free(c->out_buf);
    c->out_buf = buf;
    c->out_cap = SSE_OUT_CAP;
    c->out_len = 0;
    c->out_sent = 0;
    c->state = CONN_SSE;
    c->deadline_ms = now_ms + SSE_IDLE_MS;

    static const char sse_hdr[] =
        "HTTP/1.1 200 OK\r\n"
        "Content-Type: text/event-stream; charset=utf-8\r\n"
        "Cache-Control: no-cache, no-transform\r\n"
        "Connection: keep-alive\r\n"
        "X-Accel-Buffering: no\r\n\r\n"
        "retry: 1500\n: connected\n\n";
    (void)sse_queue_raw(c, sse_hdr, sizeof sse_hdr - 1);

    uint64_t after_id = 0;
    if (last_event_hdr != NULL && parse_u64_strict(last_event_hdr, &after_id)) {
        for (size_t i = 0; i < sse_ring_count; ++i) {
            const struct sse_item *item = &sse_ring[(sse_ring_head + i) % SSE_RING_CAP];
            if (item->id > after_id) {
                char frame[640];
                int flen = snprintf(frame, sizeof frame,
                                    "id: %" PRIu64 "\nevent: %s\ndata: %s\n\n",
                                    item->id, item->type, item->data);
                if (flen > 0 && (size_t)flen < sizeof frame)
                    (void)sse_queue_raw(c, frame, (size_t)flen);
            }
        }
    }
    flush_conn(c, now_ms);
}

static const char *mime_for_path(const char *path)
{
    const char *dot = strrchr(path, '.');
    if (dot == NULL)
        return "application/octet-stream";
    if (strcasecmp(dot, ".html") == 0) return "text/html; charset=utf-8";
    if (strcasecmp(dot, ".js") == 0 || strcasecmp(dot, ".mjs") == 0)
        return "application/javascript; charset=utf-8";
    if (strcasecmp(dot, ".css") == 0) return "text/css; charset=utf-8";
    if (strcasecmp(dot, ".svg") == 0) return "image/svg+xml";
    if (strcasecmp(dot, ".json") == 0) return "application/json; charset=utf-8";
    if (strcasecmp(dot, ".png") == 0) return "image/png";
    if (strcasecmp(dot, ".ico") == 0) return "image/x-icon";
    if (strcasecmp(dot, ".woff2") == 0) return "font/woff2";
    return "application/octet-stream";
}

static int hex_digit(char ch)
{
    if (ch >= '0' && ch <= '9') return ch - '0';
    if (ch >= 'a' && ch <= 'f') return ch - 'a' + 10;
    if (ch >= 'A' && ch <= 'F') return ch - 'A' + 10;
    return -1;
}

static bool sanitize_path(const char *raw, char out[256], int *err_code)
{
    if (raw[0] != '/' || raw[1] == '/') {
        *err_code = 400;
        return false;
    }
    if (strstr(raw, "..") != NULL || strchr(raw, '\\') != NULL) {
        *err_code = 403;
        return false;
    }
    size_t olen = 0;
    for (size_t i = 0; raw[i] != '\0'; ++i) {
        unsigned char ch = (unsigned char)raw[i];
        if (ch == '%') {
            int hi = hex_digit(raw[i + 1]);
            int lo = hi >= 0 ? hex_digit(raw[i + 2]) : -1;
            if (hi < 0 || lo < 0) {
                *err_code = 400;
                return false;
            }
            unsigned char decoded = (unsigned char)((hi << 4) | lo);
            if (decoded < 0x20 || decoded >= 0x7f || decoded == '/' ||
                decoded == '\\' || decoded == '%') {
                *err_code = decoded == 0 ? 400 : 403;
                return false;
            }
            ch = decoded;
            i += 2;
        } else if (ch < 0x20 || ch >= 0x7f) {
            *err_code = 400;
            return false;
        }
        if (olen + 1 >= 256) {
            *err_code = 400;
            return false;
        }
        out[olen++] = (char)ch;
    }
    out[olen] = '\0';
    if (strstr(out, "..") != NULL || strstr(out, "//") != NULL) {
        *err_code = 403;
        return false;
    }
    return true;
}

static void handle_static(struct http_conn *c, const char *clean_path, int64_t now_ms)
{
    char root_real[PATH_MAX];
    if (realpath(TT_WEB_DIR, root_real) == NULL) {
        respond_error(c, 404, NULL, "Web assets not deployed", now_ms);
        return;
    }
    const char *rel = strcmp(clean_path, "/") == 0 ? "index.html" : clean_path + 1;
    char candidate[PATH_MAX];
    int n = snprintf(candidate, sizeof candidate, "%s/%s", root_real, rel);
    if (n <= 0 || (size_t)n >= sizeof candidate) {
        respond_error(c, 400, NULL, "Path too long", now_ms);
        return;
    }
    char file_real[PATH_MAX];
    if (realpath(candidate, file_real) == NULL) {
        respond_error(c, 404, NULL, "Not found", now_ms);
        return;
    }
    size_t root_len = strlen(root_real);
    if (strncmp(file_real, root_real, root_len) != 0 || file_real[root_len] != '/') {
        respond_error(c, 403, NULL, "Forbidden", now_ms);
        return;
    }

    int fd = open(file_real, O_RDONLY | O_CLOEXEC | O_NOFOLLOW);
    if (fd == -1) {
        respond_error(c, 404, NULL, "Not found", now_ms);
        return;
    }
    struct stat st;
    if (fstat(fd, &st) == -1 || !S_ISREG(st.st_mode) || st.st_size < 0 ||
        st.st_size > 2 * 1024 * 1024) {
        (void)close(fd);
        respond_error(c, 403, NULL, "Not a regular asset", now_ms);
        return;
    }
    size_t fsize = (size_t)st.st_size;
    unsigned char *content = malloc(fsize > 0 ? fsize : 1);
    if (content == NULL) {
        (void)close(fd);
        respond_error(c, 500, NULL, "Out of memory", now_ms);
        return;
    }
    if (fsize > 0 && tt_read_exact(fd, content, fsize) == -1) {
        free(content);
        (void)close(fd);
        respond_error(c, 500, NULL, "Read asset failed", now_ms);
        return;
    }
    (void)close(fd);
    respond_bytes(c, 200, mime_for_path(file_real), NULL, content, fsize, now_ms);
    free(content);
}

static bool is_token_word(const char *s, size_t len)
{
    if (len == 0 || len > 16)
        return false;
    for (size_t i = 0; i < len; ++i)
        if (!isupper((unsigned char)s[i]))
            return false;
    return true;
}

static void dispatch_http(struct http_conn *c, int64_t now_ms)
{
    char *hdr_end = c->in_buf + c->header_len - 4;
    *hdr_end = '\0';

    char *line_end = strstr(c->in_buf, "\r\n");
    if (line_end == NULL) {
        respond_error(c, 400, NULL, "Malformed request line", now_ms);
        return;
    }
    *line_end = '\0';

    char *sp1 = strchr(c->in_buf, ' ');
    char *sp2 = sp1 ? strchr(sp1 + 1, ' ') : NULL;
    if (sp1 == NULL || sp2 == NULL || strchr(sp2 + 1, ' ') != NULL) {
        respond_error(c, 400, NULL, "Malformed request line", now_ms);
        return;
    }
    *sp1 = '\0';
    *sp2 = '\0';
    const char *method = c->in_buf;
    char *target = sp1 + 1;
    const char *version = sp2 + 1;

    if (strcmp(version, "HTTP/1.1") != 0 && strcmp(version, "HTTP/1.0") != 0) {
        respond_error(c, 400, NULL, "Unsupported HTTP version", now_ms);
        return;
    }
    bool is_get = strcmp(method, "GET") == 0;
    bool is_post = strcmp(method, "POST") == 0;
    if (!is_get && !is_post) {
        if (is_token_word(method, strlen(method)))
            respond_error(c, 405, "Allow: GET, POST\r\n", "Method not allowed", now_ms);
        else
            respond_error(c, 400, NULL, "Invalid method", now_ms);
        return;
    }

    struct req_headers hdrs = {0};
    char *cursor = line_end + 2;
    while (cursor < hdr_end && *cursor != '\0') {
        char *next = strstr(cursor, "\r\n");
        if (next != NULL)
            *next = '\0';
        char *colon = strchr(cursor, ':');
        if (colon == NULL) {
            respond_error(c, 400, NULL, "Malformed header", now_ms);
            return;
        }
        *colon = '\0';
        const char *val = colon + 1;
        while (*val == ' ' || *val == '\t')
            ++val;

        if (strcasecmp(cursor, "Host") == 0) {
            if (hdrs.has_host)
                hdrs.dup_host = true;
            hdrs.has_host = true;
            snprintf(hdrs.host, sizeof hdrs.host, "%s", val);
            trim_ows(hdrs.host);
        } else if (strcasecmp(cursor, "Connection") == 0) { /* G1-C5 */
            hdrs.conn_close = strcasestr(val, "close") != NULL;
        } else if (strcasecmp(cursor, "Origin") == 0) {
            if (hdrs.has_origin)
                hdrs.dup_origin = true;
            hdrs.has_origin = true;
            snprintf(hdrs.origin, sizeof hdrs.origin, "%s", val);
            trim_ows(hdrs.origin);
        } else if (strcasecmp(cursor, "Content-Type") == 0) {
            if (hdrs.has_ctype)
                hdrs.dup_ctype = true;
            hdrs.has_ctype = true;
            snprintf(hdrs.ctype, sizeof hdrs.ctype, "%s", val);
            trim_ows(hdrs.ctype);
        } else if (strcasecmp(cursor, "X-Telltale-Driver") == 0) {
            if (hdrs.has_driver)
                hdrs.dup_driver = true;
            hdrs.has_driver = true;
            snprintf(hdrs.driver, sizeof hdrs.driver, "%s", val);
            trim_ows(hdrs.driver);
        } else if (strcasecmp(cursor, "Last-Event-ID") == 0) {
            hdrs.has_last_id = true;
            snprintf(hdrs.last_id, sizeof hdrs.last_id, "%s", val);
            trim_ows(hdrs.last_id);
        }
        if (next == NULL)
            break;
        cursor = next + 2;
    }
    /* G1-C5: HTTP/1.1 defaults to persistent connections unless the client
     * says "Connection: close"; HTTP/1.0 is always closed. */
    c->keep_alive = strcmp(version, "HTTP/1.1") == 0 && !hdrs.conn_close;

    char *qmark = strchr(target, '?');
    const char *query = NULL;
    if (qmark != NULL) {
        *qmark = '\0';
        query = qmark + 1;
    }

    char clean_path[256];
    int path_err = 400;
    if (!sanitize_path(target, clean_path, &path_err)) {
        respond_error(c, path_err, NULL, "Invalid request path", now_ms);
        return;
    }

    /* G1-01 (AUDIT-G1-M2; G1-C4): the Host check guards EVERY request (GET,
     * SSE, static files). T-AI-1 keeps the stricter FIXED allowlist (loopback
     * names on our port plus the forwarded names in http_hosts), which also
     * refuses every name main's loopback check refused. */
    if (!hdrs.has_host || hdrs.dup_host || !host_allowed(hdrs.host)) {
        (void)enqueue_job(0, JOB_LOG_REFUSAL, "bad-host", NULL);
        respond_error(c, 403, NULL, "Untrusted or missing Host header", now_ms);
        return;
    }

    const char *body = c->in_buf + c->header_len;
    if (strcmp(clean_path, "/api/insights") == 0 && is_post) { /* T-AI-1 */
        handle_post_insight(c, &hdrs, body, c->content_len, now_ms);
        return;
    }
    if (strcmp(clean_path, "/api/control") == 0) {
        if (!is_post) {
            respond_error(c, 405, "Allow: POST\r\n", "Method not allowed", now_ms);
            return;
        }
        handle_post_control(c, &hdrs, body, c->content_len, now_ms);
        return;
    }

    if (!is_get) {
        /* R3A-10: outside /api/ there is no route for any other method (no
         * mock route on QNX), so answer 404; /api/ GET resources answer 405. */
        if (strncmp(clean_path, "/api/", 5) != 0)
            respond_error(c, 404, NULL, "Not found", now_ms);
        else
            respond_error(c, 405, "Allow: GET\r\n", "Method not allowed", now_ms);
        return;
    }

    if (strcmp(clean_path, "/api/state") == 0)
        handle_get_state(c, now_ms);
    else if (strcmp(clean_path, "/api/events") == 0)
        handle_get_events(c, hdrs.has_last_id ? hdrs.last_id : NULL, now_ms);
    else if (strcmp(clean_path, "/api/ledger") == 0)
        handle_get_ledger(c, now_ms);
    else if (strcmp(clean_path, "/api/ledger/verify") == 0)
        handle_verify_ledger(c, now_ms);
    else if (strcmp(clean_path, "/api/history") == 0)
        handle_get_history(c, query, now_ms);
    else if (strcmp(clean_path, "/api/facts") == 0) /* T-AI-1 */
        handle_ai_get(c, JOB_FACTS, now_ms);
    else if (strcmp(clean_path, "/api/insights") == 0) /* T-AI-1 */
        handle_ai_get(c, JOB_INSIGHTS_GET, now_ms);
    else
        handle_static(c, clean_path, now_ms);
}

static void inspect_headers(struct http_conn *c, int64_t now_ms)
{
    if (memchr(c->in_buf, '\0', c->in_len) != NULL) {
        respond_error(c, 400, NULL, "NUL byte in request", now_ms);
        return;
    }
    c->in_buf[c->in_len] = '\0';
    char *end = strstr(c->in_buf, "\r\n\r\n");
    if (end == NULL) {
        if (c->in_len >= MAX_HEADER_BYTES)
            respond_error(c, 431, NULL, "Request headers exceed 8 KB limit", now_ms);
        return;
    }
    size_t hlen = (size_t)(end - c->in_buf) + 4;
    if (hlen > MAX_HEADER_BYTES) {
        respond_error(c, 431, NULL, "Request headers exceed 8 KB limit", now_ms);
        return;
    }
    c->headers_done = true;
    c->header_len = hlen;

    bool is_post = strncmp(c->in_buf, "POST ", 5) == 0;
    bool has_cl = false;
    uint64_t cl_val = 0;

    const char *p = strstr(c->in_buf, "\r\n");
    while (p != NULL && p < end) {
        p += 2;
        if (p >= end)
            break;
        const char *eol = strstr(p, "\r\n");
        if (eol == NULL || eol > end)
            eol = end;
        if ((size_t)(eol - p) >= 18 && strncasecmp(p, "Transfer-Encoding:", 18) == 0) {
            respond_error(c, 400, NULL, "Transfer-Encoding not supported", now_ms);
            return;
        }
        if ((size_t)(eol - p) >= 15 && strncasecmp(p, "Content-Length:", 15) == 0) {
            if (has_cl) {
                respond_error(c, 400, NULL, "Duplicate Content-Length", now_ms);
                return;
            }
            char num[64];
            size_t vlen = (size_t)(eol - (p + 15));
            if (vlen >= sizeof num) {
                respond_error(c, 400, NULL, "Invalid Content-Length", now_ms);
                return;
            }
            memcpy(num, p + 15, vlen);
            num[vlen] = '\0';
            if (!parse_u64_strict(num, &cl_val)) {
                respond_error(c, 400, NULL, "Invalid Content-Length", now_ms);
                return;
            }
            if (cl_val > MAX_BODY_BYTES) {
                respond_error(c, 413, NULL, "Request body exceeds 4 KB limit", now_ms);
                return;
            }
            has_cl = true;
        }
        p = eol;
    }

    if (is_post && !has_cl) {
        respond_error(c, 411, NULL, "Content-Length required", now_ms);
        return;
    }
    c->content_len = (size_t)cl_val;
    if (c->in_len > c->header_len + c->content_len) {
        respond_error(c, 400, NULL, "Unexpected trailing request bytes", now_ms);
        return;
    }
    if (c->in_len == c->header_len + c->content_len)
        dispatch_http(c, now_ms);
}

static void read_conn(struct http_conn *c, int64_t now_ms)
{
    for (;;) {
        size_t space = sizeof c->in_buf - 1 - c->in_len;
        if (space == 0) {
            respond_error(c, 413, NULL, "Request exceeds size limit", now_ms);
            return;
        }
        ssize_t n = recv(c->fd, c->in_buf + c->in_len, space, 0);
        if (n == -1) {
            if (errno == EINTR)
                continue;
            if (errno == EAGAIN || errno == EWOULDBLOCK)
                return;
            close_conn(c);
            return;
        }
        if (n == 0) {
            close_conn(c);
            return;
        }
        c->in_len += (size_t)n;
        if (!c->headers_done) {
            inspect_headers(c, now_ms);
            if (c->state != CONN_READING)
                return;
        } else {
            if (c->in_len > c->header_len + c->content_len) {
                respond_error(c, 400, NULL, "Request body exceeds Content-Length", now_ms);
                return;
            }
            if (c->in_len == c->header_len + c->content_len) {
                dispatch_http(c, now_ms);
                return;
            }
        }
    }
}

static void read_idle_eof(struct http_conn *c)
{
    char sink[128];
    for (;;) {
        ssize_t n = recv(c->fd, sink, sizeof sink, 0);
        if (n == -1) {
            if (errno == EINTR)
                continue;
            if (errno == EAGAIN || errno == EWOULDBLOCK)
                return;
            close_conn(c);
            return;
        }
        if (n == 0) {
            close_conn(c);
            return;
        }
    }
}

static void accept_clients(int listen_fd, int64_t now_ms)
{
    for (;;) {
        int client = accept(listen_fd, NULL, NULL);
        if (client == -1) {
            if (errno == EINTR)
                continue;
            if (errno == EAGAIN || errno == EWOULDBLOCK)
                return;
            perror("accept HTTP client");
            return;
        }
        int keepalive = 1;
        (void)setsockopt(client, SOL_SOCKET, SO_KEEPALIVE, &keepalive, sizeof keepalive);
        if (fcntl(client, F_SETFD, FD_CLOEXEC) == -1 ||
            fcntl(client, F_SETFL, O_NONBLOCK) == -1) {
            (void)close(client);
            continue;
        }
        struct http_conn *slot = NULL;
        for (size_t i = 0; i < MAX_CONNS; ++i) {
            if (conns[i].state == CONN_UNUSED) {
                slot = &conns[i];
                break;
            }
        }
        if (slot == NULL) {
            static const char busy[] =
                "HTTP/1.1 503 Service Unavailable\r\n"
                "Content-Type: application/json\r\n"
                "Content-Length: 34\r\n"
                "Connection: close\r\n\r\n"
                "{\"ok\":false,\"error\":\"Server busy\"}";
            (void)send(client, busy, sizeof busy - 1, 0);
            (void)close(client);
            continue;
        }
        memset(slot, 0, sizeof *slot);
        slot->fd = client;
        slot->state = CONN_READING;
        slot->deadline_ms = now_ms + CONN_TIMEOUT_MS;
    }
}

int main(void)
{
    if (geteuid() == 0 || getuid() == 0) {
        fprintf(stderr, "tt_httpd: must run unprivileged as uid %d, never root\n", TT_DRIVER);
        return EXIT_FAILURE;
    }
    load_host_allowlist(); /* G1-01 */
    const char *tz_env = getenv("TT_UTC_OFFSET_MIN");
    if (tz_env != NULL) {
        char *end = NULL;
        long parsed = strtol(tz_env, &end, 10);
        if (end != tz_env && *end == '\0' && parsed >= -840 && parsed <= 840)
            utc_offset_min = (int)parsed;
    }

    if (signal(SIGPIPE, SIG_IGN) == SIG_ERR) {
        perror("ignore SIGPIPE");
        return EXIT_FAILURE;
    }
    struct sigaction sa = {.sa_handler = on_term};
    if (sigemptyset(&sa.sa_mask) == -1 ||
        sigaction(SIGTERM, &sa, NULL) == -1 ||
        sigaction(SIGINT, &sa, NULL) == -1) {
        perror("configure HTTP signals");
        return EXIT_FAILURE;
    }

    if (pipe(wake_pipe) == -1 ||
        fcntl(wake_pipe[0], F_SETFD, FD_CLOEXEC) == -1 ||
        fcntl(wake_pipe[1], F_SETFD, FD_CLOEXEC) == -1 ||
        fcntl(wake_pipe[0], F_SETFL, O_NONBLOCK) == -1 ||
        fcntl(wake_pipe[1], F_SETFL, O_NONBLOCK) == -1) {
        perror("create HTTP worker wake pipe");
        return EXIT_FAILURE;
    }

    pthread_t worker;
    int tstatus = pthread_create(&worker, NULL, control_worker, NULL);
    if (tstatus != EOK) {
        fprintf(stderr, "tt_httpd: pthread_create: %s\n", strerror(tstatus));
        return EXIT_FAILURE;
    }

    for (size_t i = 0; i < MAX_CONNS; ++i)
        conns[i].fd = -1;

    int listen_fd = socket(AF_INET, SOCK_STREAM, 0);
    if (listen_fd == -1) {
        perror("create HTTP socket");
        return EXIT_FAILURE;
    }
    int yes = 1;
    if (setsockopt(listen_fd, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof yes) == -1 ||
        fcntl(listen_fd, F_SETFD, FD_CLOEXEC) == -1 ||
        fcntl(listen_fd, F_SETFL, O_NONBLOCK) == -1) {
        perror("configure HTTP socket");
        (void)close(listen_fd);
        return EXIT_FAILURE;
    }
    /* G0-04 / B-7 rationale: QEMU user-mode networking (hostfwd=tcp:127.0.0.1:9090-:9090)
     * forwards host loopback traffic into the guest's virtual NIC (10.0.2.15), not
     * guest 127.0.0.1, so the guest listener must bind INADDR_ANY. Host exposure is
     * confined to 127.0.0.1 by QEMU, and POST /api/control enforces loopback Host,
     * matching Origin, Content-Type: application/json, and X-Telltale-Driver: 1. */
    struct sockaddr_in addr = {
        .sin_family = AF_INET,
        .sin_addr.s_addr = htonl(INADDR_ANY),
        .sin_port = htons(TT_HTTP_PORT)
    };
    if (bind(listen_fd, (struct sockaddr *)&addr, sizeof addr) == -1 ||
        listen(listen_fd, 64) == -1) {
        perror("bind or listen on HTTP port");
        (void)close(listen_fd);
        return EXIT_FAILURE;
    }

    poll_events_tail(true, 0);
    int64_t last_hb = tt_ms(CLOCK_MONOTONIC);
    if (last_hb < 0)
        last_hb = 0;

    while (!stop_requested) {
        struct pollfd pfds[2 + MAX_CONNS];
        size_t map[2 + MAX_CONNS];
        nfds_t nfds = 0;

        pfds[nfds] = (struct pollfd){.fd = listen_fd, .events = POLLIN};
        map[nfds++] = SIZE_MAX;
        pfds[nfds] = (struct pollfd){.fd = wake_pipe[0], .events = POLLIN};
        map[nfds++] = SIZE_MAX - 1;

        for (size_t i = 0; i < MAX_CONNS; ++i) {
            if (conns[i].state == CONN_UNUSED)
                continue;
            short ev = 0;
            if (conns[i].state == CONN_READING || conns[i].state == CONN_PENDING_WORK)
                ev = POLLIN;
            else if (conns[i].state == CONN_WRITING)
                ev = POLLOUT;
            else if (conns[i].state == CONN_SSE)
                ev = (short)(POLLIN | (conns[i].out_sent < conns[i].out_len ? POLLOUT : 0));
            pfds[nfds] = (struct pollfd){.fd = conns[i].fd, .events = ev};
            map[nfds++] = i;
        }

        int ready = poll(pfds, nfds, 100);
        if (ready == -1 && errno != EINTR) {
            perror("poll HTTP sockets");
            break;
        }

        int64_t now_ms = tt_ms(CLOCK_MONOTONIC);
        if (now_ms < 0)
            now_ms = last_hb;

        if (ready > 0 && (pfds[0].revents & POLLIN) != 0)
            accept_clients(listen_fd, now_ms);
        if (ready > 0 && (pfds[1].revents & POLLIN) != 0)
            drain_completed_jobs(now_ms);

        for (nfds_t k = 2; k < nfds; ++k) {
            struct http_conn *c = &conns[map[k]];
            if (c->state == CONN_UNUSED)
                continue;
            short rev = pfds[k].revents;
            if ((rev & (POLLERR | POLLNVAL)) != 0) {
                close_conn(c);
                continue;
            }
            if (c->state == CONN_READING && (rev & (POLLIN | POLLHUP)) != 0)
                read_conn(c, now_ms);
            else if (c->state == CONN_PENDING_WORK && (rev & (POLLIN | POLLHUP)) != 0)
                read_idle_eof(c);
            else if (c->state == CONN_WRITING && (rev & (POLLOUT | POLLHUP)) != 0)
                flush_conn(c, now_ms);
            else if (c->state == CONN_SSE) {
                if ((rev & (POLLIN | POLLHUP)) != 0)
                    read_idle_eof(c);
                if (c->state == CONN_SSE && (rev & POLLOUT) != 0)
                    flush_conn(c, now_ms);
            }
        }

        for (size_t i = 0; i < MAX_CONNS; ++i) {
            if (conns[i].state != CONN_UNUSED &&
                conns[i].deadline_ms > 0 && now_ms >= conns[i].deadline_ms)
                close_conn(&conns[i]);
        }

        poll_events_tail(false, now_ms);
        if (now_ms - last_hb >= HEARTBEAT_MS) {
            send_heartbeat(now_ms);
            last_hb = now_ms;
        }
    }

    if (pthread_mutex_lock(&work_mtx) == EOK) {
        worker_stop = true;
        (void)pthread_cond_broadcast(&work_cv);
        (void)pthread_mutex_unlock(&work_mtx);
    }
    (void)pthread_join(worker, NULL);

    for (size_t i = 0; i < MAX_CONNS; ++i)
        if (conns[i].state != CONN_UNUSED)
            close_conn(&conns[i]);
    if (tail_fd != -1)
        (void)close(tail_fd);
    (void)close(wake_pipe[0]);
    (void)close(wake_pipe[1]);
    (void)close(listen_fd);
    return EXIT_SUCCESS;
}
