#include "telltale.h"
#include "ipc.h"

#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <netinet/in.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

static int probe_f3_discreet(void)
{
    if (setvbuf(stdout, NULL, _IOLBF, 0) != 0)
        return EXIT_FAILURE;
    int fd = open(TT_LOCATION, O_RDONLY | O_CLOEXEC);
    if (fd == -1) {
        perror("open /dev/location for F3");
        return EXIT_FAILURE;
    }
    char buf[128] = {0};
    ssize_t n = read(fd, buf, sizeof buf - 1);
    if (n <= 0) {
        perror("initial F3 read");
        (void)close(fd);
        return EXIT_FAILURE;
    }
    buf[n] = '\0';
    printf("f3 before: %s", buf);
    if (strncmp(buf, "exact ", 6) != 0) {
        (void)close(fd);
        return EXIT_FAILURE;
    }
    if (getchar() != '\n') {
        (void)close(fd);
        return EXIT_FAILURE;
    }
    if (lseek(fd, 0, SEEK_SET) == -1) {
        perror("lseek F3");
        (void)close(fd);
        return EXIT_FAILURE;
    }
    memset(buf, 0, sizeof buf);
    n = read(fd, buf, sizeof buf - 1);
    if (n <= 0) {
        printf("f3 after: refused errno=%d (%s)\n", errno, strerror(errno));
        (void)close(fd);
        return EXIT_FAILURE;
    }
    buf[n] = '\0';
    printf("f3 after: %s", buf);
    (void)close(fd);
    return strncmp(buf, "city ", 5) == 0 ? EXIT_SUCCESS : EXIT_FAILURE;
}

static int connect_local(bool nonblock)
{
    int s = socket(AF_INET, SOCK_STREAM, 0);
    if (s == -1)
        return -1;
    if (nonblock && fcntl(s, F_SETFL, O_NONBLOCK) == -1) {
        (void)close(s);
        return -1;
    }
    struct sockaddr_in addr = {
        .sin_family = AF_INET,
        .sin_addr.s_addr = htonl(INADDR_LOOPBACK),
        .sin_port = htons(TT_HTTP_PORT)
    };
    if (connect(s, (struct sockaddr *)&addr, sizeof addr) == -1 && errno != EINPROGRESS) {
        (void)close(s);
        return -1;
    }
    return s;
}

static int probe_raw_http(const char *kind)
{
    int s = connect_local(false);
    if (s == -1)
        return EXIT_FAILURE;
    const char *payload = NULL;
    size_t plen = 0;
    static const char bogus[] = "BOGUS\r\n\r\n";
    static const char http09[] = "GET / HTTP/0.9\r\n\r\n";
    static const char nulpath[] = "GET /index.html%00.js HTTP/1.1\r\nHost: 127.0.0.1:9090\r\n\r\n";
    if (strcmp(kind, "bogus") == 0) {
        payload = bogus;
        plen = sizeof bogus - 1;
    } else if (strcmp(kind, "http09") == 0) {
        payload = http09;
        plen = sizeof http09 - 1;
    } else if (strcmp(kind, "nul") == 0) {
        payload = nulpath;
        plen = sizeof nulpath - 1;
    } else {
        (void)close(s);
        return EXIT_FAILURE;
    }
    if (tt_write_all(s, payload, plen) == -1) {
        (void)close(s);
        return EXIT_FAILURE;
    }
    char resp[256] = {0};
    ssize_t n = recv(s, resp, sizeof resp - 1, 0);
    (void)close(s);
    if (n <= 0)
        return EXIT_FAILURE;
    resp[n] = '\0';
    char *eol = strstr(resp, "\r\n");
    if (eol != NULL)
        *eol = '\0';
    printf("%s -> %s\n", kind, resp);
    return strstr(resp, " 400 ") != NULL ? EXIT_SUCCESS : EXIT_FAILURE;
}

