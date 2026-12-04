/*
 * locd.c — THROWAWAY feasibility spike for Telltale (not production code).
 *
 * The "location guardian": the only process that owns the (simulated) GPS.
 *   /dev/location         clients open + read one line per read (lseek 0 to refresh).
 *                         What a client gets depends on WHO it is, as reported by
 *                         the kernel (iofunc_client_info_ext), never on what it claims.
 *   /dev/location-ctl     only the driver (uid 200) or root may open:
 *                         "unfollow on" | "unfollow discreet" | "unfollow off" | "crash" | "clear"
 *   /dev/location-ledger  only the driver or root: hash-chained, HMAC-signed receipts of
 *                         every disclosure that LEFT the car (cloud, insurer, sos).
 *
 * Uids: 210 navigation (stays in car), 220 cloud uplink (owner app), 230 insurer, 240 sos.
 */
#include <errno.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <sys/stat.h>

struct loc_ocb;
#define IOFUNC_OCB_T struct loc_ocb
#include <sys/iofunc.h>
#include <sys/dispatch.h>

void hmac_sha256(const uint8_t *key, size_t keylen, const uint8_t *msg, size_t msglen, uint8_t out[32]);

enum { C_NONE = -1, C_NAV, C_CLOUD, C_INSURER, C_SOS, C_N };
static const char *const CNAME[C_N] = { "navigation", "cloud", "insurer", "sos" };
#define DRIVER_UID 200

struct loc_ocb {
    iofunc_ocb_t hdr;
    int          cls;     /* client class, from the kernel-supplied uid at open */
    unsigned     gen;     /* class generation at open time */
};

static iofunc_attr_t loc_attr, ctl_attr, led_attr;
static iofunc_mount_t loc_mount;
static iofunc_funcs_t ocb_funcs;

enum { M_SHARING, M_DISCREET, M_OFF };
static int mode = M_SHARING;
static long long sos_until_ms;              /* crash releases exact location to SOS */
static unsigned gen[C_N];
static unsigned served[C_N], refused[C_N];

/* ---- ledger ---- */
static const uint8_t KEY[] = "telltale-demo-key-not-secret";
#define LED_MAX 256
static char ledger[LED_MAX][256];
static int nled;
static char prev_hex[65] = "0000000000000000000000000000000000000000000000000000000000000000";

static long long now_ms(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (long long)ts.tv_sec * 1000 + ts.tv_nsec / 1000000;
}

static void hex(const uint8_t *b, int n, char *out) { for (int i = 0; i < n; i++) sprintf(out + 2 * i, "%02x", b[i]); }

static void ledger_add(int cls, const char *precision, const char *data)
{
    if (nled >= LED_MAX) return;
    char body[160];
    snprintf(body, sizeof body, "%d|%lld|%s|%s|%s", nled, now_ms(), CNAME[cls], precision, data);
    char msg[256];
    int n = snprintf(msg, sizeof msg, "%s|%s", body, prev_hex);   /* chain: includes previous MAC */
    uint8_t mac[32];
    hmac_sha256(KEY, sizeof KEY - 1, (const uint8_t *)msg, (size_t)n, mac);
    char mh[65];
    hex(mac, 32, mh);
    snprintf(ledger[nled++], sizeof ledger[0], "%s|%s", body, mh);
    memcpy(prev_hex, mh, 65);
}

/* ---- simulated GPS (a drive through Sydney) ---- */
static void position(double *lat, double *lon, int *kmh)
{
    double t = (double)(now_ms() % 600000) / 1000.0;
    *lat = -33.868820 + t * 0.00002;
    *lon = 151.209290 + t * 0.00003;
    *kmh = 52;
}

static int class_of_uid(uid_t u)
{
    switch (u) { case 210: return C_NAV; case 220: return C_CLOUD; case 230: return C_INSURER; case 240: return C_SOS; }
    return C_NONE;
}

