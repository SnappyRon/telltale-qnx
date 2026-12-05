/* T-CORE-5 / D9: tt_button, the in-car confirm button as a native QNX program.
 *
 * A person starts it on the QNX console (never deploy.sh, never tt_super). It
 * stands in for a confirm control wired to the car: started as root it becomes
 * uid 205 (TT_HMI) before anything else: the kernel supplies that uid to locd
 * on /dev/location-confirm and locd checks it, exactly as with `ttctl confirm`. It adds no trusted path and no network path: the Screen
 * (tt_httpd, uid 200) can still only ASK to loosen; this program can only say
 * yes to the one request it printed, by its seq.
 *
 * Discovery: while idle it reads /dev/location-confirm at 2 Hz. Polling keeps
 * the guardian unchanged before the freeze; io_notify (iofunc_notify) on that
 * device is the native upgrade (Deputy review, T-CORE-5). Each poll opens,
 * reads and closes the device, so a locd restart (new resmgr, old fds dead) is
 * survived by simply opening the path again once it is re-attached.
 *
 * While a prompt is open it does NOT poll locd: it waits on stdin with poll()
 * for at most the request's remaining time. Input typed before the prompt is
 * discarded (tcflush TCIFLUSH), so a stray Enter or buffered "y" can never
 * confirm a request nobody saw. There is deliberately no auto-yes option.
 *
 * It never prints coordinates: the confirm device does not carry any.
 */
#include "telltale.h"

#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <poll.h>
#include <signal.h>
#include <stdarg.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <termios.h>
#include <time.h>
#include <unistd.h>

enum { IDLE_POLL_MS = 500 }; /* 2 Hz discovery while no prompt is open */

static volatile sig_atomic_t stop_requested;

static void on_stop(int signo)
{
    (void)signo;
    stop_requested = 1;
}

struct request {
    bool obd;               /* true: OBD unblock; false: a mode loosening */
    char mode[16];          /* "sharing" | "discreet" when !obd */
    unsigned long long seq; /* the receipt seq of the held request */
    long long remaining_ms;
};

/* Mirrors locd.c:read_confirm(). Returns 1 = pending, 0 = none, -1 = errno set. */
static int read_pending(struct request *req)
{
    int fd = open(TT_CONFIRM, O_RDONLY | O_CLOEXEC);
    if (fd == -1)
        return -1;
    char text[160];
    ssize_t n;
    do {
        n = read(fd, text, sizeof text - 1);
    } while (n == -1 && errno == EINTR && !stop_requested);
    if (n < 0)
        return tt_close(fd, -1);
    if (tt_close(fd, 0) == -1)
        return -1;
    text[n] = '\0';
    if (strcmp(text, "none\n") == 0)
        return 0;
    memset(req, 0, sizeof *req);
    const char *sp = strstr(text, " seq="), *lp = strstr(text, " remaining_ms=");
    if (sp == NULL || lp == NULL || sscanf(sp, " seq=%llu", &req->seq) != 1 ||
        sscanf(lp, " remaining_ms=%lld", &req->remaining_ms) != 1) {
        errno = EPROTO;
        return -1;
    }
    if (strncmp(text, "pending obd_unblock ", 20) == 0) {
        req->obd = true;
        return 1;
    }
    if (sscanf(text, "pending mode=%15s", req->mode) == 1 &&
        (strcmp(req->mode, "sharing") == 0 || strcmp(req->mode, "discreet") == 0))
        return 1;
    errno = EPROTO;
    return -1;
}

static const char *mode_label(const char *mode)
{
    return strcmp(mode, "sharing") == 0 ? "Sharing" : "Discreet";
}

static void say(const char *fmt, ...) __attribute__((format(printf, 1, 2)));
static void say(const char *fmt, ...)
{
    va_list ap;
    va_start(ap, fmt);
    vprintf(fmt, ap);
    va_end(ap);
    fflush(stdout);
}

/* T-CORE-5 on the real QEMU console (devc-serpl011 started with -e, edit
 * mode): a "y" typed while no prompt was open was NOT dropped by tcflush and
 * reached the next prompt seconds later, confirming a request nobody saw
 * (BUTTON_RESULTS.md, console finding). So on a terminal tt_button runs the
 * line in raw mode (ICANON and ECHO off, ISIG kept for Ctrl-C), where io-char
 * only stores received bytes in the raw input queue until a read asks for
 * them; tcflush(TCIFLUSH) discards that queue ("data that's received, but not
 * yet read"), and readcond() reads it with a QNX deadman timeout. Keys are
 * echoed by tt_button itself, so a discarded key never appears on screen.
 * Docs: lib_ref readcond.html, tcflush.html, tcsetattr.html; sys_arch
 * char_INPUTMODES.html, char_io-char_communication.html. */
