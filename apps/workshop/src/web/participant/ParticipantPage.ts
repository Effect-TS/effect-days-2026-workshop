import { Component } from "effect/ui"
import { ParticipantLayer } from "../Commands.ts"
import { ParticipantPageDef } from "./definition.ts"
import { init } from "./init.ts"
import { update } from "./update.ts"
import { view } from "./view.ts"

/**
 * The Participant View: the Active Poll's answer form, a waiting screen, or
 * the invalid-link message. Once the Participant answers, it shows the
 * Poll's live results (only the total while a Facilitator hides them), with
 * a button to go back and change the answer.
 *
 * An answer shows at once: `Respond` patches `LiveParticipant`
 * optimistically, and a refused answer drops back to the server's, with
 * the error, on the answer form. Follows the Active Poll live. When a
 * Facilitator changes the Join Code the stream ends, and the page asks the
 * Participant to scan the new QR code.
 */
export const ParticipantPage = ParticipantPageDef.make({ init, update, view }).pipe(Component.provide(ParticipantLayer))
