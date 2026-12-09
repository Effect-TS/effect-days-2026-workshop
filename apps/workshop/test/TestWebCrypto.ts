import { WebCrypto } from "effect/crypto"
import { createHash } from "node:crypto"

// The workflow engine hashes execution ids and idempotency keys with WebCrypto,
// which digests on a worker thread. TestClock can't wait for that: a run that
// hashes after the clock wakes it (DeliverResults takes its key after the
// durable sleep) is still hashing when TestClock.adjust moves on, so its retry
// sleeps start after the time the test moved to, and never wake. This SHA-256
// answers from an already-resolved promise, so the run reaches its next sleep
// before TestClock.adjust looks for one.
const subtle = new Proxy(globalThis.crypto.subtle, {
  get: (target, key) =>
    key === "digest"
      ? (algorithm: string, data: Uint8Array) =>
        algorithm === "SHA-256"
          ? Promise.resolve(createHash("sha256").update(data).digest())
          : target.digest(algorithm, data)
      : Reflect.get(target, key)
})

export const TestWebCrypto = WebCrypto.layer(
  new Proxy(globalThis.crypto, {
    get: (target, key) => key === "subtle" ? subtle : Reflect.get(target, key)
  })
)
