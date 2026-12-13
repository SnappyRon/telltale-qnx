/*
 * actiond.c — THROWAWAY feasibility spike (V1/V2), not production code.
 *
 * A resource manager that serves:
 *   /dev/vehicle/actions/   a directory whose entries exist ONLY while the
 *                           vehicle state allows that action
 *   /dev/vehicle/confirm    driver confirmation channel; only uid 200 (the
 *                           simulated steering-wheel button process) may open it
 *   /dev/vehicle/state      root-only: "speed=N dark=0|1" sets simulated state;
 *                           reading it prints counters for the experiment
 *
 * An action fires ONLY on write(), never on open() (stat()/ls -l also go
 * through the open handler on QNX). Each action has a generation number that
 * bumps when the action becomes unavailable, so a file descriptor opened
 * earlier is revoked (ESTALE) even if the action becomes available again.
 */
#include <errno.h>
#include <stddef.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <dirent.h>
#include <sys/stat.h>

struct act_ocb;
#define IOFUNC_OCB_T struct act_ocb
#include <sys/iofunc.h>
#include <sys/dispatch.h>

struct act_ocb {
    iofunc_ocb_t hdr;
    int          action;   /* -1 if not an action file */
    unsigned     gen;      /* action generation at open time */
};

enum { A_HEADLIGHTS_OFF, A_WINDOW_OPEN, A_UNLOCK_DOORS, A_AEB_DISABLE, A_N };
static const char *const NAMES[A_N] = { "headlights_off", "window_open", "unlock_doors", "aeb_disable" };
static const int NEEDS_CONFIRM[A_N] = { 0, 0, 0, 1 };
#define DRIVER_UID 200

static int speed, dark;
static unsigned gen[A_N], opens[A_N], fires[A_N], stale[A_N], denied[A_N];
static unsigned enoent_opens, confirm_denied;
static long long confirm_until_ms[A_N];

static iofunc_attr_t dir_attr, act_attr[A_N], confirm_attr, state_attr;
static iofunc_mount_t act_mount;
static iofunc_funcs_t ocb_funcs;

static long long now_ms(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (long long)ts.tv_sec * 1000 + ts.tv_nsec / 1000000;
}

static int available(int a)
{
    switch (a) {
    case A_HEADLIGHTS_OFF: return !(speed > 0 && dark);   /* the Lynk & Co case */
    case A_WINDOW_OPEN:    return 1;
    case A_UNLOCK_DOORS:   return speed == 0;
    case A_AEB_DISABLE:    return 1;                      /* but needs driver confirm */
    }
    return 0;
}

static struct act_ocb *ocb_calloc(resmgr_context_t *ctp, iofunc_attr_t *attr)
{
    (void)ctp; (void)attr;
    struct act_ocb *o = calloc(1, sizeof *o);
    if (o) o->action = -1;
    return o;
}
static void ocb_free(struct act_ocb *o) { free(o); }

static int io_open(resmgr_context_t *ctp, io_open_t *msg, RESMGR_HANDLE_T *handle, void *extra)
{
    iofunc_attr_t *h = (iofunc_attr_t *)handle;

    if (h == &dir_attr && msg->connect.path[0] != '\0') {
        int a = -1;
        for (int i = 0; i < A_N; i++) if (strcmp(msg->connect.path, NAMES[i]) == 0) a = i;
        if (a < 0 || !available(a)) { enoent_opens++; return ENOENT; }
        opens[a]++;
        int st = iofunc_open(ctp, msg, &act_attr[a], NULL, NULL);
        if (st != EOK) return st;
        struct act_ocb *o = ocb_calloc(ctp, &act_attr[a]);
        if (!o) return ENOMEM;
        o->action = a;
        o->gen = gen[a];
        st = iofunc_ocb_attach(ctp, msg, (iofunc_ocb_t *)o, &act_attr[a], NULL);
        if (st != EOK) free(o);
        return st;
    }
    if (h == &confirm_attr) {
        struct _client_info *ci = NULL;
        int st = iofunc_client_info_ext(ctp, 0, &ci, 0);
        if (st != EOK) return st;
        uid_t euid = ci->cred.euid;          /* comes from the kernel, not the client */
        iofunc_client_info_ext_free(&ci);
        if (euid != DRIVER_UID) { confirm_denied++; return EACCES; }
    }
    return iofunc_open_default(ctp, msg, h, extra);
}

#define ROUNDUP8(n) (((n) + 7) & ~(size_t)7)

static int reply_text(resmgr_context_t *ctp, io_read_t *msg, struct act_ocb *ocb, const char *txt, size_t len)
{
    off_t off = ocb->hdr.offset;
    size_t want = _IO_READ_GET_NBYTES(msg);
    size_t n = (size_t)off >= len ? 0 : len - (size_t)off;
    if (n > want) n = want;
    ocb->hdr.offset += n;
    MsgReply(ctp->rcvid, (long)n, txt + off, n);
    return _RESMGR_NOREPLY;
}

