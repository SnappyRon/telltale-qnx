#ifndef TELLTALE_IPC_H
#define TELLTALE_IPC_H

#include <stddef.h>
#include <stdint.h>
#include <sys/types.h>
#include <sys/neutrino.h>
#include <sys/dispatch.h>

int tt_client_uid(int scoid, uid_t *uid);
int tt_client_uid_ext(int scoid, uid_t *uid);
void tt_reply(rcvid_t rcvid, int status);
void tt_ipc_close(int coid);
int tt_send(int coid, const void *message, size_t size, uint64_t timeout_ns);
int tt_send_recv(int coid, const void *message, size_t size,
                 void *reply, size_t reply_size, uint64_t timeout_ns);
name_attach_t *tt_fixed_channel(const char *name);
void tt_disconnect(const struct _pulse *pulse);

#endif
