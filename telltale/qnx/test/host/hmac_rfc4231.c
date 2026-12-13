/* Host-side check (no QNX needed): the HMAC-SHA256 that signs Telltale
 * receipts must match RFC 4231 test vectors 1, 2 and 6. */
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#include "sha256.h"

static int check(const char *name, const uint8_t *k, size_t kl,
                 const char *m, const char *want) {
    uint8_t mac[32];
    char hex[65];
    hmac_sha256(k, kl, (const uint8_t *)m, strlen(m), mac);
    for (int i = 0; i < 32; i++) sprintf(hex + 2 * i, "%02x", mac[i]);
    int ok = strcmp(hex, want) == 0;
    printf("%s %s\n", ok ? "PASS" : "FAIL", name);
    return ok ? 0 : 1;
}

int main(void) {
    uint8_t k1[20], k6[131];
    memset(k1, 0x0b, sizeof k1);
    memset(k6, 0xaa, sizeof k6);
    int bad = 0;
    bad |= check("RFC4231 case 1", k1, sizeof k1, "Hi There",
        "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7");
    bad |= check("RFC4231 case 2", (const uint8_t *)"Jefe", 4,
        "what do ya want for nothing?",
        "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843");
    bad |= check("RFC4231 case 6", k6, sizeof k6,
        "Test Using Larger Than Block-Size Key - Hash Key First",
        "60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54");
    return bad;
}
