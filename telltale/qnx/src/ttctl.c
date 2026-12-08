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

/* C1: the in-car confirm. On the QNX console this stands in for the in-car
 * control: run as root it drops to uid 205 first; the kernel supplies that uid
 * to locd, and locd refuses any other uid (at open, read and write). */
#define CONFIRM_REPORTED (-2) /* refusal already printed; exit 3 */
static int confirm_refused(void)
{
    /* R3A-07: printed for a refusal at open(), read() or write(). */
    fputs("Refused: only the in-car control identity (uid 205) may confirm. Nothing changed.\n", stderr);
    errno = EACCES;
    return CONFIRM_REPORTED;
}

static int confirm(const char *expected)
{
    if (geteuid() == 0 && tt_set_identity(TT_HMI) == -1)
        return -1;
    int fd = open(TT_CONFIRM, O_RDWR | O_CLOEXEC);
    if (fd == -1)
        return errno == EACCES ? confirm_refused() : -1;
    char text[160];
    ssize_t n;
    do {
        n = read(fd, text, sizeof text - 1);
    } while (n == -1 && errno == EINTR);
    if (n <= 0) {
        bool denied = n == -1 && errno == EACCES;
        int status = tt_close(fd, -1);
        return denied ? confirm_refused() : status;
    }
    text[n] = '\0';
    char target[24];
    long long left = 0;
    unsigned long long seq = 0;
    const char *sp = strstr(text, " seq="), *lp = strstr(text, " remaining_ms=");
    bool parsed = strncmp(text, "pending ", 8) == 0 && sp != NULL && lp != NULL &&
                  sscanf(sp, " seq=%llu", &seq) == 1 && sscanf(lp, " remaining_ms=%lld", &left) == 1;
    if (parsed && sscanf(text, "pending mode=%15s", target) != 1)
        snprintf(target, sizeof target, "%s", strncmp(text, "pending obd_unblock", 19) == 0
                                                  ? "OBD unblock" : "request");
    if (!parsed) {
        fputs(text, stdout);
        errno = ENOENT; /* nothing is waiting for the driver */
        return tt_close(fd, -1);
    }
    if (expected != NULL) {
        char *end;
        errno = 0;
        unsigned long long want = strtoull(expected, &end, 10);
        if (errno != 0 || end == expected || *end != '\0') {
            errno = EINVAL;
            return tt_close(fd, -1);
        }
        seq = want; /* locd rejects a seq that is not the held request (ESTALE) */
    }
    char command[48];
    int len = snprintf(command, sizeof command, "confirm %llu\n", seq);
    if (len < 0 || (size_t)len >= sizeof command) {
        errno = EOVERFLOW;
        return tt_close(fd, -1);
    }
    if (tt_close(fd, tt_write_all(fd, command, (size_t)len)) == -1) {
        if (errno == EACCES)
            return confirm_refused();
        return -1;
    }
    printf("in-car confirm: switch to %s (request seq=%llu, %lld ms left)\n", target, seq, left);
    if (strcmp(target, "OBD unblock") == 0)
        printf("committed: OBD unblock\n");
    else
        printf("committed: mode=%s\n", target);
    return 0;
}

static int control_write(const char *command)
{
    int fd = open(TT_CONTROL, O_WRONLY | O_CLOEXEC);
    if (fd == -1)
        return -1;
    return tt_close(fd, tt_write_all(fd, command, strlen(command)));
}

/* C2: the same supervisor request as the dashboard's reset_demo (uid 200 only). */
static int reset_demo(void)
{
    int coid = name_open(TT_SUPER_NAME, 0);
    if (coid == -1)
        return -1;
    struct tt_sup_req req = {.type = TT_MSG_SUPER, .op = TT_SUP_RESET_DEMO};
    struct tt_sup_rep rep;
    int result = tt_send_recv(coid, &req, sizeof req, &rep, sizeof rep, UINT64_C(7000000000));
    int saved = errno;
    tt_ipc_close(coid);
    errno = saved;
    return result;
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
    /* Truncation check for the live ledger. Read ledger.count BEFORE the
     * verify snapshot: locd bumps the count only after its append is durable,
     * so a count read first never exceeds what the snapshot holds. Read after,
     * a concurrent append made a healthy ledger look truncated (seen on
     * target B while locd was writing receipts). */
    bool live = stat(TT_LEDGER_FILE, &ledger_st) == 0 &&
                path_st.st_ino == ledger_st.st_ino && path_st.st_dev == ledger_st.st_dev;
    uint64_t min_entries = 0;
    if (live && tt_load(TT_LEDGER_COUNT_FILE, &min_entries, sizeof min_entries) == -1) {
        if (errno != ENOENT)
            return tt_close(fd, -1);
        min_entries = 0;
    }
    struct tt_chain chain;
    int status = tt_verify(fd, key, &chain);
    if (tt_close(fd, status < 0 ? -1 : 0) == -1)
        return -1;
    if (status == 0 && live && chain.entries < min_entries)
        status = 1;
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
    else if (argc == 3 && strcmp(argv[1], "verify") == 0)
        result = verify(argv[2]);
    else if ((argc == 2 || argc == 3) && strcmp(argv[1], "confirm") == 0) /* C1 */
        result = confirm(argc == 3 ? argv[2] : NULL);
    else if (argc == 2 && strcmp(argv[1], "cancel") == 0) /* C1 */
        result = control_write("cancel\n");
    else if ((argc == 2 || argc == 3) && strcmp(argv[1], "seed-week") == 0) { /* D-AI-01: as root */
        char cmd[32];
        snprintf(cmd, sizeof cmd, "seed week %s\n", argc == 3 ? argv[2] : "7");
        result = control_write(cmd);
    }
    else if (argc == 2 && strcmp(argv[1], "reset") == 0) /* C2 */
        result = reset_demo();
    else {
        fprintf(stderr, "usage: ttctl as UID COMMAND [ARGS] | crash | mode MODE | verify FILE"
                        " | confirm [SEQ] | cancel | reset\n");
        return 2;
    }
    if (result == CONFIRM_REPORTED)
        return 3;
    if (result < 0) {
        int error = errno;
        perror(argv[1]);
        return error == EACCES || error == EPERM ? 3 : 2;
    }
    return result;
}
