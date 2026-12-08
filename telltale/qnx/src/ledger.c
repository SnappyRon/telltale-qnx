#include "ledger.h"

#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

void hmac_sha256(const uint8_t *key, size_t keylen, const uint8_t *msg,
                 size_t msglen, uint8_t out[32]);

enum { RECORD_MAX = 256 };

static void sign(const uint8_t key[TT_KEY_BYTES], const char *body, size_t len,
                 const struct tt_chain *chain, char mac[TT_MAC_HEX])
{
    char message[RECORD_MAX + 1 + TT_MAC_HEX];
    memcpy(message, body, len);
    message[len++] = '|';
    memcpy(message + len, chain->previous, TT_MAC_HEX);
    uint8_t digest[TT_MAC_HEX / 2];
    hmac_sha256(key, TT_KEY_BYTES, (const uint8_t *)message,
                len + TT_MAC_HEX, digest);

    static const char hex[] = "0123456789abcdef";
    for (size_t i = 0; i < sizeof digest; ++i) {
        mac[2 * i] = hex[digest[i] >> 4];
        mac[2 * i + 1] = hex[digest[i] & 15];
    }
}

static bool valid_record(const uint8_t key[TT_KEY_BYTES], const char *line,
                         size_t len, struct tt_chain *chain)
{
    if (len <= TT_MAC_HEX + 1 || memchr(line, '\0', len) != NULL)
        return false;
    size_t body_len = len - TT_MAC_HEX - 1;
    if (line[body_len] != '|')
        return false;

    char seq[32];
    int prefix = snprintf(seq, sizeof seq, "%" PRIu64 "|", chain->entries);
    if (prefix < 0 || (size_t)prefix > body_len || memcmp(seq, line, (size_t)prefix) != 0)
        return false;

    char mac[TT_MAC_HEX];
    sign(key, line, body_len, chain, mac);
    unsigned diff = 0;
    for (size_t i = 0; i < sizeof mac; ++i)
        diff |= (unsigned char)mac[i] ^ (unsigned char)line[body_len + 1 + i];
    if (diff != 0)
        return false;

    memcpy(chain->previous, mac, sizeof mac);
    ++chain->entries;
    chain->size += (off_t)len + 1;
    return true;
}

int tt_verify(int fd, const uint8_t key[TT_KEY_BYTES], struct tt_chain *chain)
{
    memset(chain, 0, sizeof *chain);
    memset(chain->previous, '0', sizeof chain->previous);

    /* Verify a size snapshot so a producer may continue appending to the original. */
    struct stat statbuf;
    if (fstat(fd, &statbuf) == -1)
        return -1;
    if (!S_ISREG(statbuf.st_mode)) {
        errno = EINVAL;
        return -1;
    }

    char input[4096], line[RECORD_MAX];
    off_t offset = 0;
    size_t len = 0;
    while (offset < statbuf.st_size) {
        off_t remaining = statbuf.st_size - offset;
        size_t want = remaining < (off_t)sizeof input ? (size_t)remaining : sizeof input;
        ssize_t n = pread(fd, input, want, offset);
        if (n < 0) {
            if (errno == EINTR)
                continue;
            return -1;
        }
        if (n == 0)
            return 1;
        offset += n;
        for (ssize_t i = 0; i < n; ++i) {
            if (input[i] == '\n') {
                if (!valid_record(key, line, len, chain))
                    return 1;
                len = 0;
            } else {
                if (len == sizeof line)
                    return 1;
                line[len++] = input[i];
            }
        }
    }
    return len == 0 ? 0 : 1;
}

static int close_ledger_error(struct tt_ledger *ledger)
{
    int saved = errno;
    if (ledger->fd != -1) {
        if (close(ledger->fd) == -1)
            perror("close failed ledger descriptor");
        ledger->fd = -1;
    }
    ledger->writable = false;
    errno = saved;
    return -1;
}

