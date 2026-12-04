#include "telltale.h"

#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

static ssize_t read_fix(int fd, char text[128])
{
    if (lseek(fd, 0, SEEK_SET) == -1)
        return -1;
    ssize_t n;
    do {
        n = read(fd, text, 127);
    } while (n == -1 && errno == EINTR);
    if (n > 0)
        text[n] = '\0';
    if (n == 0) {
        errno = EIO;
        return -1;
    }
    return n;
}

static void report(int result, const char *text)
{
    if (result == 0)
        printf("uid=%u %s", (unsigned)geteuid(), text);
    else
        printf("uid=%u refused errno=%d (%s)\n", (unsigned)geteuid(), result, strerror(result));
}

static int poll_fix(int *fd, char text[128])
{
    if (*fd == -1)
        *fd = open(TT_LOCATION, O_RDONLY | O_CLOEXEC);
    if (*fd == -1)
        return errno;
    if (read_fix(*fd, text) > 0)
        return 0;
    int result = errno;
    /* If the guardian died, its connection is already gone: close() still
     * frees the descriptor but reports EBADF, which is expected here. */
    if (close(*fd) == -1 && errno != EBADF)
        perror("close location client");
    *fd = -1;
    return result;
}

static int hold(void)
{
    int fd = open(TT_LOCATION, O_RDONLY | O_CLOEXEC);
    if (fd == -1) {
        perror("open held location handle");
        return EXIT_FAILURE;
    }
    char text[128];
    if (read_fix(fd, text) < 0) {
        perror("initial read on held handle");
        return EXIT_FAILURE;
    }
    printf("held before: ");
    report(0, text);
    for (int step = 1; step <= 2; ++step) {
        if (getchar() != '\n') {
            fprintf(stderr, "held client did not receive the next test step\n");
            return EXIT_FAILURE;
        }
        printf("held step %d: ", step);
        int result = read_fix(fd, text) < 0 ? errno : 0;
        report(result, text);
        if (result != EACCES)
            return EXIT_FAILURE;
    }
    if (close(fd) == -1) {
        perror("close held handle");
        return EXIT_FAILURE;
    }
    return EXIT_SUCCESS;
}

int main(int argc, char **argv)
{
    if (argc < 2 || argc > 4) {
        fprintf(stderr, "usage: tt_client nav|cloud|insurer|sos [--once|--hold|--noncompliant [attempts]]\n");
        return EXIT_FAILURE;
    }
    bool cloud = strcmp(argv[1], "cloud") == 0;
    bool sos = strcmp(argv[1], "sos") == 0;
    if (!cloud && !sos && strcmp(argv[1], "nav") != 0 && strcmp(argv[1], "insurer") != 0)
        return EXIT_FAILURE;

    bool once = argc == 3 && strcmp(argv[2], "--once") == 0;
    bool held = argc == 3 && cloud && strcmp(argv[2], "--hold") == 0;
    bool noncompliant = argc >= 3 && cloud && strcmp(argv[2], "--noncompliant") == 0;
    unsigned attempts = 0;
    if (argc == 4 && noncompliant) {
        char *end;
        errno = 0;
        unsigned long count = strtoul(argv[3], &end, 10);
        if (errno != 0 || *end != '\0' || count == 0 || count > 3600)
            return EXIT_FAILURE;
        attempts = (unsigned)count;
    }
    if (argc > 2 && !once && !held && !noncompliant)
        return EXIT_FAILURE;
    if (setvbuf(stdout, NULL, _IOLBF, 0) != 0)
        return EXIT_FAILURE;
    if (held)
        return hold();

    unsigned tries = 0, allowed = 0, denied = 0;
    bool paused = false, sos_active = false;
    int fd = -1;
    for (;;) {
        struct stat metadata;
        /* After a cutoff, the compliant client checks path availability without
         * opening a data handle. Only a permitted metadata check resumes reads. */
        if (!paused || stat(TT_LOCATION, &metadata) == 0) {
            paused = false;
            char text[128] = {0};
            int result = poll_fix(&fd, text);
            if (once) {
                report(result, text);
                return result == 0 ? EXIT_SUCCESS : result == EACCES ? 3 : EXIT_FAILURE;
            }
            if (sos && result == 0 && !sos_active)
                printf("SOS client: accepted a crash location for simulated uplink\n");
            sos_active = result == 0;

            if (attempts != 0) {
                ++tries;
                if (result == 0)
                    ++allowed;
                else if (result == EACCES)
                    ++denied;
                if (tries == attempts) {
                    printf("non-compliant cloud: %u/%u granted, %u/%u explicitly refused\n",
                           allowed, tries, denied, tries);
                    return allowed == 0 && denied == tries ? EXIT_SUCCESS : EXIT_FAILURE;
                }
            }
            if (cloud && !noncompliant && result == EACCES) {
                paused = true;
                printf("cloud client: location reads paused until access returns\n");
            }
        }
        if (tt_sleep_ms(noncompliant && attempts == 0 ? 250 : 1000) == -1) {
            perror("pace location client");
            return EXIT_FAILURE;
        }
    }
}
