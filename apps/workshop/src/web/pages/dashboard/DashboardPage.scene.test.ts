import { ActionFailure } from "#domain/Action"
import { ApiUnreachable } from "#domain/LoadErrors"
import { describe, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Dialog, DialogEvents, Form, FormEvents } from "effect/ui/kit"
import { Locator } from "effect/ui/testing"
import { ActivatePoll } from "../../presentations/PollActions.ts"
import { AppRoute } from "../../routes.ts"
import { issuedWith } from "../../testing/Pending.ts"
import {
  favourite,
  favouriteId,
  presentation,
  presenter,
  results,
  words
} from "../../testing/Samples.ts"
import {
  ChangeJoinCode,
  CreatePresentation,
  DashboardPageMessage,
  DashboardPageNoDeps,
  DeletePoll
} from "./DashboardPage.ts"

const route = AppRoute.Dashboard()
const submitted = FormEvents.Submitted({ fields: {}, entries: [] })

const button = (name: string | RegExp) => HtmlLocator.role("button", { name })
const inspector = HtmlLocator.role("complementary", { name: "Selected Poll" })
const inInspector = (locator: Locator.Locator) =>
  Locator.inside(inspector, locator)

/** The Dashboard with its queries loaded, inspecting the first Poll. */
const dashboard = Effect.gen(function*() {
  const s = yield* HtmlScene.make(DashboardPageNoDeps, { route })

  return s.loaded("presentations", [presentation])
    .loaded("presenter", Option.some(presenter()))
    .loaded("inspected", Option.some(results({ status: "draft", total: 0 })))
})

describe("DashboardPage", () => {
  it.effect("shows the Presentation, its Polls and the first one inspected", () =>
    Effect.gen(function*() {
      const s = yield* dashboard
      s.expect(HtmlLocator.role("heading", { name: /Effect Days 2026/ }))
        .toExist()
        .expect(button(favourite.question)).toExist()
        .expect(button(words.question)).toExist()
        .expect(
          inInspector(HtmlLocator.role("heading", { name: favourite.question }))
        ).toExist()
        .expect(Locator.text("effect-days")).toExist()
        .expect(HtmlLocator.role("link", { name: "Present" }))
        .toHaveAttribute("href", "/dashboard/presentations/1/present")
    }))

  it.effect("shows loading, then why the Presentations didn't load", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(DashboardPageNoDeps, { route })
      const unreachable = new ApiUnreachable({
        resource: "the Presentations",
        timedOut: false
      })
      s.expect(Locator.text("Loading…")).toExist()
        .loadFailed("presentations", unreachable)
        .expect(HtmlLocator.role("alert")).toHaveText(unreachable.message)
    }))

  it.effect("offers to create the first Presentation", () =>
    Effect.gen(function*() {
      const s = yield* HtmlScene.make(DashboardPageNoDeps, { route })
      s.loaded("presentations", [])
        .expect(HtmlLocator.role("heading", { name: "No Presentations yet" }))
        .toExist()
    }))

  it.effect("creates a Presentation from the New Presentation dialog", () =>
    Effect.gen(function*() {
      const s = yield* dashboard
      const title = HtmlLocator.role("textbox", { name: "Title" })
      s.click(button("New Presentation"))
        .expect(HtmlLocator.role("heading", { name: "New Presentation" }))
        .toExist()
        .type(title, "Lightning talks")
        .expect(title).toHaveValue("Lightning talks")
        // A Scene doesn't run the kit's Form: its event stands in for the submit.
        .childEmit(Form, submitted)
        .expectExact(CreatePresentation.make({ title: "Lightning talks" }))
        .expect(button("Create Presentation")).toBeDisabled()
        .resolve(
          CreatePresentation,
          DashboardPageMessage.SucceededCreatePresentation()
        )
        .expect(HtmlLocator.role("heading", { name: "New Presentation" }))
        .toBeAbsent()
    }))

  it.effect("closes a dialog on Escape or Cancel without running anything", () =>
    Effect.gen(function*() {
      const s = yield* dashboard
      s.click(button("New Presentation"))
        .childEmit(
          Dialog,
          "NewPresentation",
          DialogEvents.RequestedClose({ reason: "escape-key" })
        )
        .expectNone()
        .expect(HtmlLocator.role("heading", { name: "New Presentation" }))
        .toBeAbsent()
    }))

  it.effect("asks before deleting a Poll", () =>
    Effect.gen(function*() {
      const s = yield* dashboard
      s.click(inInspector(button("Delete…")))
        .expect(HtmlLocator.role("heading", { name: "Delete this Poll?" }))
        .toExist()
        .expect(
          Locator.text(
            `"${favourite.question}" and its 0 Responses will be deleted.`
          )
        ).toExist()
        .childEmit(Form, submitted)
        .expectExact(DeletePoll.make({ pollId: favouriteId }))
        .resolve(DeletePoll, DashboardPageMessage.SucceededDeletePoll())
        .expect(HtmlLocator.role("heading", { name: "Delete this Poll?" }))
        .toBeAbsent()
    }))

  it.effect("changes the Join Code from the overview", () =>
    Effect.gen(function*() {
      const s = yield* dashboard
      const joinCode = HtmlLocator.role("textbox", { name: "New Join Code" })
      s.click(button("Change the Join Code"))
        .expect(joinCode).toHaveValue("effect-days")
        .type(joinCode, "effect-days-2")
        .childEmit(Form, submitted)
        .expectExact(ChangeJoinCode.make({ joinCode: "effect-days-2" }))
        .resolve(ChangeJoinCode, DashboardPageMessage.SucceededChangeJoinCode())
    }))

  it.effect("disables the controls while a Poll activates, and shows why it failed", () =>
    Effect.gen(function*() {
      const s = yield* dashboard
      s.click(inInspector(button("Activate")))
        .expectExact(ActivatePoll)
        .check(issuedWith({ pollId: favouriteId }))
        .expect(inInspector(button("Activate"))).toBeDisabled()
        .expect(button("Delete")).toBeDisabled()
        .fail(
          ActivatePoll,
          ActionFailure.Refused({ message: "Poll not found" })
        )
        .expect(HtmlLocator.role("alert")).toHaveText("Poll not found")
        .expect(inInspector(button("Activate"))).toBeDisabled(false)
        .click(button("Dismiss"))
        .expect(HtmlLocator.role("alert")).toBeAbsent()
    }))

  it.effect("inspects the Poll clicked in the table", () =>
    Effect.gen(function*() {
      const s = yield* dashboard
      s.click(button(words.question))
        .loaded(
          "inspected",
          Option.some(
            results({ pollId: words.id, kind: "wordCloud", options: [] })
          )
        )
        .expect(
          inInspector(HtmlLocator.role("heading", { name: words.question }))
        ).toExist()
    }))
})
