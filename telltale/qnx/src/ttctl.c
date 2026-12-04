#include "telltale.h"
#include "ipc.h"
#include "ledger.h"

#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

static int as_user(int argc, char **argv)
{
    if (argc < 4 || geteuid() != 0) {
        errno = EACCES;
        return -1;
    }
    char *end;
    errno = 0;
    unsigned long uid = strtoul(argv[2], &end, 10);
    if (errno != 0 || end == argv[2] || *end != '\0' || uid == 0 || uid > 65534) {
        errno = EINVAL;
        return -1;
    }
    if (tt_set_identity((uid_t)uid) == -1)
        return -1;
    execvp(argv[3], &argv[3]);
    return -1;
}

static int request_crash(void)
{
    int coid = name_open(TT_CRASH_NAME, 0);
    if (coid == -1)
        return -1;
    uint16_t command = TT_MSG_CRASH;
    int result = tt_send(coid, &command, sizeof command, UINT64_C(6500000000));
    int saved = errno;
    tt_ipc_close(coid);
    errno = saved;
    return result;
}

static int mode_command(const char *mode)
{
    const char *command;
    if (strcmp(mode, "sharing") == 0)
        command = "unfollow off\n";
    else if (strcmp(mode, "discreet") == 0)
        command = "unfollow discreet\n";
    else if (strcmp(mode, "unfollow") == 0)
        command = "unfollow on\n";
    else {
        errno = EINVAL;
        return -1;
    }
    int fd = open(TT_CONTROL, O_WRONLY | O_CLOEXEC);
    if (fd == -1)
        return -1;
    return tt_close(fd, tt_write_all(fd, command, strlen(command)));
}

static int confirm_command(void)
{
    /* C1 + D6: in-car confirmation requires kernel-verified uid 205 (TT_CONSOLE).
     * When invoked by root on the QNX console, drop to uid 205 first. */
    if (geteuid() == 0 && tt_set_identity(TT_CONSOLE) == -1)
        return -1;
    int fd = open(TT_CONFIRM, O_WRONLY | O_CLOEXEC);
    if (fd == -1)
        return -1;
    return tt_close(fd, tt_write_all(fd, "confirm\n", 8));
}

static int cancel_command(void)
{
    int fd = open(TT_CONTROL, O_WRONLY | O_CLOEXEC);
    if (fd == -1)
        return -1;
    return tt_close(fd, tt_write_all(fd, "cancel_request\n", 15));
}

static int verify(const char *path)
{
    uint8_t key[TT_KEY_BYTES];
    if (tt_load_key(key) == -1)
        return -1;
    int fd = open(path, O_RDONLY | O_CLOEXEC | O_NOFOLLOW);
    if (fd == -1)
        return -1;
    struct stat path_st, ledger_st;
    if (fstat(fd, &path_st) == -1)
        return tt_close(fd, -1);
    struct tt_chain chain;
    int status = tt_verify(fd, key, &chain);
    if (tt_close(fd, status < 0 ? -1 : 0) == -1)
        return -1;

    /* Check persisted entry count against tail truncation when verifying the live ledger. */
    if (status == 0 && stat(TT_LEDGER_FILE, &ledger_st) == 0 &&
        path_st.st_ino == ledger_st.st_ino && path_st.st_dev == ledger_st.st_dev) {
        uint64_t min_entries = 0;
        if (tt_load(TT_LEDGER_COUNT_FILE, &min_entries, sizeof min_entries) == 0) {
            if (chain.entries < min_entries)
                status = 1;
        } else if (errno != ENOENT) {
            return -1;
        }
    }
    if (status == 0)
        printf("{\"ok\":true,\"entries\":%" PRIu64 ",\"bad_entry\":null}\n", chain.entries);
    else if (status == 1)
        printf("{\"ok\":false,\"entries\":%" PRIu64 ",\"bad_entry\":%" PRIu64 "}\n",
               chain.entries, chain.entries);
    return status;
}

int main(int argc, char **argv)
{
    int result;
    if (argc >= 2 && strcmp(argv[1], "as") == 0)
        result = as_user(argc, argv);
    else if (argc == 2 && strcmp(argv[1], "crash") == 0)
        result = request_crash();
    else if (argc == 3 && strcmp(argv[1], "mode") == 0)
        result = mode_command(argv[2]);
    else if (argc == 2 && strcmp(argv[1], "confirm") == 0)
        result = confirm_command();
    else if (argc == 2 && strcmp(argv[1], "cancel") == 0)
        result = cancel_command();
    else if (argc == 3 && strcmp(argv[1], "verify") == 0)
        result = verify(argv[2]);
    else {
        fprintf(stderr, "usage: ttctl as UID COMMAND [ARGS] | crash | mode MODE | confirm | cancel | verify FILE\n");
        return 2;
    }
    if (result < 0) {
        int error = errno;
        perror(argv[1]);
        return error == EACCES || error == EPERM ? 3 : 2;
    }
    return result;
}
