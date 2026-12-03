import type { ParticipantResponse, ParticipantSnapshot } from "@workshop/domain"
import { Context, Layer, Option } from "effect"

/**
 * `Respond`'s optimistic patch lasts only until the next live snapshot,
 * which can predate the write: without this, the old answer would flash
 * back until the stream caught up.
 */
export class ParticipantWrites extends Context.Service<
  ParticipantWrites,
  {
    readonly record: (snapshot: ParticipantSnapshot) => void
    readonly overlay: (snapshot: ParticipantSnapshot) => ParticipantSnapshot
    readonly serverResponse: () => Option.Option<ParticipantResponse>
  }
>()("participants/ParticipantWrites") {
  static readonly layer = Layer.sync(ParticipantWrites, () => {
    let maybeWritten = Option.none<ParticipantSnapshot>()
    let maybeNewest = Option.none<ParticipantSnapshot>()

    const isNewer = (
      snapshot: ParticipantSnapshot,
      maybeCurrent: Option.Option<ParticipantSnapshot>
    ) =>
      !Option.exists(
        maybeCurrent,
        (current) => current.revision >= snapshot.revision
      )

    const sawSnapshot = (snapshot: ParticipantSnapshot) => {
      if (isNewer(snapshot, maybeNewest)) {
        maybeNewest = Option.some(snapshot)
      }
    }

    return ParticipantWrites.of({
      record: (snapshot) => {
        sawSnapshot(snapshot)
        if (isNewer(snapshot, maybeWritten)) {
          maybeWritten = Option.some(snapshot)
        }
      },
      serverResponse: () =>
        Option.flatMapNullishOr(maybeNewest, (newest) => newest.response),
      overlay: (snapshot) => {
        sawSnapshot(snapshot)
        if (Option.isNone(maybeWritten)) {
          return snapshot
        }

        const written = maybeWritten.value
        if (snapshot.revision >= written.revision) {
          maybeWritten = Option.none()
          return snapshot
        } else {
          return written
        }
      }
    })
  })
}