int tt_ledger_open(struct tt_ledger *ledger)
{
    if (tt_load_key(ledger->key) == -1)
        return -1;
    ledger->fd = open(TT_LEDGER_FILE, O_RDWR | O_APPEND | O_CLOEXEC | O_NOFOLLOW | O_CREAT, 0600);
    if (ledger->fd == -1)
        return -1;
    int status = tt_verify(ledger->fd, ledger->key, &ledger->chain);
    if (status < 0)
        return close_ledger_error(ledger);
    if (status == 0) {
        uint64_t min_entries = 0;
        if (tt_load(TT_LEDGER_COUNT_FILE, &min_entries, sizeof min_entries) == 0) {
            if (ledger->chain.entries < min_entries)
                status = 1;
        } else if (errno != ENOENT) {
            return close_ledger_error(ledger);
        }
        if (status == 0 && ledger->chain.entries >= min_entries &&
            tt_store(TT_LEDGER_COUNT_FILE, &ledger->chain.entries,
                     sizeof ledger->chain.entries, true) == -1)
            return close_ledger_error(ledger);
    }
    ledger->writable = status == 0;
    return status;
}

static void apply_proof_line(const char *line, size_t len, struct tt_proof *proof)
{
    if (len <= TT_MAC_HEX + 1 || len >= RECORD_MAX)
        return;
    char copy[RECORD_MAX];
    memcpy(copy, line, len);
    copy[len] = '\0';

    char *p1 = strchr(copy, '|');
    if (p1 == NULL)
        return;
    *p1 = '\0';
    char *end = NULL;
    errno = 0;
    unsigned long long seq = strtoull(copy, &end, 10);
    if (errno != 0 || end == copy || *end != '\0')
        return;

    char *ts = p1 + 1;
    char *p2 = strchr(ts, '|');
    if (p2 == NULL)
        return;
    *p2 = '\0';
    errno = 0;
    long long ts_ms = strtoll(ts, &end, 10); /* F10 (from 6544f96): proof since_ts_ms */
    if (errno != 0 || end == ts || *end != '\0' || ts_ms < 0)
        ts_ms = 0;
    char *client = p2 + 1;
    char *p3 = strchr(client, '|');
    if (p3 == NULL)
        return;
    *p3 = '\0';
    char *precision = p3 + 1;
    char *p4 = strchr(precision, '|');
    if (p4 == NULL)
        return;
    *p4 = '\0';
    char *data = p4 + 1;
    char *p5 = strchr(data, '|');
    if (p5 == NULL)
        return;
    *p5 = '\0';

    /* G3a-04: seeding is idempotent per demo session, decided from the ledger. */
    if (strcmp(client, "guardian") == 0 && strcmp(precision, "seed-synthetic") == 0) {
        proof->seeded = true;
        return;
    }
    if (strcmp(client, "driver") == 0 && strcmp(precision, "demo-reset") == 0) {
        proof->seeded = false;
        return;
    }
    if (strcmp(client, "driver") == 0 && strcmp(precision, "mode") == 0) {
        int signed_mode = -1;
        for (int m = TT_UNFOLLOW; m < TT_MODE_COUNT; ++m)
            if (strcmp(data, tt_mode_name[m]) == 0)
                signed_mode = m;
        if (signed_mode < 0)
            return;
        proof->last_mode = signed_mode;
        proof->request_open = false; /* C1: a signed mode change settles any request */
        if (signed_mode == TT_UNFOLLOW) {
            proof->has_unfollow = true;
            proof->since_seq = (uint64_t)seq;
            proof->since_ts_ms = (int64_t)ts_ms;
            proof->refused = 0;
            proof->cloud_disclosures = 0;
        } else {
            /* C1/F03: a signed loosening ends the unfollow window. since_seq and
             * the counters keep their final values; nothing after this line is
             * counted as "since Unfollow" (locd does the same in memory). */
            proof->has_unfollow = false;
        }
        return;
    }
    /* C1: pending loosening requests and their signed outcomes. */
    if (strcmp(precision, "mode-request") == 0 && strcmp(client, "driver") == 0) {
        size_t n = strlen(data);
        if (n == 0 || n >= sizeof proof->request_target)
            return;
        proof->request_open = true;
        proof->request_seq = (uint64_t)seq;
        memcpy(proof->request_target, data, n + 1);
        return;
    }
    if (strcmp(precision, "mode-confirm") == 0 || strcmp(precision, "mode-expired") == 0 ||
        strcmp(precision, "mode-cancel") == 0) {
        const char *colon = strrchr(data, ':');
        if (colon == NULL || colon[1] == '\0')
            return;
        errno = 0;
        unsigned long long req = strtoull(colon + 1, &end, 10);
        if (errno == 0 && *end == '\0' && proof->request_open && req == proof->request_seq)
            proof->request_open = false;
        return;
    }
    if (!proof->has_unfollow)
        return;

    if (strcmp(client, "guardian") == 0 && strcmp(precision, "refused") == 0) {
        const char *colon = strchr(data, ':');
        if (colon == NULL || colon[1] == '\0')
            return;
        errno = 0;
        unsigned long long count = strtoull(colon + 1, &end, 10);
        if (errno == 0 && *end == '\0')
            proof->refused += (uint64_t)count;
    } else if (strcmp(client, "cloud") == 0 && strncmp(data, "syn@", 4) != 0) {
        /* Replay must match locd's live count (read_location: a real CLOUD
         * read while has_unfollow). The guardian's seeded synthetic week
         * (locd seed path, data "syn@<sim_ts>:<lat>,<lon>") is history written
         * by the car itself, not a disclosure, so it is never counted. */
        ++proof->cloud_disclosures;
    }
}

