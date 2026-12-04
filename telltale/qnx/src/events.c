#include "telltale.h"

#include <errno.h>
#include <fcntl.h>
#include <stdarg.h>
#include <stdio.h>
#include <sys/stat.h>
#include <unistd.h>

static void refresh_rotated_fd(int fd)
{
    struct stat fd_st, path_st;
    if (fstat(fd, &fd_st) == -1 || stat(TT_EVENT_FILE, &path_st) == -1)
        return;
    if (fd_st.st_ino == path_st.st_ino && fd_st.st_dev == path_st.st_dev)
        return;
    int fresh = open(TT_EVENT_FILE, O_WRONLY | O_APPEND | O_CLOEXEC | O_NOFOLLOW);
    if (fresh == -1)
        return;
    if (dup2(fresh, fd) == -1)
        perror("rebind rotated event log");
    if (close(fresh) == -1)
        perror("close temporary rotated event fd");
}

void tt_event(int fd, const char *format, ...)
{
    if (fd < 0)
        return;
    char line[512];
    va_list args;
    va_start(args, format);
    int len = vsnprintf(line, sizeof line - 1, format, args);
    va_end(args);
    if (len < 0 || (size_t)len >= sizeof line - 1) {
        fprintf(stderr, "Telltale event exceeds the JSONL record limit\n");
        return;
    }

    /* Each producer uses O_APPEND and makes one write per complete record. */
    refresh_rotated_fd(fd);
    line[len++] = '\n';
    ssize_t result;
    do {
        result = write(fd, line, (size_t)len);
    } while (result == -1 && errno == EINTR);
    if (result == -1)
        perror("append Telltale event");
    else if (result != len)
        fprintf(stderr, "short write appending Telltale event\n");
}
