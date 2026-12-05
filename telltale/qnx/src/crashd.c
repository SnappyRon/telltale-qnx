#include "telltale.h"
#include "ipc.h"

#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/procmgr.h>
#include <unistd.h>

static int send_crash(void)
{
    /* Retry while the supervisor replaces a guardian that died during delivery. */
    for (int attempt = 0; attempt < 50; ++attempt) {
        int coid = name_open(TT_PULSE_NAME, 0);
        if (coid != -1) {
            struct tt_crash_ack ack = {.type = TT_MSG_CRASH_ACK, .cycles = ClockCycles()};
            int status = MsgSendPulsePtr(coid, TT_CRASH_PRIO, TT_PULSE_CRASH,
                                         (void *)(uintptr_t)ack.cycles);
            if (status != -1)
                status = tt_send(coid, &ack, sizeof ack, UINT64_C(100000000));
            int saved = errno;
            tt_ipc_close(coid);
            if (status == 0)
                return EOK;
            if (saved == EPERM || saved == EACCES)
                return saved;
        }
        if (tt_sleep_ms(20) == -1)
            return errno;
    }
    return ETIMEDOUT;
}

int main(void)
{
    /* Pin to CPU 0 (matching locd's crash thread) for SMP ClockCycles() deltas. */
    if (ThreadCtl(_NTO_TCTL_RUNMASK, (void *)(uintptr_t)0x01) == -1) {
        perror("pin crashd to CPU 0");
        return EXIT_FAILURE;
    }
    name_attach_t *channel = tt_fixed_channel(TT_CRASH_NAME);
    if (channel == NULL) {
        perror("attach crash sensor");
        return EXIT_FAILURE;
    }

    /* Only the supervisor grants these two abilities to UID 260. Publishing
     * names is finished, but sending a pulse to root still needs CONNECTION. */
    int status = procmgr_ability(0, PROCMGR_ADN_NONROOT | PROCMGR_AOP_DENY |
                                 PROCMGR_AOP_LOCK | PROCMGR_AID_PATHSPACE,
                                 PROCMGR_AID_EOL);
    if (status != EOK) {
        fprintf(stderr, "crashd: drop PATHSPACE: %s\n", strerror(status));
        return EXIT_FAILURE;
    }

    for (;;) {
        union {
            struct _pulse pulse;
            uint16_t command;
        } input;
        struct _msg_info info;
        rcvid_t rcvid = MsgReceive(channel->chid, &input, sizeof input, &info);
        if (rcvid == -1) {
            if (errno == EINTR)
                continue;
            perror("receive simulated crash command");
            return EXIT_FAILURE;
        }
        if (rcvid == 0) {
            tt_disconnect(&input.pulse);
            continue;
        }
        uid_t uid;
        status = tt_client_uid(info.scoid, &uid);
        if (status == EOK && !tt_driver(uid))
            status = EACCES;
        if (status == EOK) {
            if (info.srcmsglen != sizeof input.command || info.msglen != sizeof input.command ||
                input.command != TT_MSG_CRASH)
                status = EINVAL;
            else
                status = send_crash();
        }
        tt_reply(rcvid, status);
    }
}
