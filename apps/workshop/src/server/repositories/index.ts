import { Layer } from "effect"
import { JoinCodesLayer } from "./JoinCodes.ts"
import { ParticipantsLayer } from "./Participants.ts"
import { PollsLayer } from "./Polls.ts"
import { PresentationsLayer } from "./Presentations.ts"
import { ResponsesLayer } from "./Responses.ts"

export { type CurrentJoinCode, JoinCodes } from "./JoinCodes.ts"
export { Participants } from "./Participants.ts"
export { Polls } from "./Polls.ts"
export { type PresentationRecord, Presentations } from "./Presentations.ts"
export { Responses } from "./Responses.ts"

/** Every table the Workshop room reads and writes, each behind its own service. */
export const RepositoriesLayer = Layer.mergeAll(
  JoinCodesLayer,
  ParticipantsLayer,
  PollsLayer,
  PresentationsLayer,
  ResponsesLayer
)