int tt_ledger_scan(const struct tt_ledger *ledger, struct tt_proof *proof)
{
    memset(proof, 0, sizeof *proof);
    proof->last_mode = -1;
    if (ledger->fd < 0 || ledger->chain.size <= 0)
        return 0;

    char input[4096], line[RECORD_MAX];
    off_t offset = 0;
    size_t len = 0;
    while (offset < ledger->chain.size) {
        off_t remaining = ledger->chain.size - offset;
        size_t want = remaining < (off_t)sizeof input ? (size_t)remaining : sizeof input;
        ssize_t n = pread(ledger->fd, input, want, offset);
        if (n < 0) {
            if (errno == EINTR)
                continue;
            return -1;
        }
        if (n == 0)
            break;
        offset += n;
        for (ssize_t i = 0; i < n; ++i) {
            if (input[i] == '\n') {
                apply_proof_line(line, len, proof);
                len = 0;
            } else if (len < sizeof line) {
                line[len++] = input[i];
            }
        }
    }
    return 0;
}

int tt_receipt(struct tt_ledger *ledger, int64_t ts_ms, const char *client,
               const char *precision, const char *data)
{
    if (!ledger->writable || ts_ms < 0) {
        errno = EIO;
        return -1;
    }
    char line[RECORD_MAX];
    int body = snprintf(line, sizeof line, "%" PRIu64 "|%" PRId64 "|%s|%s|%s",
                        ledger->chain.entries, ts_ms, client, precision, data);
    if (body < 0 || (size_t)body + TT_MAC_HEX + 2 > sizeof line) {
        errno = EOVERFLOW;
        return -1;
    }
    char mac[TT_MAC_HEX];
    sign(ledger->key, line, (size_t)body, &ledger->chain, mac);
    line[body] = '|';
    memcpy(line + body + 1, mac, sizeof mac);
    line[body + 1 + sizeof mac] = '\n';
    size_t len = (size_t)body + 1 + sizeof mac + 1;

    struct stat statbuf;
    if (fstat(ledger->fd, &statbuf) == -1)
        goto failed;
    if (statbuf.st_size != ledger->chain.size) {
        errno = EIO;
        goto failed;
    }
    ssize_t n;
    do {
        n = write(ledger->fd, line, len);
    } while (n == -1 && errno == EINTR);
    if (n != (ssize_t)len) {
        if (n >= 0)
            errno = EIO;
        goto failed;
    }
    if (fsync(ledger->fd) == -1)
        goto failed;

    ++ledger->chain.entries;
    ledger->chain.size += (off_t)len;
    memcpy(ledger->chain.previous, mac, sizeof mac);
    if (tt_store(TT_LEDGER_COUNT_FILE, &ledger->chain.entries,
                 sizeof ledger->chain.entries, false) == -1)
        perror("cache ledger entry count");
    return 0;

failed:
    ledger->writable = false;
    return -1;
}