static int io_read(resmgr_context_t *ctp, io_read_t *msg, struct act_ocb *ocb)
{
    int st = iofunc_read_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL);
    if (st != EOK) return st;
    iofunc_attr_t *attr = ocb->hdr.attr;

    if (attr == &dir_attr) {                       /* readdir(): only available actions */
        static char buf[2048];
        size_t want = _IO_READ_GET_NBYTES(msg), used = 0;
        int idx = (int)ocb->hdr.offset;
        while (idx < A_N) {
            if (available(idx)) {
                size_t nl = strlen(NAMES[idx]);
                size_t rl = ROUNDUP8(offsetof(struct dirent, d_name) + nl + 1);
                if (used + rl > want || used + rl > sizeof buf) break;
                struct dirent *d = (struct dirent *)(buf + used);
                memset(d, 0, rl);
                d->d_ino = (ino_t)(idx + 2);
                d->d_offset = idx + 1;
                d->d_reclen = (int16_t)rl;
                d->d_namelen = (int16_t)nl;
                memcpy(d->d_name, NAMES[idx], nl + 1);
                used += rl;
            }
            idx++;
        }
        ocb->hdr.offset = idx;
        MsgReply(ctp->rcvid, (long)used, buf, used);
        return _RESMGR_NOREPLY;
    }
    if (attr == &state_attr) {
        static char txt[1024];
        int n = snprintf(txt, sizeof txt, "speed=%d dark=%d enoent_opens=%u confirm_denied=%u\n",
                         speed, dark, enoent_opens, confirm_denied);
        for (int a = 0; a < A_N && n < (int)sizeof txt; a++)
            n += snprintf(txt + n, sizeof txt - n, "%-15s avail=%d opens=%u fires=%u stale=%u denied=%u gen=%u\n",
                          NAMES[a], available(a), opens[a], fires[a], stale[a], denied[a], gen[a]);
        return reply_text(ctp, msg, ocb, txt, (size_t)n);
    }
    return reply_text(ctp, msg, ocb, "", 0);       /* action/confirm files read as empty */
}

static int io_write(resmgr_context_t *ctp, io_write_t *msg, struct act_ocb *ocb)
{
    int st = iofunc_write_verify(ctp, msg, (iofunc_ocb_t *)ocb, NULL);
    if (st != EOK) return st;
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE) return ENOSYS;

    size_t n = _IO_WRITE_GET_NBYTES(msg);
    char b[128] = { 0 };
    size_t c = n < sizeof b - 1 ? n : sizeof b - 1;
    resmgr_msgget(ctp, b, c, sizeof(msg->i));
    b[strcspn(b, "\r\n")] = '\0';
    iofunc_attr_t *attr = ocb->hdr.attr;

    if (attr == &state_attr) {
        int was[A_N];
        for (int a = 0; a < A_N; a++) was[a] = available(a);
        char *p;
        if ((p = strstr(b, "speed="))) speed = atoi(p + 6);
        if ((p = strstr(b, "dark=")))  dark = atoi(p + 5);
        for (int a = 0; a < A_N; a++)
            if (was[a] && !available(a)) { gen[a]++; printf("REVOKED %s (gen %u)\n", NAMES[a], gen[a]); }
        printf("STATE speed=%d dark=%d\n", speed, dark);
    } else if (attr == &confirm_attr) {
        for (int a = 0; a < A_N; a++)
            if (strcmp(b, NAMES[a]) == 0) { confirm_until_ms[a] = now_ms() + 5000; printf("CONFIRMED %s by driver\n", b); }
    } else if (ocb->action >= 0) {
        int a = ocb->action;
        if (ocb->gen != gen[a] || !available(a)) {   /* revoked since open, or unavailable now */
            stale[a]++;
            printf("STALE %s\n", NAMES[a]);
            return ESTALE;
        }
        if (NEEDS_CONFIRM[a]) {
            if (now_ms() > confirm_until_ms[a]) { denied[a]++; printf("DENIED %s (no driver confirm)\n", NAMES[a]); return EACCES; }
            confirm_until_ms[a] = 0;                 /* single use */
        }
        fires[a]++;
        printf("FIRED %s\n", NAMES[a]);
    } else {
        return EBADF;
    }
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
    act_mount.funcs = &ocb_funcs;

    iofunc_attr_init(&dir_attr, S_IFDIR | 0555, NULL, NULL);
    for (int a = 0; a < A_N; a++) { iofunc_attr_init(&act_attr[a], S_IFREG | 0666, NULL, NULL); act_attr[a].inode = a + 2; act_attr[a].mount = &act_mount; }
    iofunc_attr_init(&confirm_attr, S_IFREG | 0666, NULL, NULL);
    iofunc_attr_init(&state_attr, S_IFREG | 0600, NULL, NULL);
    dir_attr.mount = confirm_attr.mount = state_attr.mount = &act_mount;

    resmgr_attr_t ra;
    memset(&ra, 0, sizeof ra);
    ra.nparts_max = 1;
    ra.msg_max_size = 2048;
    if (resmgr_attach(dpp, &ra, "/dev/vehicle/actions", _FTYPE_ANY, _RESMGR_FLAG_DIR, &cf, &iof, &dir_attr) == -1 ||
        resmgr_attach(dpp, &ra, "/dev/vehicle/confirm", _FTYPE_ANY, 0, &cf, &iof, &confirm_attr) == -1 ||
        resmgr_attach(dpp, &ra, "/dev/vehicle/state", _FTYPE_ANY, 0, &cf, &iof, &state_attr) == -1) {
        perror("resmgr_attach");
        return 1;
    }
    printf("actiond ready (pid %d)\n", getpid());
    fflush(stdout);
    dispatch_context_t *ctp = dispatch_context_alloc(dpp);
    for (;;) { if ((ctp = dispatch_block(ctp)) == NULL) return 1; dispatch_handler(ctp); }
}
