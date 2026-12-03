import type { ParticipantResponse, ParticipantSnapshot } from "@workshop/domain"
import { Context, Layer, Option } from "effect"

/**
 * The snapshots `Respond` got back from the server, laid over older live
 * snapshots: the version overlay of the stream-writes pattern. A `Respond`
 * patch is held only until the next live snapshot, and that one can predate
 * the write: without this, the old answer would flash back until the stream
 * caught up. One instance must back both `LiveParticipant` and `Respond`
 * (see the Participant page).
 */
export class ParticipantWrites extends Context.Service<
  ParticipantWrites,
  {
    readonly record: (snapshot: ParticipantSnapshot) => void
    readonly overlay: (snapshot: ParticipantSnapshot) => ParticipantSnapshot
    /** The Response the server last said it holds for this Participant, from either source. */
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
          // The stream caught up: drop the record.
          maybeWritten = Option.none()
          return snapshot
        } else {
          return written
        }
      }
    })
  })
}
