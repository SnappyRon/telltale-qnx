/*
 * obd_sim: simulated OBD-II devices (Telltale Part C)
 *
 * Simulates two synthetic clients on /dev/obd:
 *   - scanner (uid 270): known diagnostic tool querying vin/speed occasionally (every 30 s)
 *   - dongle  (uid 271): unknown tracker dongle polling gps every 10 s
 *
 * Identity is always enforced by obd_gw via kernel credentials, regardless of argv[1].
 */

#include "telltale.h"
#include "devices.h"

#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

static int query_pid(int *fd, const char *pid, char reply[128])
{
    if (*fd == -1) {
        *fd = open(TT_OBD_DEV, O_RDWR | O_CLOEXEC);
        if (*fd == -1)
            return errno;
    }

    if (lseek(*fd, 0, SEEK_SET) == -1) {
        int err = errno;
        if (close(*fd) == -1 && errno != EBADF)
            perror("obd_sim: close");
        *fd = -1;
        return err;
    }

    if (tt_write_all(*fd, pid, strlen(pid)) == -1) {
        int err = errno;
        if (close(*fd) == -1 && errno != EBADF)
            perror("obd_sim: close");
        *fd = -1;
        return err;
    }

    if (lseek(*fd, 0, SEEK_SET) == -1) {
        int err = errno;
        if (close(*fd) == -1 && errno != EBADF)
            perror("obd_sim: close");
        *fd = -1;
        return err;
    }

    ssize_t n;
    do {
        n = read(*fd, reply, 127);
    } while (n == -1 && errno == EINTR);
    if (n <= 0) {
        int err = n == 0 ? EIO : errno;
        if (err != EACCES) {
            if (close(*fd) == -1 && errno != EBADF)
                perror("obd_sim: close");
            *fd = -1;
        }
        return err;
    }
    reply[n] = '\0';
    return 0;
}

int main(int argc, char **argv)
{
    if (setvbuf(stdout, NULL, _IOLBF, 0) != 0)
        return EXIT_FAILURE;

    const char *role = NULL;
    bool once = false;
    const char *explicit_pid = NULL;

    if (argc == 1) {
        role = geteuid() == TT_OBD_DONGLE ? "dongle" : "scanner";
    } else if (argc >= 2 && argc <= 4) {
        role = argv[1];
        if (argc >= 3) {
            if (strcmp(argv[2], "--once") != 0) {
                fprintf(stderr, "usage: obd_sim [scanner|dongle] [--once [gps|speed|vin]]\n");
                return EXIT_FAILURE;
            }
            once = true;
            if (argc == 4)
                explicit_pid = argv[3];
        }
    } else {
        fprintf(stderr, "usage: obd_sim [scanner|dongle] [--once [gps|speed|vin]]\n");
        return EXIT_FAILURE;
    }

    bool is_dongle;
    if (strcmp(role, "dongle") == 0) {
        is_dongle = true;
    } else if (strcmp(role, "scanner") == 0) {
        is_dongle = false;
    } else {
        fprintf(stderr, "usage: obd_sim [scanner|dongle] [--once [gps|speed|vin]]\n");
        return EXIT_FAILURE;
    }

    const long interval_ms = is_dongle ? 10000L : 30000L;
    int fd = -1;
    unsigned step = 0;
    bool warned_blocked = false;

    for (;;) {
        const char *pid = explicit_pid != NULL
                              ? explicit_pid
                              : (is_dongle ? "gps" : ((step % 2U == 0U) ? "vin" : "speed"));
        char reply[128] = {0};
        int err = query_pid(&fd, pid, reply);

        if (once) {
            if (err == 0) {
                printf("uid=%u %s", (unsigned)geteuid(), reply);
                if (fd != -1 && close(fd) == -1 && errno != EBADF)
                    perror("obd_sim: close");
                return EXIT_SUCCESS;
            }
            printf("uid=%u refused errno=%d (%s)\n",
                   (unsigned)geteuid(), err, strerror(err));
            if (fd != -1 && close(fd) == -1 && errno != EBADF)
                perror("obd_sim: close");
            return err == EACCES || err == EPERM ? 3 : EXIT_FAILURE;
        }

        if (err == 0) {
            if (warned_blocked) {
                printf("obd_sim (%s, uid=%u): access restored: %s",
                       role, (unsigned)geteuid(), reply);
                warned_blocked = false;
            }
            ++step;
        } else if (err == EACCES) {
            if (!warned_blocked) {
                printf("obd_sim (%s, uid=%u): refused EACCES\n",
                       role, (unsigned)geteuid());
                warned_blocked = true;
            }
        } else if (err != ENOENT && err != EBADF && err != ENXIO) {
            fprintf(stderr, "obd_sim (%s): %s\n", role, strerror(err));
        }

        if (tt_sleep_ms(err == ENOENT ? 200L : interval_ms) == -1) {
            perror("obd_sim: sleep");
            if (fd != -1 && close(fd) == -1 && errno != EBADF)
                perror("obd_sim: close");
            return EXIT_FAILURE;
        }
    }
}
