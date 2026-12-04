#include "ledger.h"

#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <stdio.h>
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

int tt_ledger_open(struct tt_ledger *ledger)
{
    if (tt_load_key(ledger->key) == -1)
        return -1;
    ledger->fd = open(TT_LEDGER_FILE, O_RDWR | O_APPEND | O_CLOEXEC | O_NOFOLLOW | O_CREAT, 0600);
    if (ledger->fd == -1)
        return -1;
    int status = tt_verify(ledger->fd, ledger->key, &ledger->chain);
    if (status == 0) {
        uint64_t min_entries = 0;
        if (tt_load(TT_LEDGER_COUNT_FILE, &min_entries, sizeof min_entries) == 0) {
            if (ledger->chain.entries < min_entries)
                status = 1;
        } else if (errno != ENOENT) {
            return -1;
        }
        if (status == 0 && ledger->chain.entries >= min_entries &&
            tt_store(TT_LEDGER_COUNT_FILE, &ledger->chain.entries,
                     sizeof ledger->chain.entries, true) == -1)
            return -1;
    }
    ledger->writable = status == 0;
    return status;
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
