/*
 * revoketest.c — THROWAWAY spike (V4): QNX shm_revoke().
 * Producer creates a revocable anonymous shared-memory object, gives a child
 * ("untrusted plugin") a single-use read-only handle, the child reads it in a
 * loop, then the producer revokes the child's mapping. Expected: the child gets
 * SIGSEGV on its next access, and the producer's own mapping keeps working.
 */
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/neutrino.h>
#include <sys/syspage.h>
#include <sys/wait.h>

#define SIZE 4096
static volatile unsigned long reads;

static void on_segv(int sig)
{
    (void)sig;
    char m[96];
    int n = snprintf(m, sizeof m, "  child: SIGSEGV after %lu successful reads (access revoked)\n", reads);
    write(1, m, (size_t)n);
    _exit(42);
}

static double us_since(uint64_t c0)
{
    return (double)(ClockCycles() - c0) * 1e6 / (double)SYSPAGE_ENTRY(qtime)->cycles_per_sec;
}

int main(void)
{
    int fd = shm_open(SHM_ANON, O_RDWR | O_CREAT, 0600);
    if (fd == -1 || shm_ctl(fd, SHMCTL_ANON | SHMCTL_REVOCABLE, 0, SIZE) == -1) { perror("shm setup"); return 1; }
    volatile unsigned long *mine = mmap(NULL, SIZE, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    if (mine == MAP_FAILED) { perror("mmap producer"); return 1; }

    int pfd[2];
    pipe(pfd);
    pid_t child = fork();
    if (child == 0) {                                   /* untrusted consumer */
        signal(SIGSEGV, on_segv);
        shm_handle_t h;
        if (read(pfd[0], &h, sizeof h) != sizeof h) _exit(3);
        int cfd = shm_open_handle(h, O_RDONLY);
        if (cfd == -1) { perror("child shm_open_handle"); _exit(4); }
        volatile unsigned long *v = mmap(NULL, SIZE, PROT_READ, MAP_SHARED, cfd, 0);
        if (v == MAP_FAILED) { perror("child mmap"); _exit(5); }
        unsigned long last = 0;
        for (;;) { last = v[0]; reads++; (void)last; usleep(1000); }
    }

    shm_handle_t h;
    if (shm_create_handle(fd, child, O_RDONLY, &h, 0) == -1) { perror("shm_create_handle"); return 1; }
    write(pfd[1], &h, sizeof h);
    printf("producer: shared revocable object with child pid %d (read-only handle)\n", child);

    for (int i = 0; i < 500; i++) { mine[0]++; usleep(1000); }       /* ~0.5 s of normal sharing */

    uint64_t c0 = ClockCycles();
    if (shm_revoke(fd, child) == -1) { perror("shm_revoke"); return 1; }
    double revoke_us = us_since(c0);

    int status = 0;
    waitpid(child, &status, 0);
    double to_exit_us = us_since(c0);

    unsigned long before = mine[0];
    for (int i = 0; i < 100; i++) mine[0]++;                         /* producer still works? */
    int producer_ok = mine[0] == before + 100;

    printf("producer: shm_revoke() returned in %.1f us; child ended %.1f us after revoke (QEMU-emulated timing)\n",
           revoke_us, to_exit_us);
    printf("producer: child exit status %d (42 = got SIGSEGV as expected); producer mapping still works: %s\n",
           WIFEXITED(status) ? WEXITSTATUS(status) : -1, producer_ok ? "yes" : "NO");
    return (WIFEXITED(status) && WEXITSTATUS(status) == 42 && producer_ok) ? 0 : 1;
}
