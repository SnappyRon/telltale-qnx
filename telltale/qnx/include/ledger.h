#ifndef TELLTALE_LEDGER_H
#define TELLTALE_LEDGER_H

#include "telltale.h"

struct tt_chain {
    uint64_t entries;
    off_t size;
    char previous[TT_MAC_HEX];
};

struct tt_ledger {
    int fd;
    bool writable;
    struct tt_chain chain;
    uint8_t key[TT_KEY_BYTES];
};

struct tt_proof {
    bool has_unfollow;
    uint64_t since_seq;
    int64_t since_ts_ms;
    uint64_t refused;
    uint64_t cloud_disclosures;
    /* C1 (additive): filled by tt_ledger_scan for locd's restart checks. */
    int last_mode;            /* last signed driver|mode entry, or -1 if none */
    bool request_open;        /* a driver|mode-request has no signed outcome */
    uint64_t request_seq;
    char request_target[16];
    bool seeded;              /* G3a-04: a seed-synthetic receipt after the last demo-reset */
};

/* A nonnegative result is 0 for intact or 1 for a bad entry at chain->entries. */
int tt_verify(int fd, const uint8_t key[TT_KEY_BYTES], struct tt_chain *chain);
int tt_ledger_open(struct tt_ledger *ledger);
int tt_ledger_scan(const struct tt_ledger *ledger, struct tt_proof *proof);
int tt_receipt(struct tt_ledger *ledger, int64_t ts_ms, const char *client,
               const char *precision, const char *data);
int tt_tamper_copy(uint64_t *entries, uint64_t *bad_entry);

#endif
