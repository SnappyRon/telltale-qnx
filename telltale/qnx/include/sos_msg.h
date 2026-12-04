#ifndef TELLTALE_SOS_MSG_H
#define TELLTALE_SOS_MSG_H

#include <stdint.h>
#include <sys/iomgr.h>
#include <sys/iomsg.h>

/* T-CORE-3: _IO_MSG payload on /dev/location from uid 240 (TT_SOS) to report
 * measured end-to-end SOS wake-up latency when events.jsonl is 0640 root:200. */
enum {
    TT_SOS_MGRID = _IOMGR_PRIVATE_BASE + 0x54,
    TT_SOS_SUB_E2E = 1
};

struct tt_sos_e2e_msg {
    struct _io_msg hdr;
    int64_t latency_us;
    int64_t e2e_latency_us;
    int64_t ts_ms;
};

#endif
