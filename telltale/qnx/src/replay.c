/* T-AI-1 (C7): drive a synthetic week of cloud location polling through locd.
 *
 * Runs as uid 220 (the cloud app): `ttctl as 220 tt_replay [nights]`. For each
 * simulated poll it tells locd the simulated time (TT_REPLAY_SUB_TICK, an
 * _IO_MSG on its /dev/location handle) and then reads /dev/location. locd
 * applies the normal per-uid policy and signs a receipt at the REAL time with
 * the simulated time in the data ("syn@<ms>:..."), so the week exists only as
 * real, signed, labelled ledger entries - nothing is a literal in tt_httpd.
 * The pattern: every night 00:20-02:32 local, a poll every 12 min (the
 * "overnight parked polling" detector F1 looks for), plus 3 daytime polls. */
#include "telltale.h"
#include "sos_msg.h"

#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/neutrino.h>
#include <unistd.h>

static int poll_at(int fd, int64_t sim_ts_ms)
{
    struct tt_replay_tick tick = {
        .hdr = {.type = _IO_MSG, .combine_len = sizeof tick.hdr,
                .mgrid = TT_SOS_MGRID, .subtype = TT_REPLAY_SUB_TICK},
        .sim_ts_ms = sim_ts_ms
    };
    if (MsgSend(fd, &tick, sizeof tick, NULL, 0) == -1)
        return -1;
    if (lseek(fd, 0, SEEK_SET) == -1)
        return -1;
    char text[128];
    ssize_t n;
    do {
        n = read(fd, text, sizeof text - 1);
    } while (n == -1 && errno == EINTR);
    if (n <= 0) {
        if (n == 0)
            errno = EIO;
        return -1;
    }
    return 0;
}

int main(int argc, char **argv)
{
    long nights = argc > 1 ? strtol(argv[1], NULL, 10) : 7;
    if (nights < 1 || nights > 14) {
        fprintf(stderr, "usage: tt_replay [nights 1..14]\n");
        return 2;
    }
    int64_t now = tt_ms(CLOCK_REALTIME);
    if (now < 0) {
        perror("clock_gettime");
        return 2;
    }
    const int64_t min_ms = 60000, day_ms = 86400000;
    const int64_t tz_ms = (int64_t)TT_LOCAL_UTC_OFFSET_MIN * min_ms;
    int64_t today_local_midnight_utc = ((now + tz_ms) / day_ms) * day_ms - tz_ms;

    int fd = open(TT_LOCATION, O_RDONLY | O_CLOEXEC);
    if (fd == -1) {
        perror("open /dev/location");
        return errno == EACCES ? 3 : 2;
    }
    static const int day_mins[3] = {9 * 60, 13 * 60, 17 * 60 + 30};
    unsigned done = 0;
    int64_t first = 0, last = 0;
    for (long d = nights; d >= 1; --d) {
        int64_t midnight = today_local_midnight_utc - (d - 1) * day_ms; /* night d ends this morning-(d-1) */
        for (int k = 0; k < 12; ++k) {
            int64_t ts = midnight + (20 + 12 * k) * min_ms;
            if (ts >= now)
                continue;
            if (poll_at(fd, ts) == -1) {
                int err = errno;
                perror("synthetic overnight poll");
                return err == EACCES ? 3 : 2;
            }
            if (first == 0)
                first = ts;
            last = ts;
            ++done;
        }
        for (int i = 0; i < 3; ++i) {
            int64_t ts = midnight + day_mins[i] * min_ms;
            if (ts >= now)
                continue;
            if (poll_at(fd, ts) == -1) {
                int err = errno;
                perror("synthetic daytime poll");
                return err == EACCES ? 3 : 2;
            }
            last = ts;
            ++done;
        }
    }
    if (close(fd) == -1)
        perror("close /dev/location");
    printf("tt_replay: %u synthetic polls signed through locd (simulated %" PRId64 " .. %" PRId64 ")\n",
           done, first, last);
    return 0;
}
