#include "telltale.h"

#include <errno.h>
#include <stdarg.h>
#include <stdio.h>
#include <unistd.h>

void tt_event(int fd, const char *format, ...)
{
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