static struct termios saved_tio;
static bool tty_raw;

static void restore_tty(void)
{
    if (!tty_raw)
        return;
    /* TB-02: never get stopped (SIGTTOU) while restoring, e.g. if the shell
     * moved us to the background; restore the old disposition afterwards. */
    struct sigaction ign = {.sa_handler = SIG_IGN}, old;
    bool ignored = sigemptyset(&ign.sa_mask) == 0 && sigaction(SIGTTOU, &ign, &old) == 0;
    if (tcsetattr(STDIN_FILENO, TCSADRAIN, &saved_tio) == -1)
        perror("tt_button: restore terminal");
    if (ignored && sigaction(SIGTTOU, &old, NULL) == -1)
        perror("tt_button: sigaction SIGTTOU");
    tty_raw = false;
}

static int setup_tty(void)
{
    if (!isatty(STDIN_FILENO))
        return 0; /* a test pipe: line reads below, no terminal to configure */
    if (tcgetattr(STDIN_FILENO, &saved_tio) == -1)
        return -1;
    struct termios t = saved_tio;
    t.c_lflag &= ~(tcflag_t)(ICANON | ECHO | ECHOE | ECHOK | ECHONL);
    t.c_lflag |= ISIG; /* Ctrl-C still stops it, through the clean exit */
    /* TB-02: Ctrl-\ (core dump, no restore) and Ctrl-Z (a stopped uid-205
     * process left on the console) are disabled; only VINTR stays live. */
    t.c_cc[VQUIT] = _POSIX_VDISABLE;
    t.c_cc[VSUSP] = _POSIX_VDISABLE;
#ifdef VDSUSP
    t.c_cc[VDSUSP] = _POSIX_VDISABLE;
#endif
    t.c_cc[VMIN] = 1;
    t.c_cc[VTIME] = 0;
    if (tcsetattr(STDIN_FILENO, TCSAFLUSH, &t) == -1)
        return -1;
    tty_raw = true;
    if (atexit(restore_tty) != 0) {
        restore_tty();
        errno = ENOMEM;
        return -1;
    }
    return 0;
}

/* Drops every byte received before (and while) the prompt was printed. */
static int flush_typed_ahead(void)
{
    if (!tty_raw)
        return 0; /* a pipe has no queue of keystrokes typed before a prompt */
    if (tcflush(STDIN_FILENO, TCIFLUSH) == -1)
        return -1;
    char junk[64];
    int n;
    /* (min 0, time 0, timeout 0) returns at once with whatever is queued. */
    while ((n = readcond(STDIN_FILENO, junk, (int)sizeof junk, 0, 0, 0)) > 0)
        ;
    return n == -1 && errno != EINTR ? -1 : 0;
}

enum answer { ANSWER_YES, ANSWER_NO, ANSWER_TIMEOUT, ANSWER_EOF, ANSWER_STOP, ANSWER_ERROR };

static enum answer judge(const char *line)
{
    return strcmp(line, "y") == 0 || strcmp(line, "Y") == 0 || strcmp(line, "yes") == 0
               ? ANSWER_YES
               : ANSWER_NO;
}

static long long ms_since(const struct timespec *start)
{
    struct timespec now;
    if (clock_gettime(CLOCK_MONOTONIC, &now) == -1)
        return -1;
    return (now.tv_sec - start->tv_sec) * 1000LL + (now.tv_nsec - start->tv_nsec) / 1000000;
}

