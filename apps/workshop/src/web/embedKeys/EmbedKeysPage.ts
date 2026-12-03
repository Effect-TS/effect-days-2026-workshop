import { Component } from "effect/ui"
import { CreateEmbedKey, RevokeEmbedKey } from "../Commands.ts"
import { GetEmbedKeys, GetPresentations } from "../Queries.ts"
import { ToggleTheme } from "../Theme.ts"
import { EmbedKeysPageDef } from "./definition.ts"
import { init } from "./init.ts"
import { subscriptions } from "./subscriptions.ts"
import { update } from "./update.ts"
import { view } from "./view.ts"

/**
 * Embed Keys let a Slidev deck activate and close its Polls and show the
 * join QR code (ADR 0005). A Facilitator creates one here, pastes it once into the
 * presenting browser, and revokes it if it leaks. Keys expire after 24 hours.
 */
export const EmbedKeysPage = EmbedKeysPageDef.make({ init, update, subscriptions, view }).pipe(
  Component.provide([
    GetEmbedKeys.layer,
    GetPresentations.layer,
    CreateEmbedKey.layer,
    RevokeEmbedKey.layer,
    ToggleTheme.layer
  ])
)
