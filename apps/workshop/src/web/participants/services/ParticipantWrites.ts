import type { ParticipantResponse, ParticipantSnapshot } from "@workshop/domain"
import { Context, Layer } from "effect"
import * as LiveStream from "../../live/services/LiveStream.ts"

/**
 * The snapshots `Respond` got back from the server, laid over older live
 * snapshots. A `Respond` patch is held only until the next live snapshot, and
 * that one can predate the write: without this, the old answer would flash
 * back until the stream caught up. One instance must back both
 * `LiveParticipant` and `Respond` (see the Participant page).
 */
export class ParticipantWrites extends Context.Service<
  ParticipantWrites,
  {
    readonly record: (snapshot: ParticipantSnapshot) => void
    readonly overlay: (snapshot: ParticipantSnapshot) => ParticipantSnapshot
    /** The Response the server last said it holds for this Participant, from either source. */
    readonly serverResponse: () => ParticipantResponse | null
  }
>()("participants/ParticipantWrites") {
  static readonly layer = Layer.sync(ParticipantWrites, () => {
    let written: ParticipantSnapshot | null = null
    let newest: ParticipantSnapshot | null = null
    return ParticipantWrites.of({
      record: (snapshot) => {
        newest = LiveStream.newest(newest, snapshot)
        if (LiveStream.isNewer(snapshot, written)) written = snapshot
      },
      serverResponse: () => newest?.response ?? null,
      overlay: (snapshot) => {
        newest = LiveStream.newest(newest, snapshot)
        if (written === null) return snapshot
        // The stream caught up: drop the record.
        if (snapshot.revision >= written.revision) {
          written = null
          return snapshot
        }
        return written
      }
    })
  })
}
