/*
 * sensor - one simulated vehicle sensor ECU, running as its own QNX process.
 *
 *   sensor speed | battery | tires
 *
 * A QNX timer delivers a *pulse* (a tiny kernel message) to this process every
 * SENSOR_PERIOD_MS. On each pulse the sensor builds a reading, signs it with
 * HMAC-SHA256 and MsgSend()s it to the hub through /dev/vehicle. The hub's
 * reply may carry a fault-injection command for the demo.
 */
#include <errno.h>
#include <fcntl.h>
#include <math.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <sys/neutrino.h>
#include "cockpit.h"

#define PULSE_TICK (_PULSE_CODE_MINAVAIL)

static int   g_id;
static float g_drift;       /* battery thermal drift, degrees C */
static int   g_drifting;

static float noise(float amp) { return amp * ((float)rand() / (float)RAND_MAX * 2.0f - 1.0f); }

/* Readings follow a smooth "drive cycle" based on the system clock, so a
 * restarted sensor continues where the old one left off. */
static void simulate(float v[6])
{
    double t = (double)cockpit_now_us() / 1e6;
    memset(v, 0, sizeof(float) * 6);
    switch (g_id) {
    case SENSOR_SPEED: {
        float speed = (float)(62.0 + 48.0 * sin(t / 9.0) + 6.0 * sin(t * 1.7)) + noise(0.4f);
        if (speed < 0) speed = 0;
        int gear = speed < 15 ? 1 : speed < 30 ? 2 : speed < 50 ? 3 : speed < 70 ? 4 : speed < 95 ? 5 : 6;
        static const float ratio[7] = { 0, 110, 70, 48, 37, 30, 25 };
        v[0] = speed;
        v[1] = 850.0f + speed * ratio[gear] * 0.9f + noise(15);
        v[2] = (float)gear;
        break;
    }
    case SENSOR_BATTERY:
        if (g_drifting) g_drift += 0.15f;          /* ~3 C per second at 20 Hz */
        v[0] = (float)(34.0 + 2.5 * sin(t / 40.0)) + g_drift + noise(0.05f);   /* temp C */
        v[1] = (float)(76.0 - fmod(t / 120.0, 6.0));                              /* SoC %  */
        v[2] = 398.0f - g_drift * 0.4f + noise(0.3f);                              /* volts  */
        break;
    case SENSOR_TIRES:
        for (int i = 0; i < 4; i++) v[i] = 33.0f + (i >= 2 ? 0.6f : 0.0f) + noise(0.05f);
        break;
    }
}

static void apply_command(uint32_t cmd)
{
    switch (cmd) {
    case CMD_CRASH:
        fprintf(stderr, "sensor %s (pid %d): injected crash (NULL write)\n", SENSOR_NAMES[g_id], getpid());
        *(volatile int *)0 = 1;                    /* a real segfault, like a buggy driver */
        break;
    case CMD_FREEZE:
        fprintf(stderr, "sensor %s (pid %d): injected hang\n", SENSOR_NAMES[g_id], getpid());
        for (;;) sleep(1);                         /* alive but silent: only a watchdog can tell */
    case CMD_DRIFT:
        g_drifting = 1;
        break;
    case CMD_RESET:
        g_drifting = 0;
        g_drift = 0;
        break;
    }
}

int main(int argc, char **argv)
{
    if (argc < 2 || (g_id = sensor_from_name(argv[1])) < 0) {
        fprintf(stderr, "usage: %s speed|battery|tires\n", argv[0]);
        return 1;
    }
    cockpit_set_fifo(SENSOR_PRIORITY[g_id]);
    srand((unsigned)(getpid() ^ cockpit_now_us()));

    /* Periodic timer -> pulse on our own channel. */
    int chid = ChannelCreate(0);
    int self = ConnectAttach(0, 0, chid, _NTO_SIDE_CHANNEL, 0);
    struct sigevent ev;
    SIGEV_PULSE_INIT(&ev, self, SENSOR_PRIORITY[g_id], PULSE_TICK, 0);
    timer_t tid;
    if (chid == -1 || self == -1 || timer_create(CLOCK_MONOTONIC, &ev, &tid) == -1) {
        perror("sensor: timer setup");
        return 1;
    }
    /* First tick after 1 ms, so a restarted sensor reports immediately. */
    struct itimerspec its = { .it_value = { 0, 1000000L },
                              .it_interval = { 0, SENSOR_PERIOD_MS * 1000000L } };
    timer_settime(tid, 0, &its, NULL);

    int hub = -1;
    uint32_t seq = 0;
    for (;;) {
        struct _pulse pulse;
        if (MsgReceive(chid, &pulse, sizeof pulse, NULL) != 0) continue;   /* 0 = pulse */

        if (hub == -1 && (hub = open(COCKPIT_DEVICE, O_RDWR)) == -1) continue;  /* hub not up yet */

        sensor_report_t r;
        memset(&r, 0, sizeof r);
        r.type = MSG_SENSOR_REPORT;
        r.version = 1;
        r.sensor_id = (uint32_t)g_id;
        r.pid = getpid();
        r.seq = ++seq;
        simulate(r.values);
        r.sent_us = cockpit_now_us();
        cockpit_sign(&r);

        hub_reply_t rep = { 0 };
        if (MsgSend(hub, &r, sizeof r, &rep, sizeof rep) == -1) {
            close(hub);            /* hub restarted: reconnect on the next tick */
            hub = -1;
            continue;
        }
        if (rep.command != CMD_NONE) apply_command(rep.command);
    }
}
