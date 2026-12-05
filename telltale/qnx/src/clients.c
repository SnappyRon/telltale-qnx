#include "telltale.h"
#include "sos_msg.h"

#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <limits.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/dispatch.h>
#include <sys/neutrino.h>
#include <sys/stat.h>
#include <sys/syspage.h>
#include <unistd.h>

static ssize_t read_fix(int fd, char text[128])
{
    if (lseek(fd, 0, SEEK_SET) == -1)
        return -1;
    ssize_t n;
    do {
        n = read(fd, text, 127);
    } while (n == -1 && errno == EINTR);
    if (n > 0)
        text[n] = '\0';
    if (n == 0) {
        errno = EIO;
        return -1;
    }
    return n;
}

static void report(int result, const char *text)
{
    if (result == 0)
        printf("uid=%u %s", (unsigned)geteuid(), text);
    else
        printf("uid=%u refused errno=%d (%s)\n", (unsigned)geteuid(), result, strerror(result));
}

static int poll_fix(int *fd, char text[128], int extra_flags)
{
    if (*fd == -1)
        *fd = open(TT_LOCATION, O_RDONLY | O_CLOEXEC | extra_flags);
    if (*fd == -1)
        return errno;
    if (read_fix(*fd, text) > 0)
        return 0;
    int result = errno;
    /* If the guardian died, its connection is already gone: close() still
     * frees the descriptor but reports EBADF, which is expected here. */
    if (close(*fd) == -1 && errno != EBADF)
        perror("close location client");
    *fd = -1;
    return result;
}

/* Strip optional "<cycles> <latency_us>" metadata appended to SOS replies so
 * user-facing coordinate lines stay unchanged while extracting timing fields. */
static void parse_sos_reply(char text[128], uint64_t *cycles, int64_t *latency_us)
{
    *cycles = 0;
    *latency_us = 0;
    char *first_sp = strchr(text, ' ');
    if (first_sp == NULL)
        return;
    char *second_sp = strchr(first_sp + 1, ' ');
    if (second_sp == NULL)
        return;
    char *end1 = NULL;
    errno = 0;
    unsigned long long c = strtoull(second_sp + 1, &end1, 10);
    if (errno == 0 && end1 != second_sp + 1 && *end1 == ' ') {
        char *end2 = NULL;
        long long lat = strtoll(end1 + 1, &end2, 10);
        if (errno == 0 && end2 != end1 + 1 && (*end2 == '\n' || *end2 == '\0')) {
            *cycles = (uint64_t)c;
            *latency_us = (int64_t)lat;
        }
    }
    second_sp[0] = '\n';
    second_sp[1] = '\0';
}

/* Returns 0, or the errno of a failed send (EBADF/ESRCH/ECONNRESET mean the
 * guardian was replaced and the descriptor is stale). */
static int report_sos_e2e(int fd, int64_t latency_us, int64_t e2e_latency_us)
{
    int64_t ts_ms = tt_ms(CLOCK_REALTIME);
    if (ts_ms <= 0) {
        perror("clock_gettime for SOS e2e");
        return EINVAL;
    }
    struct tt_sos_e2e_msg msg = {
        .hdr = {
            .type = _IO_MSG,
            .combine_len = sizeof msg.hdr,
            .mgrid = TT_SOS_MGRID,
            .subtype = TT_SOS_SUB_E2E
        },
        .latency_us = latency_us,
        .e2e_latency_us = e2e_latency_us,
        .ts_ms = ts_ms
    };
    /* Off the wake path (reporter thread), so a slow guardian dispatch thread
     * delays only the report, never the next SOS wait. */
    uint64_t timeout_ns = UINT64_C(10000000000);
    if (TimerTimeout(CLOCK_MONOTONIC, _NTO_TIMEOUT_SEND | _NTO_TIMEOUT_REPLY,
                     NULL, &timeout_ns, NULL) == -1 ||
        MsgSend(fd, &msg, sizeof msg, NULL, 0) == -1) {
        int err = errno;
        if (err != EBADF && err != ESRCH && err != ECONNRESET)
            perror("report SOS e2e latency");
        return err;
    }
    return 0;
}

