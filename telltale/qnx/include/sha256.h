/* HMAC-SHA256 (RFC 2104 over FIPS 180-4 SHA-256), implemented in src/sha256.c.
 * Plain portable C, not a QNX API: it signs the receipt ledger (ledger.c). */
#ifndef TELLTALE_SHA256_H
#define TELLTALE_SHA256_H

#include <stddef.h>
#include <stdint.h>

void hmac_sha256(const uint8_t *key, size_t keylen,
                 const uint8_t *msg, size_t msglen, uint8_t out[32]);

#endif
