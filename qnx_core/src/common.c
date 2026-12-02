#include <pthread.h>
#include <sched.h>
#include <stdlib.h>
#include <string.h>
#include <sys/neutrino.h>
#include <sys/syspage.h>
#include "cockpit.h"

/* ClockCycles() reads the CPU's free-running counter: a cheap, high-resolution,
 * QNX-specific time source. The system page tells us its frequency. */
uint64_t cockpit_now_us(void)
{
    static uint64_t cps;
    if (cps == 0) cps = SYSPAGE_ENTRY(qtime)->cycles_per_sec;
    uint64_t c = ClockCycles();
    return (c / cps) * 1000000ULL + (c % cps) * 1000000ULL / cps;
}

/* Real-time FIFO scheduling: a ready thread at a higher priority always
 * preempts a lower one, so safety work is never stuck behind UI work. */
int cockpit_set_fifo(int priority)
{
    struct sched_param sp = { .sched_priority = priority };
    return pthread_setschedparam(pthread_self(), SCHED_FIFO, &sp);
}

const char *cockpit_key(size_t *len)
{
    const char *k = getenv("COCKPIT_KEY");
    if (k == NULL || *k == '\0') k = COCKPIT_DEFAULT_KEY;
    *len = strlen(k);
    return k;
}

void cockpit_sign(sensor_report_t *r)
{
    size_t klen;
    const char *k = cockpit_key(&klen);
    hmac_sha256((const uint8_t *)k, klen, (const uint8_t *)r, offsetof(sensor_report_t, mac), r->mac);
}

int cockpit_verify(const sensor_report_t *r)
{
    size_t klen;
    uint8_t expect[32], diff = 0;
    const char *k = cockpit_key(&klen);
    hmac_sha256((const uint8_t *)k, klen, (const uint8_t *)r, offsetof(sensor_report_t, mac), expect);
    for (int i = 0; i < 32; i++) diff |= expect[i] ^ r->mac[i];   /* constant time */
    return diff == 0;
}

int sensor_from_name(const char *name)
{
    for (int i = 0; i < SENSOR_COUNT; i++)
        if (strcmp(name, SENSOR_NAMES[i]) == 0) return i;
    return -1;
}
