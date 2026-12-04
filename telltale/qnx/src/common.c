#include "telltale.h"

#include <errno.h>
#include <fcntl.h>
#include <grp.h>
#include <stdio.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

const char *const tt_mode_name[TT_MODE_COUNT] = {
    [TT_UNFOLLOW] = "unfollow", [TT_DISCREET] = "discreet", [TT_SHARING] = "sharing"
};

int64_t tt_ms(clockid_t clock)
{
    struct timespec ts;
    if (clock_gettime(clock, &ts) == -1)
        return -1;
    return (int64_t)ts.tv_sec * 1000 + ts.tv_nsec / 1000000;
}

int tt_sleep_ms(long ms)
{
    if (ms < 0) {
        errno = EINVAL;
        return -1;
    }
    struct timespec remaining = {ms / 1000, ms % 1000 * 1000000};
    while (nanosleep(&remaining, &remaining) == -1) {
        if (errno != EINTR)
            return -1;
    }
    return 0;
}

bool tt_driver(uid_t uid)
{
    return uid == 0 || uid == TT_DRIVER;
}

bool tt_valid_fix(const struct tt_fix *fix)
{
    return fix->type == TT_MSG_FIX && fix->ignition <= 1 && fix->trip > 0 &&
           fix->lat_e6 >= -90000000 && fix->lat_e6 <= 90000000 &&
           fix->lon_e6 >= -180000000 && fix->lon_e6 <= 180000000 &&
           fix->kmh >= 0 && fix->kmh <= 300 && (fix->ignition || fix->kmh == 0);
}

int tt_close(int fd, int result)
{
    const int saved = errno;
    if (close(fd) == -1 && result == 0)
        return -1;
    errno = saved;
    return result;
}

int tt_read_exact(int fd, void *buffer, size_t size)
{
    unsigned char *cursor = buffer;
    while (size > 0) {
        ssize_t n = read(fd, cursor, size);
        if (n == -1) {
            if (errno == EINTR)
                continue;
            return -1;
        }
        if (n == 0) {
            errno = EINVAL;
            return -1;
        }
        cursor += n;
        size -= (size_t)n;
    }
    return 0;
}

int tt_write_all(int fd, const void *buffer, size_t size)
{
    const unsigned char *cursor = buffer;
    while (size > 0) {
        ssize_t n = write(fd, cursor, size);
        if (n == -1) {
            if (errno == EINTR)
                continue;
            return -1;
        }
        if (n == 0) {
            errno = EIO;
            return -1;
        }
        cursor += n;
        size -= (size_t)n;
    }
    return 0;
}

int tt_load(const char *path, void *buffer, size_t size)
{
    int fd = open(path, O_RDONLY | O_CLOEXEC | O_NOFOLLOW | O_NONBLOCK);
    if (fd == -1)
        return -1;
    int result = tt_read_exact(fd, buffer, size);
    if (result == 0) {
        char extra;
        ssize_t n;
        do {
            n = read(fd, &extra, 1);
        } while (n == -1 && errno == EINTR);
        if (n > 0)
            errno = EINVAL;
        if (n != 0)
            result = -1;
    }
    return tt_close(fd, result);
}

int tt_load_key(uint8_t key[TT_KEY_BYTES])
{
    int fd = open(TT_KEY_FILE, O_RDONLY | O_CLOEXEC | O_NOFOLLOW | O_NONBLOCK);
    if (fd == -1)
        return -1;
    struct stat status;
    if (fstat(fd, &status) == -1)
        return tt_close(fd, -1);
    if (!S_ISREG(status.st_mode) || status.st_uid != 0 ||
        (status.st_mode & 077) != 0 || status.st_size != TT_KEY_BYTES) {
        errno = EINVAL;
        return tt_close(fd, -1);
    }
    return tt_close(fd, tt_read_exact(fd, key, TT_KEY_BYTES));
}

int tt_unlink(const char *path)
{
    if (unlink(path) == -1 && errno != ENOENT)
        return -1;
    return 0;
}

int tt_store(const char *path, const void *buffer, size_t size, bool durable)
{
    char tmp[128];
    int n = snprintf(tmp, sizeof tmp, "%s.tmp", path);
    if (n < 0 || (size_t)n >= sizeof tmp) {
        errno = ENAMETOOLONG;
        return -1;
    }

    int fd = open(tmp, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0600);
    if (fd == -1)
        return -1;
    int result = tt_write_all(fd, buffer, size);
    if (result == 0 && durable)
        result = fsync(fd);
    result = tt_close(fd, result);
    if (result == 0)
        result = rename(tmp, path);
    if (result != 0) {
        int saved = errno;
        if (tt_unlink(tmp) == -1)
            perror("remove incomplete state");
        errno = saved;
        return -1;
    }

    /* QNX's guest filesystem rejects fsync on directories. Synced file contents
     * and atomic rename cover the supervisor's process-death failure model. */
    return 0;
}

int tt_set_identity(uid_t uid)
{
    if (uid == 0)
        return 0;
    if (setgroups(0, NULL) == -1 || setgid((gid_t)uid) == -1 || setuid(uid) == -1)
        return -1;
    return 0;
}
