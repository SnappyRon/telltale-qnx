/*
 * ledgerverify.c — THROWAWAY spike helper: re-checks the hash-chained, HMAC-signed
 * receipt ledger exported from /dev/location-ledger. Reports the first bad entry.
 *   ledgerverify FILE
 */
#include <stdint.h>
#include <stdio.h>
#include <string.h>

void hmac_sha256(const uint8_t *key, size_t keylen, const uint8_t *msg, size_t msglen, uint8_t out[32]);
static const uint8_t KEY[] = "telltale-demo-key-not-secret";

int main(int argc, char **argv)
{
    if (argc < 2) { fprintf(stderr, "usage: ledgerverify FILE\n"); return 2; }
    FILE *f = fopen(argv[1], "r");
    if (!f) { perror("open"); return 2; }
    char line[256], prev[65] = "0000000000000000000000000000000000000000000000000000000000000000";
    int i = 0;
    while (fgets(line, sizeof line, f)) {
        line[strcspn(line, "\n")] = '\0';
        char *bar = strrchr(line, '|');
        if (!bar) { printf("ledger: entry %d malformed\n", i); return 1; }
        *bar = '\0';
        const char *mac_hex = bar + 1;
        char msg[256];
        int n = snprintf(msg, sizeof msg, "%s|%s", line, prev);
        uint8_t mac[32];
        hmac_sha256(KEY, sizeof KEY - 1, (const uint8_t *)msg, (size_t)n, mac);
        char mh[65];
        for (int k = 0; k < 32; k++) sprintf(mh + 2 * k, "%02x", mac[k]);
        if (strcmp(mh, mac_hex) != 0) { printf("ledger: TAMPERING DETECTED at entry %d (%s)\n", i, line); return 1; }
        memcpy(prev, mh, 65);
        i++;
    }
    printf("ledger: %d entries, chain intact\n", i);
    return 0;
}
