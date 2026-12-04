#include "ipc.h"

#include <errno.h>
#include <stdio.h>
#include <time.h>

int tt_client_uid(int scoid, uid_t *uid)
{
    struct _client_info client;
    if (ConnectClientInfo(scoid, &client, 0) == -1)
        return errno;
    *uid = client.cred.euid;
    return EOK;
}

int tt_client_uid_ext(int scoid, uid_t *uid)
{
    struct _client_info *info = NULL;
    if (ConnectClientInfoExt(scoid, &info, 0) == -1)
        return errno;
    *uid = info->cred.euid;
    if (ClientInfoExtFree(&info) == -1)
        perror("ClientInfoExtFree");
    return EOK;
}

void tt_reply(rcvid_t rcvid, int status)
{
    int result = status == EOK ? MsgReply(rcvid, EOK, NULL, 0) : MsgError(rcvid, status);
    if (result == -1 && errno != ESRCH)
        perror("reply to Telltale IPC");
}

void tt_ipc_close(int coid)
{
    if (name_close(coid) == -1)
        perror("name_close");
}

int tt_send(int coid, const void *message, size_t size, uint64_t timeout_ns)
{
    return tt_send_recv(coid, message, size, NULL, 0, timeout_ns);
}

int tt_send_recv(int coid, const void *message, size_t size,
                 void *reply, size_t reply_size, uint64_t timeout_ns)
{
    if (TimerTimeout(CLOCK_MONOTONIC, _NTO_TIMEOUT_SEND | _NTO_TIMEOUT_REPLY,
                     NULL, &timeout_ns, NULL) == -1)
        return -1;
    return MsgSend(coid, message, size, reply, reply_size) == -1 ? -1 : 0;
}

name_attach_t *tt_fixed_channel(const char *name)
{
    int chid = ChannelCreate(_NTO_CHF_FIXED_PRIORITY | _NTO_CHF_DISCONNECT | _NTO_CHF_UNBLOCK);
    if (chid == -1)
        return NULL;
    dispatch_t *dispatch = dispatch_create_channel(chid, 0);
    if (dispatch == NULL)
        return NULL; /* This is a startup failure. The caller exits and QNX reclaims the channel. */
    return name_attach(dispatch, name, 0);
}

void tt_disconnect(const struct _pulse *pulse)
{
    if (pulse->code == _PULSE_CODE_DISCONNECT && ConnectDetach(pulse->scoid) == -1)
        perror("detach disconnected Telltale client");
}
