/**
 * The crypto behind sessions, Transfer Codes, and secret checks, built on Effect's `effect/crypto` and
 * `effect/encoding` modules. Runs identically in Cloudflare Workers and Node 24.
 */
import { Effect } from "effect"
import { Digest, Mac, SecureRandom } from "effect/crypto"
import { Hex } from "effect/encoding"

const encoder = new TextEncoder()

// 32 unambiguous uppercase alphanumeric characters (no 0/O/1/I).
const TRANSFER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const TRANSFER_CODE_LENGTH = 8
const SESSION_TOKEN_BYTES = 32

export interface AuthCrypto {
  readonly uuidV4: () => Effect.Effect<string>
  /** A 256-bit random session token, hex-encoded. */
  readonly randomSessionToken: () => Effect.Effect<string>
  readonly generateTransferCode: () => Effect.Effect<string>
  readonly sha256Hex: (value: string) => Effect.Effect<string>
  readonly constantTimeEqual: (a: string, b: string) => Effect.Effect<boolean>
}

/**
 * Captures `Digest` and `SecureRandom` once at layer construction time so
 * request handlers don't carry crypto services in their per-request context.
 */
export const make: Effect.Effect<AuthCrypto, never, Digest.Digest | SecureRandom.SecureRandom> = Effect.gen(
  function* () {
    const digest = yield* Digest.Digest
    const random = yield* SecureRandom.SecureRandom

    return {
      uuidV4: () => random.uuidV4(),

      randomSessionToken: () => Effect.map(random.randomBytes(SESSION_TOKEN_BYTES), Hex.encode),

      generateTransferCode: () =>
        Effect.map(random.randomBytes(TRANSFER_CODE_LENGTH), (bytes) => {
          // 256 is a multiple of 32, so `byte & 31` has zero modulo bias.
          let raw = ""
          for (const byte of bytes) {
            raw += TRANSFER_CODE_ALPHABET[byte & 31]
          }
          return `${raw.slice(0, 4)}-${raw.slice(4)}`
        }),

      sha256Hex: (value: string) => digest.digestHex(Digest.sha256, encoder.encode(value)),

      constantTimeEqual: (a: string, b: string) =>
        Effect.gen(function* () {
          // Hashing both sides guarantees equal 32-byte lengths before timing-safe compare.
          const [hashA, hashB] = yield* Effect.all([
            digest.digest(Digest.sha256, encoder.encode(a)),
            digest.digest(Digest.sha256, encoder.encode(b))
          ])
          return Mac.timingSafeEqual(hashA, hashB)
        })
    }
  }
)

export function normalizeTransferCode(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "")
}