/* SOS-load fix: one-slot mailbox from the waiting thread to the reporter. */
static pthread_mutex_t report_lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t report_cv = PTHREAD_COND_INITIALIZER;
static bool report_ready;
static int64_t report_latency_us, report_e2e_us;

static void *sos_reporter(void *arg)
{
    (void)arg;
    int fd = -1;
    for (;;) {
        if (pthread_mutex_lock(&report_lock) != EOK)
            return NULL;
        while (!report_ready)
            (void)pthread_cond_wait(&report_cv, &report_lock);
        int64_t lat = report_latency_us, e2e = report_e2e_us;
        report_ready = false;
        (void)pthread_mutex_unlock(&report_lock);
        /* A guardian replaced since the last report leaves a stale fd:
         * reopen and send this report again (at most once). */
        for (int attempt = 0; attempt < 2; ++attempt) {
            if (fd == -1)
                fd = open(TT_LOCATION, O_RDONLY | O_CLOEXEC | O_NONBLOCK);
            if (fd == -1) {
                perror("open location for SOS e2e report");
                break;
            }
            int err = report_sos_e2e(fd, lat, e2e);
            if (err != EBADF && err != ESRCH && err != ECONNRESET)
                break;
            (void)close(fd);
            fd = -1;
        }
    }
}

static int run_sos(void)
{
    /* SOS-load fix: no CPU pin. ClockCycles() is synchronized across CPUs on
     * QNX 8.0, so no runmask is needed for the timing; pinned to CPU 0 the
     * client (FIFO 35) waited behind locd's FIFO-40 crash thread. */
    uint64_t cycles_per_sec = SYSPAGE_ENTRY(qtime)->cycles_per_sec;
    if (cycles_per_sec == 0) {
        fprintf(stderr, "sos client: missing ClockCycles frequency\n");
        return EXIT_FAILURE;
    }
    pthread_t reporter;
    int status = pthread_create(&reporter, NULL, sos_reporter, NULL);
    if (status != EOK) {
        fprintf(stderr, "sos client: start reporter: %s\n", strerror(status));
        return EXIT_FAILURE;
    }

    /* SOS-load fix: park on locd's FIFO-40 crash channel (TT_MSG_SOS_WAIT),
     * whose thread never waits on the filesystem, instead of on /dev/location
     * through the shared dispatch thread. locd checks our kernel-verified uid. */
    int coid = -1;
    uint64_t last_crash_cycles = 0;
    for (;;) {
        if (coid == -1) {
            coid = name_open(TT_PULSE_NAME, 0);
            if (coid == -1) {
                if (tt_sleep_ms(20) == -1) {
                    perror("wait for guardian crash channel");
                    return EXIT_FAILURE;
                }
                continue;
            }
        }

        struct tt_sos_wait req = {.type = TT_MSG_SOS_WAIT, .served_cycles = last_crash_cycles};
        char text[128] = {0};
        long n = MsgSend(coid, &req, sizeof req, text, sizeof text - 1);
        if (n > 0) {
            uint64_t end_cycles = ClockCycles();
            text[n < (long)sizeof text ? n : (long)sizeof text - 1] = '\0';
            uint64_t start_cycles = 0;
            int64_t latency_us = 0;
            parse_sos_reply(text, &start_cycles, &latency_us);
            if (start_cycles != 0 && start_cycles != last_crash_cycles) {
                last_crash_cycles = start_cycles;
                uint64_t delta = end_cycles >= start_cycles &&
                                 end_cycles - start_cycles <= (uint64_t)INT64_MAX
                                     ? end_cycles - start_cycles
                                     : 0;
                int64_t e2e_us = (int64_t)((long double)delta * 1000000 / cycles_per_sec);
                if (pthread_mutex_lock(&report_lock) == EOK) {
                    report_latency_us = latency_us;
                    report_e2e_us = e2e_us;
                    report_ready = true;
                    (void)pthread_cond_signal(&report_cv);
                    (void)pthread_mutex_unlock(&report_lock);
                }
                printf("SOS client: accepted a crash location for simulated uplink (e2e=%" PRId64 " us)\n",
                       e2e_us);
            }
            continue;
        }

        /* The guardian died, or interrupted our wait: reconnect cleanly. */
        (void)name_close(coid);
        coid = -1;
        if (tt_sleep_ms(20) == -1) {
            perror("pace SOS reconnect");
            return EXIT_FAILURE;
        }
    }
}