static int seed_tamper_entries(int fd, const uint8_t key[TT_KEY_BYTES])
{
    struct tt_chain chain = {0};
    memset(chain.previous, '0', sizeof chain.previous);
    static const char *const samples[3][3] = {
        {"cloud", "exact", "-33.868820,151.209290"},
        {"insurer", "speed", "40km/h"},
        {"cloud", "exact", "-33.869040,151.208960"}
    };
    int64_t base_ms = tt_ms(CLOCK_REALTIME);
    if (base_ms < 0)
        base_ms = 1796400000000;
    for (size_t i = 0; i < 3; ++i) {
        char line[RECORD_MAX];
        int body = snprintf(line, sizeof line, "%" PRIu64 "|%" PRId64 "|%s|%s|%s",
                            chain.entries, base_ms + (int64_t)(i * 1000),
                            samples[i][0], samples[i][1], samples[i][2]);
        if (body < 0 || (size_t)body + TT_MAC_HEX + 2 > sizeof line)
            return -1;
        char mac[TT_MAC_HEX];
        sign(key, line, (size_t)body, &chain, mac);
        line[body] = '|';
        memcpy(line + body + 1, mac, sizeof mac);
        line[body + 1 + sizeof mac] = '\n';
        size_t len = (size_t)body + 1 + sizeof mac + 1;
        if (tt_write_all(fd, line, len) == -1)
            return -1;
        memcpy(chain.previous, mac, sizeof mac);
        ++chain.entries;
    }
    return 0;
}

int tt_tamper_copy(uint64_t *entries, uint64_t *bad_entry)
{
    uint8_t key[TT_KEY_BYTES];
    if (tt_load_key(key) == -1)
        return -1;

    int dst = open(TT_TAMPER_FILE, O_RDWR | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0600);
    if (dst == -1)
        return -1;

    int src = open(TT_LEDGER_FILE, O_RDONLY | O_CLOEXEC | O_NOFOLLOW);
    uint64_t lines = 0;
    off_t prev_nl = -1, last_nl = -1, coord_nl = -1, pos = 0;
    if (src != -1) {
        char buf[4096], line[RECORD_MAX];
        size_t line_len = 0;
        for (;;) {
            ssize_t n = read(src, buf, sizeof buf);
            if (n == -1) {
                if (errno == EINTR)
                    continue;
                (void)close(src);
                goto fail;
            }
            if (n == 0)
                break;
            if (tt_write_all(dst, buf, (size_t)n) == -1) {
                (void)close(src);
                goto fail;
            }
            for (ssize_t i = 0; i < n; ++i) {
                if (buf[i] == '\n') {
                    prev_nl = last_nl;
                    last_nl = pos + i;
                    line[line_len < sizeof line ? line_len : sizeof line - 1] = '\0';
                    if (strstr(line, "|cloud|") != NULL || strstr(line, "|sos|") != NULL)
                        coord_nl = last_nl;
                    line_len = 0;
                    ++lines;
                } else if (line_len < sizeof line - 1) {
                    line[line_len++] = buf[i];
                }
            }
            pos += n;
        }
        if (close(src) == -1)
            goto fail;
    } else if (errno != ENOENT) {
        goto fail;
    }

    if (lines == 0) {
        if (seed_tamper_entries(dst, key) == -1)
            goto fail;
        struct stat st;
        if (fstat(dst, &st) == -1)
            goto fail;
        pos = 0;
        char buf[1024];
        while (pos < st.st_size) {
            ssize_t n = pread(dst, buf, sizeof buf, pos);
            if (n <= 0)
                goto fail;
            for (ssize_t i = 0; i < n; ++i) {
                if (buf[i] == '\n') {
                    prev_nl = last_nl;
                    last_nl = pos + i;
                    ++lines;
                }
            }
            pos += n;
        }
    }

    /* Mutate 1 byte in the data field (preferring a disclosure/coordinate entry,
     * never touching the MAC) on the temporary copy; never touches TT_LEDGER_FILE. */
    off_t target_nl = coord_nl >= 0 ? coord_nl : (lines >= 2 ? prev_nl : last_nl);
    off_t edit_off = target_nl - (off_t)TT_MAC_HEX - 2;
    if (edit_off < 0)
        goto fail;
    char orig = 0;
    if (pread(dst, &orig, 1, edit_off) != 1)
        goto fail;
    char mutated = orig == '9' ? '8' : '9';
    if (pwrite(dst, &mutated, 1, edit_off) != 1)
        goto fail;

    struct tt_chain chain;
    int status = tt_verify(dst, key, &chain);
    (void)close(dst);
    (void)tt_unlink(TT_TAMPER_FILE);
    if (status != 1) {
        errno = EIO;
        return -1;
    }
    *entries = lines;
    *bad_entry = chain.entries;
    return 0;

fail:
    {
        int saved = errno;
        (void)close(dst);
        (void)tt_unlink(TT_TAMPER_FILE);
        errno = saved;
        return -1;
    }
}
