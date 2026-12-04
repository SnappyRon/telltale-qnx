#ifndef TELLTALE_DEVICES_H
#define TELLTALE_DEVICES_H

/* T-CORE-2 Part C/D: shared constants for /dev/obd and /dev/ble */

#define TT_OBD_DEV "/dev/obd"
#define TT_BLE_DEV "/dev/ble"

enum {
    TT_OBD_SCANNER = 270,
    TT_OBD_DONGLE = 271,
    TT_BLE = 280
};

enum {
    TT_OBD_PRIO = 22
};

#endif
