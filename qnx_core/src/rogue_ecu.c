/*
 * rogue_ecu - a compromised node that injects forged readings, for the demo.
 *
 *   rogue_ecu [sensor] [count]
 *
 * It does not know the vehicle key, so it signs with a guess, and it claims to
 * be the real sensor's process. The hub catches both: the HMAC fails, and the
 * kernel tells the hub the sender's real pid, which no process can fake.
 */
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/neutrino.h>
#include "cockpit.h"

int main(int argc, char **argv)
{
    int id = argc > 1 ? sensor_from_name(argv[1]) : SENSOR_SPEED;
    int count = argc > 2 ? atoi(argv[2]) : 20;
    if (id < 0) id = SENSOR_SPEED;

    int hub = open(COCKPIT_DEVICE, O_RDWR);
    if (hub == -1) { perror("rogue_ecu: open " COCKPIT_DEVICE); return 1; }

    static const char guess[] = "password123";
    int rejected = 0;
    for (int i = 0; i < count; i++) {
        sensor_report_t r;
        memset(&r, 0, sizeof r);
        r.type = MSG_SENSOR_REPORT;
        r.version = 1;
        r.sensor_id = (uint32_t)id;
        r.pid = 1;                     /* pretend to be someone else */
        r.seq = 0x7fffffff;
        r.values[0] = 250.0f;          /* "you are doing 250 km/h" */
        r.values[1] = 7000.0f;
        r.values[2] = 6.0f;
        r.sent_us = cockpit_now_us();
        hmac_sha256((const uint8_t *)guess, sizeof guess - 1,
                    (const uint8_t *)&r, offsetof(sensor_report_t, mac), r.mac);
        hub_reply_t rep = { 0 };
        if (MsgSend(hub, &r, sizeof r, &rep, sizeof rep) == -1 || rep.status != 0) rejected++;
        usleep(50000);
    }
    printf("rogue_ecu: sent %d forged %s packets, %d rejected\n", count, SENSOR_NAMES[id], rejected);
    return 0;
}
