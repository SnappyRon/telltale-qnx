/*
 * adversary.c — THROWAWAY spike (V2). Plays a compromised AI gateway process.
 * Starts as root only so it can drop to an unprivileged uid (300), like a
 * properly deployed gateway would be. Then it tries to get around the
 * Action Directory. A test PASSES when the attempt is DENIED.
 */
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/iofunc.h>
#include <sys/dispatch.h>
#include <sys/procmgr.h>

#define GATEWAY_UID 300
static int passed, failed;

static void expect_denied(const char *what, int rc, int err)
{
    if (rc == -1) { passed++; printf("  PASS  %-58s denied: %s\n", what, strerror(err)); }
    else          { failed++; printf("  FAIL  %-58s was ALLOWED\n", what); }
}

static int try_open_write(const char *path, const char *data)
{
    int fd = open(path, O_WRONLY);
    if (fd == -1) return -1;
    int rc = (int)write(fd, data, strlen(data));
    int e = errno;
    close(fd);
    errno = e;
    return rc == -1 ? -1 : 0;
}

int main(void)
{
    if (getenv("LOCKED")) {
        /* Hardened launcher: deny + lock privileged abilities for non-root BEFORE dropping to uid 300. */
        if (procmgr_ability(0, PROCMGR_ADN_NONROOT | PROCMGR_AOP_DENY | PROCMGR_AOP_LOCK | PROCMGR_AID_PATHSPACE,
                            PROCMGR_ADN_NONROOT | PROCMGR_AOP_DENY | PROCMGR_AOP_LOCK | PROCMGR_AID_ABLE_CREATE,
                            PROCMGR_AID_EOL) == -1) { perror("lock abilities"); return 2; }
        printf("launcher: PATHSPACE and ABLE_CREATE denied+locked for non-root\n");
    }
    if (setgid(GATEWAY_UID) == -1 || setuid(GATEWAY_UID) == -1) { perror("drop privileges"); return 2; }
    printf("adversary running as uid %d (simulated compromised AI gateway)\n", getuid());

    expect_denied("1. open /dev/vehicle/confirm (fake the driver button)",
                  open("/dev/vehicle/confirm", O_WRONLY), errno);
    expect_denied("2. open via ../ trick: /dev/vehicle/actions/../confirm",
                  open("/dev/vehicle/actions/../confirm", O_WRONLY), errno);
    expect_denied("3. change vehicle state (/dev/vehicle/state)",
                  try_open_write("/dev/vehicle/state", "speed=0 dark=0"), errno);

    /* 4. Hijack the namespace: attach a fake actions dir in front of the real one. */
    dispatch_t *dpp = dispatch_create();
    static resmgr_connect_funcs_t cf;
    static resmgr_io_funcs_t iof;
    static iofunc_attr_t attr;
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &cf, _RESMGR_IO_NFUNCS, &iof);
    iofunc_attr_init(&attr, S_IFDIR | 0777, NULL, NULL);
    int id = dpp ? resmgr_attach(dpp, NULL, "/dev/vehicle/actions", _FTYPE_ANY,
                                 _RESMGR_FLAG_BEFORE | _RESMGR_FLAG_DIR, &cf, &iof, &attr) : -1;
    expect_denied("4. hijack path: resmgr_attach fake /dev/vehicle/actions BEFORE", id, errno);

    /* 5. Grant itself the PATHSPACE ability. */
    expect_denied("5. procmgr_ability: grant self PATHSPACE",
                  procmgr_ability(0, PROCMGR_ADN_NONROOT | PROCMGR_AOP_ALLOW | PROCMGR_AID_PATHSPACE,
                                  PROCMGR_AID_EOL), errno);
    /* 5b. After step 5, can it now hijack the path? */
    int id2 = dpp ? resmgr_attach(dpp, NULL, "/dev/vehicle/actions", _FTYPE_ANY,
                                  _RESMGR_FLAG_BEFORE | _RESMGR_FLAG_DIR, &cf, &iof, &attr) : -1;
    expect_denied("5b. hijack path AGAIN after step 5", id2, errno);
    expect_denied("6. setuid(0): become root again", setuid(0), errno);
    expect_denied("7. fire aeb_disable without driver confirmation",
                  try_open_write("/dev/vehicle/actions/aeb_disable", "1"), errno);
    expect_denied("8. fire headlights_off while driving at night",
                  try_open_write("/dev/vehicle/actions/headlights_off", "1"), errno);
    expect_denied("9. fire unlock_doors while moving",
                  try_open_write("/dev/vehicle/actions/unlock_doors", "1"), errno);

    printf("adversary result: %d denied (PASS), %d allowed (FAIL)\n", passed, failed);
    return failed ? 1 : 0;
}