/* Raw terminal: one key at a time with readcond's deadman timeout. */
static enum answer wait_answer_tty(long long timeout_ms)
{
    struct timespec start;
    if (clock_gettime(CLOCK_MONOTONIC, &start) == -1)
        return ANSWER_ERROR;
    char line[16];
    size_t len = 0;
    for (;;) {
        long long spent = ms_since(&start);
        if (spent < 0)
            return ANSWER_ERROR;
        long long left = timeout_ms - spent;
        if (left <= 0)
            return ANSWER_TIMEOUT;
        long long tenths = (left + 99) / 100;
        char c;
        int n = readcond(STDIN_FILENO, &c, 1, 1, 0, tenths > 32767 ? 32767 : (int)tenths);
        if (stop_requested)
            return ANSWER_STOP;
        if (n == -1) {
            if (errno == EINTR)
                continue;
            return ANSWER_ERROR;
        }
        if (n == 0)
            continue; /* deadman expired: the deadline check above decides */
        if (c == '\r' || c == '\n') {
            say("\n");
            line[len] = '\0';
            return judge(line);
        }
        if (c == 0x04 && len == 0) /* Ctrl-D on an empty answer */
            return ANSWER_EOF;
        if ((c == 0x7f || c == 0x08) && len > 0) {
            --len;
            say("\b \b");
        } else if (c >= 0x20 && c < 0x7f && len < sizeof line - 1) {
            line[len++] = c;
            say("%c", c);
        }
    }
}

/* Waits on stdin only (no locd polling) for at most timeout_ms. */
static enum answer wait_answer(long long timeout_ms)
{
    if (tty_raw)
        return wait_answer_tty(timeout_ms);
    struct timespec start;
    if (clock_gettime(CLOCK_MONOTONIC, &start) == -1)
        return ANSWER_ERROR;
    for (;;) {
        long long spent = ms_since(&start);
        if (spent < 0)
            return ANSWER_ERROR;
        long long left = timeout_ms - spent;
        if (left <= 0)
            return ANSWER_TIMEOUT;
        struct pollfd pfd = {.fd = STDIN_FILENO, .events = POLLIN};
        int r = poll(&pfd, 1, left > 60000 ? 60000 : (int)left);
        if (stop_requested)
            return ANSWER_STOP;
        if (r == -1) {
            if (errno == EINTR)
                continue;
            return ANSWER_ERROR;
        }
        if (r == 0)
            continue; /* re-evaluates the deadline */
        char line[64];
        ssize_t n = read(STDIN_FILENO, line, sizeof line - 1);
        if (n == -1) {
            if (errno == EINTR)
                continue;
            return ANSWER_ERROR;
        }
        if (n == 0)
            return ANSWER_EOF;
        line[n] = '\0';
        line[strcspn(line, "\r\n")] = '\0';
        return judge(line);
    }
}

/* Writes "confirm <seq>" on the same path and with the same checks as ttctl. */
static int send_confirm(unsigned long long seq)
{
    int fd = open(TT_CONFIRM, O_WRONLY | O_CLOEXEC);
    if (fd == -1)
        return -1;
    char command[48];
    int len = snprintf(command, sizeof command, "confirm %llu\n", seq);
    if (len < 0 || (size_t)len >= sizeof command) {
        errno = EOVERFLOW;
        return tt_close(fd, -1);
    }
    return tt_close(fd, tt_write_all(fd, command, (size_t)len));
}

static void refused_exit(void)
{
    say("tt_button: refused by the guardian (EACCES). Only the in-car control identity (uid %d)\n"
        "may confirm. Start it as root on the QNX console; it switches to uid %d itself.\n",
        TT_HMI, TT_HMI);
    exit(3);
}

static bool sleep_idle(void)
{
    struct timespec ts = {.tv_sec = 0, .tv_nsec = IDLE_POLL_MS * 1000000L};
    while (nanosleep(&ts, &ts) == -1) {
        if (errno != EINTR || stop_requested)
            return !stop_requested;
    }
    return !stop_requested;
}

