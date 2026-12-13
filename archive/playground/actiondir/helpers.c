/*
 * helpers.c — THROWAWAY spike helpers, built twice:
 *   runas UID cmd [args]   drop to UID then exec cmd   (-DRUNAS)
 *   holdwrite PATH SECS    open PATH, wait SECS, then write "1" (tests revocation of a held fd)
 */
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

int main(int argc, char **argv)
{
#ifdef RUNAS
    if (argc < 3) { fprintf(stderr, "usage: runas UID cmd [args]\n"); return 2; }
    int uid = atoi(argv[1]);
    if (setgid(uid) == -1 || setuid(uid) == -1) { perror("runas"); return 2; }
    execvp(argv[2], argv + 2);
    perror("exec");
    return 127;
#else
    if (argc < 3) { fprintf(stderr, "usage: holdwrite PATH SECS\n"); return 2; }
    int fd = open(argv[1], O_WRONLY);
    if (fd == -1) { printf("holdwrite: open failed: %s\n", strerror(errno)); return 1; }
    printf("holdwrite: opened %s while allowed; holding fd for %s s\n", argv[1], argv[2]);
    fflush(stdout);
    sleep((unsigned)atoi(argv[2]));
    if (write(fd, "1", 1) == -1) { printf("holdwrite: write on held fd -> REJECTED: %s\n", strerror(errno)); return 0; }
    printf("holdwrite: write on held fd -> ACCEPTED (revocation did NOT work)\n");
    return 1;
#endif
}
