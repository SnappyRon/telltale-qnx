/* R2-03 / R2-06 test tool (root only, test targets only).
 *
 *   tt_ai_probe shift <delta_ms>   move CLOCK_REALTIME by delta_ms
 *   tt_ai_probe local              print the car-local time (UTC+11)
 *   tt_ai_probe uptime             print system uptime (CLOCK_MONOTONIC)
 *
 * The AI suite uses it to create a LIVE overnight cloud receipt (shift to
 * 00:30 local, let the cloud client read, shift back) and to re-seed on
 * another calendar day. Shifting by the opposite delta afterwards restores
 * the clock with elapsed time preserved. clock_settime() needs root.
 * Doc: https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/c/clock_settime.html */
#include "telltale.h"

#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

int main(int argc, char **argv)
{
    if (argc == 2 && strcmp(argv[1], "local") == 0) {
        int64_t now = tt_ms(CLOCK_REALTIME);
        int64_t local = now + (int64_t)TT_LOCAL_UTC_OFFSET_MIN * 60000;
        int64_t ms_of_day = local % 86400000;
        printf("now_ms=%lld local_ms_of_day=%lld (%02lld:%02lld local)\n", (long long)now,
               (long long)ms_of_day, (long long)(ms_of_day / 3600000), (long long)(ms_of_day / 60000 % 60));
        return 0;
    }
    if (argc == 2 && strcmp(argv[1], "uptime") == 0) {
        /* R3r2-04: system uptime on the clock ble_sim uses (CLOCK_MONOTONIC). */
        int64_t up = tt_ms(CLOCK_MONOTONIC);
        if (up < 0)
            return 1;
        printf("monotonic_ms=%lld uptime_s=%lld\n", (long long)up, (long long)(up / 1000));
        return 0;
    }
    if (argc != 3 || strcmp(argv[1], "shift") != 0) {
        fprintf(stderr, "usage: tt_ai_probe shift <delta_ms> | local | uptime\n");
        return 2;
    }
    char *end;
    long long delta = strtoll(argv[2], &end, 10);
    if (end == argv[2] || *end != '\0' || delta > 30LL * 86400000 || delta < -30LL * 86400000) {
        fprintf(stderr, "delta out of range\n");
        return 2;
    }
    struct timespec ts;
    if (clock_gettime(CLOCK_REALTIME, &ts) == -1) {
        perror("clock_gettime");
        return 1;
    }
    long long ns = (long long)ts.tv_nsec + (delta % 1000) * 1000000LL;
    ts.tv_sec += (time_t)(delta / 1000) + (time_t)(ns / 1000000000LL);
    ns %= 1000000000LL;
    if (ns < 0) {
        ns += 1000000000LL;
        ts.tv_sec -= 1;
    }
    ts.tv_nsec = (long)ns;
    if (clock_settime(CLOCK_REALTIME, &ts) == -1) {
        perror("clock_settime");
        return 1;
    }
    printf("shifted CLOCK_REALTIME by %lld ms\n", delta);
    return 0;
}