static int probe_slowloris(void)
{
    int slow[16];
    for (int i = 0; i < 16; ++i) {
        slow[i] = connect_local(true);
        if (slow[i] == -1) {
            for (int j = 0; j < i; ++j)
                (void)close(slow[j]);
            return EXIT_FAILURE;
        }
        if (i >= 8) {
            static const char partial[] = "POST /api/control HTTP/1.1\r\nHost: 127.0.0.1:9090\r\nContent-Length: 80\r\n\r\n{";
            (void)send(slow[i], partial, sizeof partial - 1, 0);
        }
    }

    int64_t max_ms = 0;
    for (int k = 0; k < 10; ++k) {
        int64_t t0 = tt_ms(CLOCK_MONOTONIC);
        int s = connect_local(false);
        if (s == -1)
            goto fail;
        static const char req[] = "GET /api/state HTTP/1.1\r\nHost: 127.0.0.1:9090\r\nConnection: close\r\n\r\n";
        if (tt_write_all(s, req, sizeof req - 1) == -1) {
            (void)close(s);
            goto fail;
        }
        char resp[512] = {0};
        ssize_t n = recv(s, resp, sizeof resp - 1, 0);
        (void)close(s);
        int64_t elapsed = tt_ms(CLOCK_MONOTONIC) - t0;
        if (n <= 0 || strstr(resp, "HTTP/1.1 200 OK") == NULL || elapsed > 500)
            goto fail;
        if (elapsed > max_ms)
            max_ms = elapsed;
    }

    /* Wait past the 3 s connection deadline and verify stalled sockets were closed. */
    (void)tt_sleep_ms(3400);
    int reaped = 0;
    for (int i = 0; i < 16; ++i) {
        char buf[256];
        ssize_t n = recv(slow[i], buf, sizeof buf, 0);
        if (n == 0 || (n > 0 && recv(slow[i], buf, sizeof buf, 0) <= 0))
            ++reaped;
        (void)close(slow[i]);
    }
    printf("slowloris: 10/10 /api/state 200 OK (max %" PRId64 " ms), %d/16 slow sockets reaped\n",
           max_ms, reaped);
    return reaped == 16 ? EXIT_SUCCESS : EXIT_FAILURE;

fail:
    for (int i = 0; i < 16; ++i)
        (void)close(slow[i]);
    return EXIT_FAILURE;
}

static int probe_b5_ipc(void)
{
    int coid = name_open(TT_SUPER_NAME, 0);
    if (coid == -1) {
        if (errno == EACCES || errno == EPERM)
            return EXIT_SUCCESS;
        perror("name_open telltale_super");
        return EXIT_FAILURE;
    }
    uint16_t ops[3] = {TT_SUP_KILL_GUARDIAN, TT_SUP_CRASH, TT_SUP_RESET_DEMO};
    for (size_t i = 0; i < 3; ++i) {
        struct tt_sup_req req = {.type = TT_MSG_SUPER, .op = ops[i]};
        struct tt_sup_rep rep = {0};
        int rc = tt_send_recv(coid, &req, sizeof req, &rep, sizeof rep, UINT64_C(500000000));
        if (rc == 0 || (errno != EACCES && errno != EPERM)) {
            tt_ipc_close(coid);
            return EXIT_FAILURE;
        }
    }
    tt_ipc_close(coid);
    printf("uid=%u denied all 3 privileged telltale_super IPC ops (EACCES)\n", (unsigned)geteuid());
    return EXIT_SUCCESS;
}

int main(int argc, char **argv)
{
    if (argc == 2 && strcmp(argv[1], "f3_discreet") == 0)
        return probe_f3_discreet();
    if (argc == 2 && strcmp(argv[1], "slowloris") == 0)
        return probe_slowloris();
    if (argc == 2 && strcmp(argv[1], "b5_ipc") == 0)
        return probe_b5_ipc();
    if (argc == 3 && strcmp(argv[1], "raw") == 0)
        return probe_raw_http(argv[2]);
    fprintf(stderr, "usage: tt_m2_probe f3_discreet | slowloris | b5_ipc | raw bogus|http09|nul\n");
    return 2;
}
