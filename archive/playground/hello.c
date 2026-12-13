/*
 * hello.c - your first QNX program. Edit it, then run:
 *
 *     tools/qnx-run.sh archive/playground/hello.c
 *
 * It shows three things that are QNX-specific:
 *   1. which OS it is running on (uname)
 *   2. its own process id and real-time priority
 *   3. a precise timing measurement with ClockCycles()
 */
#include <stdio.h>
#include <unistd.h>
#include <pthread.h>
#include <sched.h>
#include <sys/utsname.h>
#include <sys/neutrino.h>
#include <sys/syspage.h>

int main(void)
{
    struct utsname os;
    uname(&os);
    printf("Hello from %s %s on %s!\n", os.sysname, os.release, os.machine);

    struct sched_param sp;
    int policy;
    pthread_getschedparam(pthread_self(), &policy, &sp);
    printf("I am process %d, running at priority %d (%s)\n",
           getpid(), sp.sched_priority,
           policy == SCHED_FIFO ? "FIFO, real-time" : policy == SCHED_RR ? "round-robin" : "other");

    /* Measure how long 1 millisecond of sleep really takes. */
    uint64_t cps = SYSPAGE_ENTRY(qtime)->cycles_per_sec;
    uint64_t start = ClockCycles();
    usleep(1000);
    uint64_t took_ns = (ClockCycles() - start) * 1000000000ULL / cps;
    printf("usleep(1 ms) actually took %.3f ms\n", took_ns / 1e6);

    return 0;
}
