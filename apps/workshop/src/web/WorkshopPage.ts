import { Command, Component, UiSchema } from "@effect/ui"
import { Html } from "@effect/ui/html"
import { Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { Facilitator, Participant, RegistrationStatus } from "@workshop/domain"
import {
  ActionResult,
  CreateTransferCode,
  FacilitatorSignIn,
  RedeemTransferCode,
  Register,
  SetRegistrationOpen,
  SignOut,
  TransferCodeResult,
  UpdateDisplayName
} from "./Commands.ts"
import { GetWorkshop } from "./GetWorkshop.ts"
import { encodeQrMatrix } from "./QrCode.ts"
import { GetMe, GetRegistrationStatus } from "./Queries.ts"

const Tab = Schema.Literals(["join", "transfer", "facilitator"])

const Props = Schema.Struct({
  initialJoinCode: Schema.String,
  origin: Schema.String
})

const Model = Schema.Struct({
  tab: Tab,
  joinCode: Schema.String,
  displayName: Schema.String,
  transferCodeInput: Schema.String,
  facilitatorSecret: Schema.String,
  editDisplayName: Schema.NullOr(Schema.String),
  generatedTransferCode: Schema.NullOr(Schema.String),
  busy: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  notice: Schema.NullOr(Schema.String)
})

const Message = UiSchema.TaggedEnum({
  SelectedTab: { tab: Tab },
  ChangedJoinCode: { value: Schema.String },
  ChangedDisplayName: { value: Schema.String },
  ChangedTransferCodeInput: { value: Schema.String },
  ChangedFacilitatorSecret: { value: Schema.String },
  ChangedEditDisplayName: { value: Schema.String },
  SubmittedJoin: {},
  SubmittedTransfer: {},
  SubmittedFacilitator: {},
  SubmittedEditDisplayName: { currentName: Schema.String },
  ClickedGenerateTransferCode: {},
  ClickedToggleRegistration: { isOpen: Schema.Boolean },
  ClickedSignOut: {},
  CompletedAction: { result: ActionResult, successNotice: Schema.NullOr(Schema.String) },
  CompletedTransferCode: { result: TransferCodeResult }
})

type Model = typeof Model.Type

export const WorkshopPage = Html.component({
  name: "WorkshopPage",
  props: Props,
  model: Model,
  message: Message,
  queries: {
    workshop: { query: GetWorkshop, args: () => ({}) },
    me: { query: GetMe, args: () => ({}) },
    registration: { query: GetRegistrationStatus, args: () => ({}) }
  }
})
  .make({
    init: ({ props }): Model => ({
      tab: "join",
      joinCode: props.initialJoinCode,
      displayName: "",
      transferCodeInput: "",
      facilitatorSecret: "",
      editDisplayName: null,
      generatedTransferCode: null,
      busy: false,
      error: null,
      notice: null
    }),
    update: ($, message) => {
      switch (message._tag) {
        case "SelectedTab":
          return { ...$.model, tab: message.tab, error: null, notice: null }
        case "ChangedJoinCode":
          return { ...$.model, joinCode: message.value, error: null }
        case "ChangedDisplayName":
          return { ...$.model, displayName: message.value, error: null }
        case "ChangedTransferCodeInput":
          return { ...$.model, transferCodeInput: message.value, error: null }
        case "ChangedFacilitatorSecret":
          return { ...$.model, facilitatorSecret: message.value, error: null }
        case "ChangedEditDisplayName":
          return { ...$.model, editDisplayName: message.value, error: null, notice: null }
        case "SubmittedJoin":
          return $.set({ ...$.model, busy: true, error: null, notice: null }).run(
            runAction(Register.make({ joinCode: $.model.joinCode, displayName: $.model.displayName }))
          )
        case "SubmittedTransfer":
          return $.set({ ...$.model, busy: true, error: null, notice: null }).run(
            runAction(RedeemTransferCode.make({ code: $.model.transferCodeInput }))
          )
        case "SubmittedFacilitator":
          return $.set({ ...$.model, busy: true, error: null, notice: null }).run(
            runAction(FacilitatorSignIn.make({ secret: $.model.facilitatorSecret }))
          )
        case "SubmittedEditDisplayName": {
          const nextName = $.model.editDisplayName ?? message.currentName
          return $.set({ ...$.model, busy: true, error: null, notice: null }).run(
            runAction(UpdateDisplayName.make({ displayName: nextName }), "Display Name saved.")
          )
        }
        case "ClickedGenerateTransferCode":
          return $.set({ ...$.model, busy: true, error: null, notice: null }).run(
            Command.map(CreateTransferCode.make(), (result) => Message.CompletedTransferCode({ result }))
          )
        case "ClickedToggleRegistration":
          return $.set({ ...$.model, busy: true, error: null, notice: null }).run(
            runAction(SetRegistrationOpen.make({ isOpen: message.isOpen }))
          )
        case "ClickedSignOut":
          return $.set({
            ...$.model,
            busy: true,
            error: null,
            notice: null,
            editDisplayName: null,
            generatedTransferCode: null,
            facilitatorSecret: "",
            transferCodeInput: ""
          }).run(runAction(SignOut.make()))
        case "CompletedAction":
          return message.result.ok
            ? {
                ...$.model,
                busy: false,
                error: null,
                notice: message.successNotice,
                facilitatorSecret: ""
              }
            : {
                ...$.model,
                busy: false,
                error: message.result.error,
                notice: null
              }
        case "CompletedTransferCode":
          return message.result.ok
            ? {
                ...$.model,
                busy: false,
                error: null,
                generatedTransferCode: message.result.transferCode.code
              }
            : {
                ...$.model,
                busy: false,
                error: message.result.error
              }
      }
    },
    view: (h, model) => {
      const title = AsyncResult.match(h.queries.workshop, {
        onInitial: () => "Workshop",
        onFailure: () => "Workshop",
        onSuccess: ({ value: workshop }) => workshop.name
      })

      const disabledAttr = model.busy ? "" : undefined

      const renderSignedOut = () =>
        h.div.class("card").children(
          h.div.class("tabs").children(
            h.button
              .class(model.tab === "join" ? "tab active" : "tab")
              .attr("type", "button")
              .on("click", () => Message.SelectedTab({ tab: "join" }))
              .children("Join Workshop"),
            h.button
              .class(model.tab === "transfer" ? "tab active" : "tab")
              .attr("type", "button")
              .on("click", () => Message.SelectedTab({ tab: "transfer" }))
              .children("Use Transfer Code"),
            h.button
              .class(model.tab === "facilitator" ? "tab active" : "tab")
              .attr("type", "button")
              .on("click", () => Message.SelectedTab({ tab: "facilitator" }))
              .children("Facilitator")
          ),
          model.error !== null ? h.div.class("error").children(model.error) : null,
          model.tab === "join"
            ? h.form
                .on("submit", () => Message.SubmittedJoin())
                .children(
                  h.h2("Join the Workshop"),
                  h.div.class("field").children(
                    h.label.attr("for", "join-code").children("Join Code"),
                    h.input
                      .attr("id", "join-code")
                      .attr("type", "text")
                      .attr("placeholder", "Ask a Facilitator for the link")
                      .value(model.joinCode)
                      .on("input", ({ value }) => Message.ChangedJoinCode({ value }))
                  ),
                  h.div.class("field").children(
                    h.label.attr("for", "display-name").children("Display Name"),
                    h.input
                      .attr("id", "display-name")
                      .attr("type", "text")
                      .attr("placeholder", "Your name")
                      .value(model.displayName)
                      .on("input", ({ value }) => Message.ChangedDisplayName({ value }))
                  ),
                  h.button
                    .class("button")
                    .attr("type", "submit")
                    .attr("disabled", disabledAttr)
                    .children(model.busy ? "Joining..." : "Join"),
                  h.p
                    .class("notice")
                    .children("Your Display Name is stored to run the Workshop and deleted afterwards.")
                )
            : model.tab === "transfer"
              ? h.form
                  .on("submit", () => Message.SubmittedTransfer())
                  .children(
                    h.h2("Sign in with a Transfer Code"),
                    h.div.class("field").children(
                      h.label.attr("for", "transfer-code").children("Transfer Code"),
                      h.input
                        .attr("id", "transfer-code")
                        .attr("type", "text")
                        .attr("placeholder", "XXXX-XXXX")
                        .value(model.transferCodeInput)
                        .on("input", ({ value }) => Message.ChangedTransferCodeInput({ value }))
                    ),
                    h.button
                      .class("button")
                      .attr("type", "submit")
                      .attr("disabled", disabledAttr)
                      .children(model.busy ? "Signing in..." : "Sign in"),
                    h.p
                      .class("notice")
                      .children(
                        "Generate a Transfer Code from Settings on your signed-in device to move your Participant session here."
                      )
                  )
              : h.form
                  .on("submit", () => Message.SubmittedFacilitator())
                  .children(
                    h.h2("Facilitator sign-in"),
                    h.div.class("field").children(
                      h.label.attr("for", "facilitator-secret").children("Facilitator Secret"),
                      h.input
                        .attr("id", "facilitator-secret")
                        .attr("type", "password")
                        .value(model.facilitatorSecret)
                        .on("input", ({ value }) => Message.ChangedFacilitatorSecret({ value }))
                    ),
                    h.button
                      .class("button")
                      .attr("type", "submit")
                      .attr("disabled", disabledAttr)
                      .children(model.busy ? "Signing in..." : "Sign in")
                  )
        )

      const renderParticipantSettings = (participant: Participant) => {
        const currentDraft = model.editDisplayName ?? participant.displayName
        return h.div(
          h.div.class("card").children(
            h.h2("Settings"),
            model.error !== null ? h.div.class("error").children(model.error) : null,
            model.notice !== null ? h.div.class("success").children(model.notice) : null,
            h.form
              .on("submit", () => Message.SubmittedEditDisplayName({ currentName: participant.displayName }))
              .children(
                h.div.class("field").children(
                  h.label.attr("for", "edit-display-name").children("Display Name"),
                  h.input
                    .attr("id", "edit-display-name")
                    .attr("type", "text")
                    .value(currentDraft)
                    .on("input", ({ value }) => Message.ChangedEditDisplayName({ value }))
                ),
                h.button
                  .class("button")
                  .attr("type", "submit")
                  .attr("disabled", disabledAttr)
                  .children(model.busy ? "Saving..." : "Save Display Name")
              )
          ),
          h.div.class("card").children(
            h.h2("Move to another device"),
            h.p
              .class("notice")
              .children(
                "Generate a single-use Transfer Code here, then open this page on your laptop and choose Use Transfer Code."
              ),
            model.generatedTransferCode !== null
              ? h.div(
                  h.div.class("transfer-code").children(model.generatedTransferCode),
                  h.p.class("notice").children("Valid for 5 minutes. Single use.")
                )
              : null,
            h.button
              .class("button secondary")
              .attr("type", "button")
              .attr("disabled", disabledAttr)
              .on("click", () => Message.ClickedGenerateTransferCode())
              .children(
                model.generatedTransferCode !== null ? "Generate a new Transfer Code" : "Generate Transfer Code"
              )
          )
        )
      }

      const renderQrCode = (url: string) => {
        const qr = encodeQrMatrix(url)
        return h.svg
          .class("qr-code")
          .attr("viewBox", `0 0 ${qr.size} ${qr.size}`)
          .attr("role", "img")
          .attr("aria-label", `QR code for ${url}`)
          .children(
            h.rect
              .attr("x", "0")
              .attr("y", "0")
              .attr("width", String(qr.size))
              .attr("height", String(qr.size))
              .attr("fill", "#ffffff"),
            ...qr.cells.map(({ x, y }) =>
              h.rect
                .attr("x", String(x))
                .attr("y", String(y))
                .attr("width", "1")
                .attr("height", "1")
                .attr("fill", "#111827")
            )
          )
      }

      const renderJoinScreen = (_facilitator: Facilitator, status: RegistrationStatus | null) => {
        if (status === null) {
          return h.div.class("card").children("Loading Registration status...")
        }
        const joinUrl = `${h.props.origin}/?code=${encodeURIComponent(status.joinCode)}`
        const countLabel =
          status.participantCount === 1
            ? "1 Participant registered"
            : `${status.participantCount} Participants registered`

        return h.div.class("card join-screen").children(
          h.h2("Join Screen"),
          model.error !== null ? h.div.class("error").children(model.error) : null,
          h.div.class("participant-count").children(countLabel),
          h.button
            .class("button")
            .attr("type", "button")
            .attr("disabled", disabledAttr)
            .on("click", () => Message.ClickedToggleRegistration({ isOpen: !status.isOpen }))
            .children(status.isOpen ? "Close Registration" : "Open Registration"),
          status.isOpen
            ? h.div(h.div.class("join-url").children(joinUrl), renderQrCode(joinUrl))
            : h.div.class("closed-banner").children("Registration is closed")
        )
      }

      const body = AsyncResult.match(h.queries.me, {
        onInitial: () => h.div.class("card").children("Loading..."),
        onFailure: () => h.div.class("card").children("The API is unavailable."),
        onSuccess: ({ value: me }) => {
          if (me === null) {
            return renderSignedOut()
          }
          if (me.role === "participant") {
            return renderParticipantSettings(me)
          }
          const registration = AsyncResult.match(h.queries.registration, {
            onInitial: () => null,
            onFailure: () => null,
            onSuccess: ({ value }) => value
          })
          return renderJoinScreen(me, registration)
        }
      })

      const isSignedIn = AsyncResult.match(h.queries.me, {
        onInitial: () => false,
        onFailure: () => false,
        onSuccess: ({ value }) => value !== null
      })

      return h.div.class("container").children(
        h.header.class("header").children(
          h.h1(title),
          isSignedIn
            ? h.button
                .class("button secondary")
                .attr("type", "button")
                .attr("disabled", disabledAttr)
                .on("click", () => Message.ClickedSignOut())
                .children("Sign out")
            : null
        ),
        body
      )
    }
  })
  .pipe(
    Component.provide([
      GetWorkshop.layer,
      GetMe.layer,
      GetRegistrationStatus.layer,
      Register.layer,
      RedeemTransferCode.layer,
      CreateTransferCode.layer,
      FacilitatorSignIn.layer,
      UpdateDisplayName.layer,
      SignOut.layer,
      SetRegistrationOpen.layer
    ])
  )

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** Runs a command and reports its outcome back to the page as `CompletedAction`. */
function runAction(
  command: ReturnType<
    | typeof Register.make
    | typeof RedeemTransferCode.make
    | typeof FacilitatorSignIn.make
    | typeof UpdateDisplayName.make
    | typeof SignOut.make
    | typeof SetRegistrationOpen.make
  >,
  successNotice: string | null = null
) {
  return Command.map(command, (result) => Message.CompletedAction({ result, successNotice }))
}