/* What may this class receive right now? Returns 0 and fills txt, or an errno. */
static int disclose(int cls, char *txt, size_t sz)
{
    double lat, lon; int kmh;
    position(&lat, &lon, &kmh);
    char data[96];
    switch (cls) {
    case C_NAV:                                   /* stays inside the car: always exact, never logged */
        snprintf(txt, sz, "exact %.6f,%.6f %dkm/h\n", lat, lon, kmh);
        return EOK;
    case C_CLOUD:
        if (mode == M_OFF) return EACCES;
        if (mode == M_DISCREET) {                 /* city-level only, no sudden "unavailable" */
            snprintf(data, sizeof data, "%.1f,%.1f", lat, lon);
            snprintf(txt, sz, "city %s\n", data);
            ledger_add(cls, "city", data);
            return EOK;
        }
        snprintf(data, sizeof data, "%.6f,%.6f", lat, lon);
        snprintf(txt, sz, "exact %s\n", data);
        ledger_add(cls, "exact", data);
        return EOK;
    case C_INSURER:                               /* speed only, never coordinates */
        snprintf(data, sizeof data, "%dkm/h", kmh);
        snprintf(txt, sz, "speed %s\n", data);
        ledger_add(cls, "speed", data);
        return EOK;
    case C_SOS:                                   /* dormant until a crash */
        if (now_ms() > sos_until_ms) return EACCES;
        snprintf(data, sizeof data, "%.6f,%.6f", lat, lon);
        snprintf(txt, sz, "exact %s\n", data);
        ledger_add(cls, "exact-crash", data);
        return EOK;
    }
    return EACCES;
}

static struct loc_ocb *ocb_calloc(resmgr_context_t *ctp, iofunc_attr_t *attr)
{
    (void)ctp; (void)attr;
    struct loc_ocb *o = calloc(1, sizeof *o);
    if (o) o->cls = C_NONE;
    return o;
}
static void ocb_free(struct loc_ocb *o) { free(o); }

static int io_open(resmgr_context_t *ctp, io_open_t *msg, RESMGR_HANDLE_T *handle, void *extra)
{
    iofunc_attr_t *h = (iofunc_attr_t *)handle;
    struct _client_info *ci = NULL;
    int st = iofunc_client_info_ext(ctp, 0, &ci, 0);
    if (st != EOK) return st;
    uid_t euid = ci->cred.euid;                   /* supplied by the kernel, not the client */
    iofunc_client_info_ext_free(&ci);

    if (h == &ctl_attr || h == &led_attr) {
        if (euid != 0 && euid != DRIVER_UID) return EACCES;
        return iofunc_open_default(ctp, msg, h, extra);
    }
    int cls = class_of_uid(euid);
    if (cls == C_NONE) return EACCES;            /* unknown apps get nothing at all */
    if (cls == C_CLOUD && mode == M_OFF) { refused[cls]++; printf("REFUSED open by %s (Unfollow on)\n", CNAME[cls]); fflush(stdout); return EACCES; }

    st = iofunc_open(ctp, msg, h, NULL, NULL);
    if (st != EOK) return st;
    struct loc_ocb *o = ocb_calloc(ctp, h);
    if (!o) return ENOMEM;
    o->cls = cls;
    o->gen = gen[cls];
    st = iofunc_ocb_attach(ctp, msg, (iofunc_ocb_t *)o, h, NULL);
    if (st != EOK) free(o);
    return st;
}

static int reply_text(resmgr_context_t *ctp, io_read_t *msg, struct loc_ocb *ocb, const char *txt, size_t len)
{
    off_t off = ocb->hdr.offset;
    size_t want = _IO_READ_GET_NBYTES(msg);
    size_t n = (size_t)off >= len ? 0 : len - (size_t)off;
    if (n > want) n = want;
    ocb->hdr.offset += n;
    MsgReply(ctp->rcvid, (long)n, txt + off, n);
    return _RESMGR_NOREPLY;
}