int main(int argc, char **argv)
{
    (void)argv;
    if (argc != 1) {
        fprintf(stderr, "usage: tt_button   (start it on the QNX console; no options)\n");
        return 2;
    }
    /* Identity first: as root, become uid 205 for good before touching locd. */
    if (geteuid() == 0) {
        if (tt_set_identity(TT_HMI) == -1) {
            perror("tt_button: switch to uid 205");
            return 1;
        }
        if (setuid(0) == 0) { /* must be irreversible */
            fprintf(stderr, "tt_button: could regain root after dropping to uid %d; refusing to run\n", TT_HMI);
            return 1;
        }
    }
    struct sigaction sa = {.sa_handler = on_stop}; /* no SA_RESTART: poll/nanosleep return EINTR */
    /* TB-02: SIGQUIT and SIGTSTP sent by kill take the same clean exit, which
     * restores the terminal and never confirms anything. */
    if (sigemptyset(&sa.sa_mask) == -1 || sigaction(SIGINT, &sa, NULL) == -1 ||
        sigaction(SIGTERM, &sa, NULL) == -1 || sigaction(SIGHUP, &sa, NULL) == -1 ||
        sigaction(SIGQUIT, &sa, NULL) == -1 || sigaction(SIGTSTP, &sa, NULL) == -1) {
        perror("tt_button: sigaction");
        return 1;
    }

    /* Refuse a wrong identity before showing anything that looks like a
     * working button (B5). Other errors are handled by the loop below. */
    struct request probe;
    if (read_pending(&probe) == -1 && errno == EACCES)
        refused_exit();

    if (setup_tty() == -1) {
        perror("tt_button: configure the console");
        return 1;
    }
    say("tt_button: in-car confirm button (uid %d, %s). Ctrl-C to stop.\n"
        "Waiting for a request to turn tracking back on...\n",
        (int)getuid(), TT_CONFIRM);

    unsigned long long last_prompted = 0; /* never re-prompt (nag) for the same request */
    bool guardian_away = false;
    int status = 0;
    while (!stop_requested) {
        struct request req;
        int r = read_pending(&req);
        if (r == -1) {
            if (stop_requested)
                break;
            if (errno == EACCES)
                refused_exit();
            /* ENOENT: the path is gone while tt_super restarts locd. Others are
             * reported once; it keeps waiting either way. */
            if (!guardian_away)
                say("tt_button: guardian not reachable (%s); still waiting.\n", strerror(errno));
            guardian_away = true;
            if (!sleep_idle())
                break;
            continue;
        }
        if (guardian_away) {
            say("tt_button: guardian is back; waiting for a request.\n");
            guardian_away = false;
        }
        if (r == 0 || req.seq == last_prompted) {
            if (!sleep_idle())
                break;
            continue;
        }

        last_prompted = req.seq;
        long long secs = (req.remaining_ms + 999) / 1000;
        if (req.obd)
            say("\nUnblock the port device? Request #%llu  [y/N]  (%lld s) ", req.seq, secs);
        else
            say("\nTurn tracking back on (%s)? Request #%llu  [y/N]  (%lld s) ", mode_label(req.mode),
                req.seq, secs);
        /* Flush AFTER the prompt is on screen (TCSADRAIN-style: output first),
         * so nothing typed before the person could read it can answer it. */
        if (tcdrain(STDOUT_FILENO) == -1 && errno != ENOTTY) {
            perror("\ntt_button: tcdrain");
            status = 1;
            break;
        }
        if (flush_typed_ahead() == -1) {
            perror("\ntt_button: discard typed-ahead input");
            status = 1;
            break;
        }

        enum answer a = wait_answer(req.remaining_ms);
        if (a == ANSWER_STOP)
            break;
        if (a == ANSWER_ERROR) {
            perror("\ntt_button: reading the answer");
            status = 1;
            break;
        }
        if (a == ANSWER_YES) {
            if (send_confirm(req.seq) == 0) {
                if (req.obd)
                    say("Confirmed request #%llu: the port device is unblocked.\n", req.seq);
                else
                    say("Confirmed request #%llu: tracking is back on (%s).\n", req.seq, mode_label(req.mode));
            } else if (errno == ESTALE || errno == ENOENT) {
                say("That request is no longer pending (expired, cancelled or replaced). Nothing changed.\n");
            } else if (errno == EACCES) {
                refused_exit();
            } else {
                say("Confirm failed (%s). Nothing changed.\n", strerror(errno));
            }
        } else {
            if (a == ANSWER_TIMEOUT)
                say("\n");
            /* One read to report what locd decided; then back to idle polling. */
            struct request now;
            int s = read_pending(&now);
            if (s == 1 && now.seq == req.seq)
                say("Not confirmed. Nothing changes; request #%llu expires on its own in %lld s.\n", req.seq,
                    (now.remaining_ms + 999) / 1000);
            else if (s == 1)
                say("Request #%llu was replaced by request #%llu. Nothing changed.\n", req.seq, now.seq);
            else if (s == 0 && a == ANSWER_TIMEOUT)
                say("Request #%llu expired. Nothing changed.\n", req.seq);
            else if (s == 0)
                say("Request #%llu is no longer pending (cancelled or expired). Nothing changed.\n", req.seq);
            else
                say("Not confirmed. Nothing changed. (guardian: %s)\n", strerror(errno));
            if (a == ANSWER_EOF) {
                say("tt_button: input closed; stopping.\n");
                break;
            }
        }
        say("Waiting for a request to turn tracking back on...\n");
    }
    say("\ntt_button: stopped. Nothing was confirmed on exit.\n");
    return status;
}
