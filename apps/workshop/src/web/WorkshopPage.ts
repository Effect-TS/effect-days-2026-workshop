import { Component } from "@effect/ui"
import { Html } from "@effect/ui/html"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { GetWorkshop } from "./GetWorkshop.ts"

const WorkshopPageNoDeps = Html.component({
  name: "WorkshopPage",
  model: Schema.Struct({}),
  message: Schema.Never,
  queries: { workshop: { query: GetWorkshop, args: () => ({}) } }
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    AsyncResult.match(h.queries.workshop, {
      onInitial: () => h.p("Loading…"),
      onFailure: () => h.p("The API is unavailable."),
      onSuccess: ({ value: workshop }) => h.h1(workshop.name)
    })
})

export const WorkshopPage = WorkshopPageNoDeps.pipe(Component.provide([GetWorkshop.layer]))