static int io_read(resmgr_context_t *ctp, io_read_t *msg, struct loc_ocb *ocb)
{
    int st = iofunc_read_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL);
    if (st != EOK) return st;
    iofunc_attr_t *attr = ocb->hdr.attr;
    static char txt[LED_MAX * 256 + 512];

    if (attr == &led_attr) {
        size_t n = 0;
        for (int i = 0; i < nled && n < sizeof txt - 200; i++) n += (size_t)snprintf(txt + n, sizeof txt - n, "%s\n", ledger[i]);
        return reply_text(ctp, msg, ocb, txt, n);
    }
    if (attr == &ctl_attr) {
        int n = snprintf(txt, sizeof txt, "mode=%s sos_released=%d\n",
                         mode == M_OFF ? "unfollow" : mode == M_DISCREET ? "discreet" : "sharing", now_ms() <= sos_until_ms);
        for (int c = 0; c < C_N; c++) n += snprintf(txt + n, sizeof txt - n, "%-10s served=%u refused=%u\n", CNAME[c], served[c], refused[c]);
        return reply_text(ctp, msg, ocb, txt, (size_t)n);
    }
    /* /dev/location: a new line only at offset 0 (client lseeks to 0 to refresh) */
    if (ocb->hdr.offset != 0) return reply_text(ctp, msg, ocb, "", 0);
    int cls = ocb->cls;
    if (ocb->gen != gen[cls]) { refused[cls]++; printf("REFUSED %s: handle revoked\n", CNAME[cls]); fflush(stdout); return EACCES; }
    static char line[160];
    st = disclose(cls, line, sizeof line);
    if (st != EOK) { refused[cls]++; printf("REFUSED %s\n", CNAME[cls]); fflush(stdout); return st; }
    served[cls]++;
    return reply_text(ctp, msg, ocb, line, strlen(line));
}

static int io_write(resmgr_context_t *ctp, io_write_t *msg, struct loc_ocb *ocb)
{
    int st = iofunc_write_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL);
    if (st != EOK) return st;
    if (ocb->hdr.attr != &ctl_attr) return EBADF;
    size_t n = _IO_WRITE_GET_NBYTES(msg);
    char b[64] = { 0 };
    resmgr_msgget(ctp, b, n < sizeof b - 1 ? n : sizeof b - 1, sizeof(msg->i));
    b[strcspn(b, "\r\n")] = '\0';

    if (strcmp(b, "unfollow on") == 0) { mode = M_OFF; gen[C_CLOUD]++; printf("UNFOLLOW: cloud cut off, open handles revoked\n"); }
    else if (strcmp(b, "unfollow discreet") == 0) { mode = M_DISCREET; printf("UNFOLLOW: discreet (city-level)\n"); }
    else if (strcmp(b, "unfollow off") == 0) { mode = M_SHARING; printf("UNFOLLOW: off (driver re-enabled sharing)\n"); }
    else if (strcmp(b, "crash") == 0) { sos_until_ms = now_ms() + 60000; printf("CRASH: exact location released to SOS for 60 s\n"); }
    else if (strcmp(b, "clear") == 0) { sos_until_ms = 0; printf("CRASH cleared\n"); }
    else return EINVAL;
    fflush(stdout);
    _IO_SET_WRITE_NBYTES(ctp, n);
    return EOK;
}

int main(void)
{
    dispatch_t *dpp = dispatch_create();
    static resmgr_connect_funcs_t cf;
    static resmgr_io_funcs_t iof;
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &cf, _RESMGR_IO_NFUNCS, &iof);
    cf.open = io_open;
    iof.read = io_read;
    iof.write = io_write;
    ocb_funcs.nfuncs = _IOFUNC_NFUNCS;
    ocb_funcs.ocb_calloc = ocb_calloc;
    ocb_funcs.ocb_free = ocb_free;
    loc_mount.funcs = &ocb_funcs;

    iofunc_attr_init(&loc_attr, S_IFREG | 0444, NULL, NULL);
    iofunc_attr_init(&ctl_attr, S_IFREG | 0666, NULL, NULL);
    iofunc_attr_init(&led_attr, S_IFREG | 0444, NULL, NULL);
    loc_attr.mount = ctl_attr.mount = led_attr.mount = &loc_mount;

    resmgr_attr_t ra;
    memset(&ra, 0, sizeof ra);
    ra.nparts_max = 1;
    ra.msg_max_size = 2048;
    if (resmgr_attach(dpp, &ra, "/dev/location", _FTYPE_ANY, 0, &cf, &iof, &loc_attr) == -1 ||
        resmgr_attach(dpp, &ra, "/dev/location-ctl", _FTYPE_ANY, 0, &cf, &iof, &ctl_attr) == -1 ||
        resmgr_attach(dpp, &ra, "/dev/location-ledger", _FTYPE_ANY, 0, &cf, &iof, &led_attr) == -1) {
        perror("resmgr_attach");
        return 1;
    }
    printf("locd ready (pid %d)\n", getpid());
    fflush(stdout);
    dispatch_context_t *ctp = dispatch_context_alloc(dpp);
    for (;;) { if ((ctp = dispatch_block(ctp)) == NULL) return 1; dispatch_handler(ctp); }
}
