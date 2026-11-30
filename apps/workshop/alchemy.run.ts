import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Alchemy from "alchemy"
import { Effect } from "effect"
import Worker from "./src/server/Worker.ts"

export default Alchemy.Stack(
  "Workshop",
  { providers: Cloudflare.providers(), state: Alchemy.localState() },
  Effect.gen(function* () {
    const worker = yield* Worker
    return { url: worker.url.as<string>() }
  })
)