static int hold(void)
{
    int fd = open(TT_LOCATION, O_RDONLY | O_CLOEXEC);
    if (fd == -1) {
        perror("open held location handle");
        return EXIT_FAILURE;
    }
    char text[128];
    if (read_fix(fd, text) < 0) {
        perror("initial read on held handle");
        return EXIT_FAILURE;
    }
    printf("held before: ");
    report(0, text);
    for (int step = 1; step <= 2; ++step) {
        if (getchar() != '\n') {
            fprintf(stderr, "held client did not receive the next test step\n");
            return EXIT_FAILURE;
        }
        printf("held step %d: ", step);
        int result = read_fix(fd, text) < 0 ? errno : 0;
        report(result, text);
        if (result != EACCES)
            return EXIT_FAILURE;
    }
    if (close(fd) == -1) {
        perror("close held handle");
        return EXIT_FAILURE;
    }
    return EXIT_SUCCESS;
}

int main(int argc, char **argv)
{
    if (argc < 2 || argc > 4) {
        fprintf(stderr, "usage: tt_client nav|cloud|insurer|sos [--once|--hold|--noncompliant [attempts]]\n");
        return EXIT_FAILURE;
    }
    bool cloud = strcmp(argv[1], "cloud") == 0;
    bool sos = strcmp(argv[1], "sos") == 0;
    if (!cloud && !sos && strcmp(argv[1], "nav") != 0 && strcmp(argv[1], "insurer") != 0)
        return EXIT_FAILURE;

    bool once = argc == 3 && strcmp(argv[2], "--once") == 0;
    bool held = argc == 3 && cloud && strcmp(argv[2], "--hold") == 0;
    bool noncompliant = argc >= 3 && cloud && strcmp(argv[2], "--noncompliant") == 0;
    unsigned attempts = 0;
    if (argc == 4 && noncompliant) {
        char *end;
        errno = 0;
        unsigned long count = strtoul(argv[3], &end, 10);
        if (errno != 0 || *end != '\0' || count == 0 || count > 3600)
            return EXIT_FAILURE;
        attempts = (unsigned)count;
    }
    if (argc > 2 && !once && !held && !noncompliant)
        return EXIT_FAILURE;
    if (setvbuf(stdout, NULL, _IOLBF, 0) != 0)
        return EXIT_FAILURE;
    if (held)
        return hold();
    if (sos && !once)
        return run_sos();

    unsigned tries = 0, allowed = 0, denied = 0;
    bool paused = false;
    int fd = -1;
    for (;;) {
        struct stat metadata;
        /* After a cutoff, the compliant client checks path availability without
         * opening a data handle. Only a permitted metadata check resumes reads. */
        if (!paused || stat(TT_LOCATION, &metadata) == 0) {
            paused = false;
            char text[128] = {0};
            int result = poll_fix(&fd, text, once && sos ? O_NONBLOCK : 0);
            if (sos && result == 0) {
                uint64_t unused_cycles;
                int64_t unused_lat;
                parse_sos_reply(text, &unused_cycles, &unused_lat);
            }
            if (once) {
                report(result, text);
                return result == 0 ? EXIT_SUCCESS : result == EACCES ? 3 : EXIT_FAILURE;
            }

            if (attempts != 0) {
                ++tries;
                if (result == 0)
                    ++allowed;
                else if (result == EACCES)
                    ++denied;
                if (tries == attempts) {
                    printf("non-compliant cloud: %u/%u granted, %u/%u explicitly refused\n",
                           allowed, tries, denied, tries);
                    return allowed == 0 && denied == tries ? EXIT_SUCCESS : EXIT_FAILURE;
                }
            }
            if (cloud && !noncompliant && result == EACCES) {
                paused = true;
                printf("cloud client: location reads paused until access returns\n");
            }
        }
        if (tt_sleep_ms(noncompliant && attempts == 0 ? 250 : 1000) == -1) {
            perror("pace location client");
            return EXIT_FAILURE;
        }
    }
}
