#include "telltale.h"
#include "ipc.h"

#include <errno.h>
#include <stdio.h>
#include <stdlib.h>

struct waypoint {
    int32_t lat_e6, lon_e6, kmh;
    uint16_t ignition;
};

/* Synthetic loop through central Sydney. The parked samples turn ignition off
 * before the next lap starts a new trip. Coordinates use integer microdegrees. */
static const struct waypoint route[] = {
    {-33868820, 151209290,  0, 1}, {-33869040, 151208960, 18, 1},
    {-33869620, 151208410, 29, 1}, {-33870050, 151207900, 38, 1},
    {-33869560, 151206870, 34, 1}, {-33868610, 151206100, 40, 1},
    {-33867710, 151206440, 31, 1}, {-33866990, 151207000, 29, 1},
    {-33866390, 151208170, 42, 1}, {-33866640, 151209070, 46, 1},
    {-33867270, 151209760, 35, 1}, {-33868140, 151209470, 20, 1},
    {-33868820, 151209290,  0, 0}, {-33868820, 151209290,  0, 0}
};

int main(void)
{
    const size_t count = sizeof route / sizeof route[0];
    size_t sample = 0;
    uint32_t trip = 1;
    int coid = -1;
    for (;;) {
        const struct waypoint *point = &route[sample];
        struct tt_fix fix = {
            .type = TT_MSG_FIX, .ignition = point->ignition, .lat_e6 = point->lat_e6,
            .lon_e6 = point->lon_e6, .kmh = point->kmh, .trip = trip
        };
        if (coid == -1)
            coid = name_open(TT_GNSS_NAME, 0);
        if (coid != -1 && tt_send(coid, &fix, sizeof fix, UINT64_C(200000000)) == -1) {
            if (errno != EBADF && errno != ESRCH && errno != ETIMEDOUT && errno != ENXIO)
                perror("send simulated GNSS fix");
            tt_ipc_close(coid);
            coid = -1;
        }
        if (++sample == count) {
            sample = 0;
            trip = trip == UINT32_MAX ? 1 : trip + 1;
        }
        if (tt_sleep_ms(1000) == -1) {
            perror("pace simulated GNSS route");
            return EXIT_FAILURE;
        }
    }
}
