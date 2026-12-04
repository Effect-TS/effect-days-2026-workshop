// In code, not `.sql` files, so the Durable Object bundle needs no file system.
import presentationsAndPolls from "./0001_presentations_and_polls.ts"
import responses from "./0002_responses.ts"
import workshopRevision from "./0003_workshop_revision.ts"
import participants from "./0004_participants.ts"
import presenterTokens from "./0005_presenter_tokens.ts"

/** The whole schema, run once by `WorkshopRoom` when the Durable Object starts. */
export const migrations = {
  "0001_presentations_and_polls": presentationsAndPolls,
  "0002_responses": responses,
  "0003_workshop_revision": workshopRevision,
  "0004_participants": participants,
  "0005_presenter_tokens": presenterTokens
}
