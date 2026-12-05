/* G1-02 / C5-lite measurement tool (test only, run as root on the target).
 *
 *   tt_c5_probe restart N   SIGKILL the guardian (locd) N times and measure,
 *                           from outside tt_super, how long until a NEW locd
 *                           answers on /dev/location-ctl (ms, CLOCK_MONOTONIC).
 *
 * tt_super's own "ready after N ms" starts when it notices the death; this
 * probe starts at the kill, so a supervisor that is busy (e.g. serving a long
 * web request) shows up in the number. */
#include "telltale.h"

#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

static pid_t guardian_pid(void)
{
    char buf[160];
    int fd = open(TT_SUPER_STATE_FILE, O_RDONLY | O_CLOEXEC);
    if (fd == -1)
        return -1;
    ssize_t n = read(fd, buf, sizeof buf - 1);
    (void)close(fd);
    if (n <= 0)
        return -1;
    buf[n] = '\0';
    int pid = -1;
    return sscanf(buf, "pid=%d", &pid) == 1 ? (pid_t)pid : -1;
}

static bool control_answers(void)
{
    char buf[64];
    int fd = open(TT_CONTROL, O_RDONLY | O_CLOEXEC);
    if (fd == -1)
        return false;
    ssize_t n = read(fd, buf, sizeof buf);
    (void)close(fd);
    return n > 0 && strncmp(buf, "mode=", 5) == 0;
}

int main(int argc, char **argv)
{
    if (argc != 3 || strcmp(argv[1], "restart") != 0) {
        fprintf(stderr, "usage: tt_c5_probe restart N\n");
        return 2;
    }
    int n = atoi(argv[2]);
    for (int i = 1; i <= n; ++i) {
        pid_t old = guardian_pid();
        int64_t w0 = tt_ms(CLOCK_MONOTONIC);
        while (old <= 0 || !control_answers()) { /* record, do not abort */
            if (tt_ms(CLOCK_MONOTONIC) - w0 > 20000) {
                printf("trial %2d: guardian not ready for 20 s before the kill\n", i);
                return 1;
            }
            (void)tt_sleep_ms(5);
            old = guardian_pid();
        }
        int64_t waited = tt_ms(CLOCK_MONOTONIC) - w0;
        if (waited > 5)
            printf("trial %2d: (guardian became ready %lld ms after the 6 s gap)\n", i, (long long)waited);
        int64_t t0 = tt_ms(CLOCK_MONOTONIC);
        if (kill(old, SIGKILL) == -1) {
            perror("kill locd");
            return 1;
        }
        int64_t t1 = -1;
        for (int spins = 0; spins < 20000; ++spins) { /* <= ~20 s */
            pid_t now_pid = guardian_pid();
            if (now_pid > 0 && now_pid != old && control_answers()) {
                t1 = tt_ms(CLOCK_MONOTONIC);
                break;
            }
            (void)tt_sleep_ms(1);
        }
        if (t1 < 0) {
            printf("trial %2d: guardian NOT back within 20 s\n", i);
            return 1;
        }
        printf("trial %2d: restart_ms=%lld\n", i, (long long)(t1 - t0));
        fflush(stdout);
        /* > 5 s of healthy run, so tt_super's crash-loop backoff resets and
         * every kill is measured as a first death (restart at once). */
        (void)tt_sleep_ms(6000);
    }
    return 0;
}
