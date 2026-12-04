/*
 * client.c — THROWAWAY spike helper for Telltale.
 *   client once            open /dev/location, read one line
 *   client hold SECS       open, read, wait SECS, read again on the SAME handle
 *   client spam N          non-compliant app: reopen + read N times, count refusals
 * Run under a uid with runas (210 nav, 220 cloud, 230 insurer, 240 sos).
 */
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

static const char *who(void)
{
    switch (getuid()) { case 210: return "navigation"; case 220: return "cloud"; case 230: return "insurer"; case 240: return "sos"; }
    return "unknown-app";
}

static int read_line(int fd, char *buf, size_t sz)
{
    if (lseek(fd, 0, SEEK_SET) == -1) return -1;
    ssize_t n = read(fd, buf, sz - 1);
    if (n < 0) return -1;
    buf[n] = '\0';
    buf[strcspn(buf, "\n")] = '\0';
    return 0;
}

int main(int argc, char **argv)
{
    char buf[160];
    const char *cmd = argc > 1 ? argv[1] : "once";
    if (strcmp(cmd, "spam") == 0) {
        int n = argc > 2 ? atoi(argv[2]) : 20, ok = 0, denied = 0;
        for (int i = 0; i < n; i++) {
            int fd = open("/dev/location", O_RDONLY);
            if (fd == -1 || read_line(fd, buf, sizeof buf) == -1) denied++; else ok++;
            if (fd != -1) close(fd);
        }
        printf("  %-11s non-compliant app tried %d times: %d got location, %d refused\n", who(), n, ok, denied);
        return 0;
    }
    int fd = open("/dev/location", O_RDONLY);
    if (fd == -1) { printf("  %-11s open refused: %s\n", who(), strerror(errno)); return 0; }
    if (read_line(fd, buf, sizeof buf) == -1) printf("  %-11s read refused: %s\n", who(), strerror(errno));
    else printf("  %-11s got: %s\n", who(), buf);
    if (strcmp(cmd, "hold") == 0) {
        sleep((unsigned)(argc > 2 ? atoi(argv[2]) : 2));
        if (read_line(fd, buf, sizeof buf) == -1) printf("  %-11s same handle later: refused: %s\n", who(), strerror(errno));
        else printf("  %-11s same handle later: got: %s\n", who(), buf);
    }
    close(fd);
    return 0;
}
