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

/* SOS-load fix: the SOS client (uid 240) parks on locd's FIFO-40 crash
 * channel (TT_PULSE_NAME) instead of on /dev/location. That thread never
 * touches the filesystem, so re-arming between crashes cannot queue behind
 * other clients' ledger fsyncs (devb-virtio workers run at a fixed 21).
 * locd replies with the same text as an SOS read once a crash newer than
 * served_cycles is released and a fix is valid. */
enum { TT_MSG_SOS_WAIT = 0x7106 };

struct tt_sos_wait {
    uint16_t type;          /* TT_MSG_SOS_WAIT */
    uint16_t reserved[3];
    uint64_t served_cycles; /* crash already delivered to this client (0 = none) */
};

#endif
