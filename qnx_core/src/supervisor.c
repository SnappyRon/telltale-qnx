/*
 * cockpit_supervisor - starts the cockpit and keeps it alive.
 *
 *   /data/cockpit/cockpit_supervisor
 *
 * Runs at SCHED_FIFO priority 50, above everything it supervises. Each
 * sensor is its own process, so a crash is contained to that one process:
 * the kernel, the hub and the other sensors keep running. The supervisor is
 * woken by the kernel the moment a child dies (waitpid), respawns it, and
 * tells the hub when the failure was detected so the hub can measure the
 * time to the first valid reading from the replacement.
 */
#include <errno.h>
#include <fcntl.h>
#include <libgen.h>
#include <limits.h>
#include <signal.h>
#include <spawn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/neutrino.h>
#include <sys/wait.h>
#include <unistd.h>
#include "cockpit.h"

#define SUPERVISOR_PRIO 50

static char  g_bindir[PATH_MAX];
static pid_t g_hub = -1;
static pid_t g_sensor[SENSOR_COUNT];
static int   g_hubfd = -1;
static volatile sig_atomic_t g_stop;

static pid_t start_child(const char *prog, const char *arg)
{
    char path[PATH_MAX + 32];
    snprintf(path, sizeof path, "%s/%s", g_bindir, prog);
    char *const argv[] = { (char *)prog, (char *)arg, NULL };
    pid_t pid;
    int err = posix_spawn(&pid, path, NULL, NULL, argv, NULL);
    if (err != 0) { fprintf(stderr, "[supervisor] spawn %s: %s\n", path, strerror(err)); return -1; }
    return pid;
}

static void connect_hub(void)
{
    if (g_hubfd != -1) close(g_hubfd);
    g_hubfd = -1;
    /* Wait (up to 3 s) for the hub to register /dev/vehicle. */
    for (int i = 0; i < 600 && g_hubfd == -1; i++) {
        g_hubfd = open(COCKPIT_DEVICE, O_RDWR);
        if (g_hubfd == -1) usleep(5000);
    }
    if (g_hubfd == -1) fprintf(stderr, "[supervisor] hub did not come up\n");
}

static void notify_hub(sup_event_t *e)
{
    e->type = MSG_SUPERVISOR_EVENT;
    if (g_hubfd == -1 || MsgSend(g_hubfd, e, sizeof *e, NULL, 0) == -1) {
        connect_hub();
        if (g_hubfd != -1) MsgSend(g_hubfd, e, sizeof *e, NULL, 0);
    }
}

static void on_stop(int sig) { (void)sig; g_stop = 1; }

int main(int argc, char **argv)
{
    (void)argc;
    char tmp[PATH_MAX];
    snprintf(tmp, sizeof tmp, "%s", argv[0]);
    snprintf(g_bindir, sizeof g_bindir, "%s", dirname(tmp));
    if (g_bindir[0] != '/') { fprintf(stderr, "run me with an absolute path\n"); return 1; }

    struct sigaction sa = { .sa_handler = on_stop };
    sigaction(SIGINT, &sa, NULL);
    sigaction(SIGTERM, &sa, NULL);
    cockpit_set_fifo(SUPERVISOR_PRIO);

    printf("[supervisor] pid %d, SCHED_FIFO %d, binaries in %s\n", getpid(), SUPERVISOR_PRIO, g_bindir);
    if ((g_hub = start_child("vehicle_hub", NULL)) == -1) return 1;
    connect_hub();
    for (int i = 0; i < SENSOR_COUNT; i++) g_sensor[i] = start_child("sensor", SENSOR_NAMES[i]);
    fflush(stdout);

    while (!g_stop) {
        int status;
        pid_t pid = waitpid(-1, &status, 0);
        if (pid == -1) {
            if (errno == EINTR) continue;
            if (errno == ECHILD) { sleep(1); continue; }
            perror("waitpid");
            break;
        }
        if (g_stop) break;
        uint64_t detect = cockpit_now_us();
        sup_event_t e = { .detect_us = detect, .old_pid = pid, .wait_status = status };

        if (pid == g_hub) {
            g_hub = start_child("vehicle_hub", NULL);
            connect_hub();
            e.event = SUP_HUB_STARTED;
            e.sensor_id = UINT32_MAX;
            e.new_pid = g_hub;
            e.respawn_us = cockpit_now_us();
            notify_hub(&e);
            printf("[supervisor] hub pid %d died, new hub pid %d up in %.3f ms\n",
                   pid, g_hub, (double)(e.respawn_us - detect) / 1000.0);
        } else {
            int id = -1;
            for (int i = 0; i < SENSOR_COUNT; i++) if (g_sensor[i] == pid) id = i;
            if (id < 0) continue;                       /* not ours */
            g_sensor[id] = start_child("sensor", SENSOR_NAMES[id]);
            e.event = SUP_RESTARTED;
            e.sensor_id = (uint32_t)id;
            e.new_pid = g_sensor[id];
            e.respawn_us = cockpit_now_us();
            notify_hub(&e);
            printf("[supervisor] %s pid %d died (%s %d), respawned as pid %d in %.3f ms\n",
                   SENSOR_NAMES[id], pid, WIFSIGNALED(status) ? "signal" : "exit",
                   WIFSIGNALED(status) ? WTERMSIG(status) : WEXITSTATUS(status),
                   g_sensor[id], (double)(e.respawn_us - detect) / 1000.0);
        }
        fflush(stdout);
    }

    printf("[supervisor] stopping\n");
    for (int i = 0; i < SENSOR_COUNT; i++) if (g_sensor[i] > 0) kill(g_sensor[i], SIGTERM);
    if (g_hub > 0) kill(g_hub, SIGTERM);
    return 0;
}
