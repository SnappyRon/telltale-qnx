/* G1-02 / C5-lite measurement tool (test only, run as root on the target).
 *
 *   tt_c5_probe restart N   SIGKILL the guardian (locd) N times and measure,
 *                           from outside tt_super, how long until a NEW locd
 *                           answers on /dev/location-ctl (ms, CLOCK_MONOTONIC).
 *   tt_c5_probe restart-with crash|verify N
 *                           the same, but right after each kill a uid-200
 *                           client sends one web request (TT_SUP_CRASH or
 *                           TT_SUP_VERIFY_LEDGER) to tt_super - the case where
 *                           a web request is in flight when the guardian dies.
 *
 * tt_super's own "ready after N ms" starts when it notices the death; this
 * probe starts at the kill, so a supervisor that is busy (e.g. serving a long
 * web request) shows up in the number. */
#include "telltale.h"
#include "ipc.h"

#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/dispatch.h>
#include <sys/wait.h>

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

/* Child: become uid 200 (the web UI), wait for the go byte, send one request. */
static pid_t start_web_client(uint16_t op, int *go_fd)
{
    int p[2];
    if (pipe(p) == -1)
        return -1;
    pid_t pid = fork();
    if (pid == 0) {
        (void)close(p[1]);
        if (tt_set_identity(TT_DRIVER) == -1)
            _exit(2);
        char b;
        if (read(p[0], &b, 1) != 1)
            _exit(2);
        int coid = name_open(TT_SUPER_NAME, 0);
        if (coid == -1)
            _exit(3);
        struct tt_sup_req req = {.type = TT_MSG_SUPER, .op = op};
        struct tt_sup_rep rep;
        int rc = tt_send_recv(coid, &req, sizeof req, &rep, sizeof rep, UINT64_C(15000000000));
        tt_ipc_close(coid);
        _exit(rc == 0 ? 0 : 1);
    }
    (void)close(p[0]);
    *go_fd = p[1];
    return pid;
}

int main(int argc, char **argv)
{
    uint16_t with_op = 0;
    if (argc == 4 && strcmp(argv[1], "restart-with") == 0) {
        with_op = strcmp(argv[2], "crash") == 0 ? TT_SUP_CRASH
                : strcmp(argv[2], "verify") == 0 ? TT_SUP_VERIFY_LEDGER : 0;
        argv[2] = argv[3];
    }
    if ((argc != 3 || strcmp(argv[1], "restart") != 0) && with_op == 0) {
        fprintf(stderr, "usage: tt_c5_probe restart N | restart-with crash|verify N\n");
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
        int go = -1;
        pid_t web = with_op != 0 ? start_web_client(with_op, &go) : 0;
        if (web == -1) {
            perror("start web client");
            return 1;
        }
        int64_t t0 = tt_ms(CLOCK_MONOTONIC);
        if (kill(old, SIGKILL) == -1) {
            perror("kill locd");
            return 1;
        }
        if (go != -1) { /* the web request arrives right after the death */
            ssize_t wr = write(go, "g", 1);
            (void)close(go);
            if (wr != 1) { /* R2-02: the child must really be released into its request */
                perror("go byte to web client");
                return 1;
            }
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
        /* R2-02: report how the in-flight request ended (0 = tt_super replied;
         * 1 = IPC error; 2 = identity/go-byte setup; 3 = name_open failed). */
        int wexit = -1;
        if (web > 0) {
            int st = 0;
            if (waitpid(web, &st, 0) == web && WIFEXITED(st))
                wexit = WEXITSTATUS(st);
            printf("trial %2d: restart_ms=%lld web_client_exit=%d\n", i, (long long)(t1 - t0), wexit);
        } else {
            printf("trial %2d: restart_ms=%lld\n", i, (long long)(t1 - t0));
        }
        fflush(stdout);
        /* > 5 s of healthy run, so tt_super's crash-loop backoff resets and
         * every kill is measured as a first death (restart at once). */
        (void)tt_sleep_ms(6000);
    }
    return 0;
}
