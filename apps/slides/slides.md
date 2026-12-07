---
theme: default
addons:
  - "@workshop/slidev-addon"
favicon: /favicon.svg
title: Effect Days 2026 — Afternoon Workshop
info: |
  Effect Days 2026 Workshop (Afternoon Session), Livorno, Italy.
author: Max Brown
colorSchema: dark
aspectRatio: 16/9
canvasWidth: 1280
fonts:
  sans: Inter
  mono: JetBrains Mono
  provider: none
transition: fade
drawings:
  persist: false
defaults:
  layout: default
mdc: true
workshopApp: https://workshop.effect.website
---

<div class="eyebrow">Before the talk</div>

# Workshop Setup

<WorkshopSetup />

<!--
- Pre-talk only: configure live Polls in the browser you will present from before the room fills up.
- Create a Presenter Token in the Dashboard (`https://workshop.effect.website/dashboard` -> Presenter Tokens).
  - Copy it right away. The Dashboard only shows the secret once, and it lasts 24 hours.
- Paste the token here, press Save, and select the Presentation.
  - Confirm the listed Polls match `<LivePoll :poll="1" />` and `<LivePoll :poll="2" />` in this deck.
  - The browser stores the token and Presentation in `localStorage` under `https://workshop.effect.website`, shared between presenter and audience windows, never in deck source or exported PDFs.
  - If a token expires or gets revoked during the talk, return here, press Change, and paste a new one.

→ Advance to Environment Setup while people arrive.
-->

---

```yaml
class: setup
```

<div class="eyebrow">Pre-Flight Check</div>

# Environment Setup

<div class="setup-body">
<div class="setup-grid">
  <div class="setup-checklist">
    <div class="setup-checklist-head mono">Before we start, check all five</div>
    <ul class="setup-checks">
      <li><span class="setup-check">✓</span><span>Repo cloned</span></li>
      <li><span class="setup-check">✓</span><span>Node 24+ and pnpm, or <code>nix develop</code></span></li>
      <li><span class="setup-check">✓</span><span><code>pnpm check</code> and <code>pnpm test</code> pass</span></li>
      <li><span class="setup-check">✓</span><span>Coding agent open in the repo root</span></li>
      <li><span class="setup-check">✓</span><span>Container runtime running, with <code>docker</code> on <code>PATH</code> or <code>DOCKER_BIN=podman</code></span></li>
    </ul>
  </div>
  <div class="terminal">
    <div class="terminal-bar">
      <div class="terminal-dots"><i></i><i></i><i></i></div>
      <div class="terminal-title">effect-days-2026-workshop</div>
    </div>
    <div class="terminal-body">
      <div class="terminal-line">
        <div class="terminal-cmd"><span>$</span>git clone https://github.com/Effect-TS/effect-days-2026-workshop</div>
      </div>
      <div class="terminal-line">
        <div class="terminal-cmd"><span>$</span>cd effect-days-2026-workshop</div>
      </div>
      <div class="terminal-line">
        <div class="terminal-cmd"><span>$</span>nix develop</div>
        <div class="terminal-comment"># optional: Node + pnpm</div>
      </div>
      <div class="terminal-line">
        <div class="terminal-cmd"><span>$</span>pnpm install</div>
        <div class="terminal-comment"># workspace deps</div>
      </div>
      <div class="terminal-line">
        <div class="terminal-cmd"><span>$</span>pnpm check</div>
        <div class="terminal-comment"># fmt + lint + typecheck</div>
      </div>
      <div class="terminal-line">
        <div class="terminal-cmd"><span>$</span>pnpm test</div>
        <div class="terminal-comment"># in-process SQLite suite</div>
      </div>
      <div class="terminal-line">
        <div class="terminal-cmd"><span>$</span>pnpm dev</div>
        <div class="terminal-comment"># local Worker + Grafana</div>
      </div>
    </div>
  </div>
</div>

<div class="setup-note">
  <svg class="setup-note-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="16" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12.01" y2="8" />
  </svg>
  <div class="setup-note-text">
    <p><code>pnpm dev</code> starts a local Grafana stack in a container for the telemetry exercises</p>
    <p class="setup-note-alt">No containers? Set <code>OTEL_EXPORTER_OTLP_ENDPOINT</code> and <code>OTEL_EXPORTER_OTLP_HEADERS</code> in <code>apps/workshop/.env</code> to use a hosted OTLP backend</p>
  </div>
</div>
</div>

<!--
- Keep this slide up while people settle in so everyone finishes setup before 14:15.
- Walk through the five checklist items on the left and the commands on the right.
  - `nix develop` provides Node 24+, `pnpm`, and `gcx` (used in Exercises 2 to 4 to query Grafana).
  - `pnpm test` runs the full suite in-process with SQLite. No Cloudflare account is needed.
  - `pnpm dev` starts the local Worker (`http://localhost:1337`), Effect UI devtools, and a local `grafana/otel-lgtm` container named `workshop-telemetry` (Grafana at `http://localhost:3000`, OTLP/HTTP at `http://127.0.0.1:4318`).
- Address container questions up front.
  - The app and Exercise 1 run without containers, and the coding and unit-test steps of Exercises 3 and 4 do too. Exercises 2 to 4 use the local Grafana stack or a hosted OTLP backend for trace and metric inspection.
  - Podman users: Alchemy runs the binary directly without a shell, so `alias docker=podman` will not work. Set `DOCKER_BIN=podman` in your shell or `apps/workshop/.env`, install `podman-docker`, or symlink `docker` to `podman` on `PATH`.
  - No containers at all: set `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS` in `apps/workshop/.env` to export to a hosted OTLP backend (Grafana Cloud, Honeycomb, and New Relic all have free tiers).

→ At 14:15, advance to the welcome slide and kick off.
-->

---

```yaml
class: hero
```

<LogoStack state="still" class="welcome-mark" />
<div class="eyebrow">Effect Days 2026 · Livorno · Afternoon Workshop</div>
<h1>Agent-Ready <span class="brand">Effect</span></h1>
<p class="welcome-sub">Guardrails, telemetry, and durability by default.</p>
<div class="welcome-meta">
  <span class="tag brand">Max Brown</span>
  <span class="tag">14:15 – 17:30</span>
  <span class="tag">2h 45m</span>
</div>

<!--
- Welcome everyone back from lunch to the afternoon workshop: Agent-Ready Effect.
- Bridge from the morning session.
  - John De Goes's morning session covered architectural thinking and software quality principles in Effect.
  - This afternoon turns those ideas into automated guardrails, fast feedback loops, telemetry, and durability around one multi-step service.
- Set expectations on time: 14:15 to 17:30, 2h 45m of active time with a 30-minute break.

→ Quick intro before we walk through the schedule.
-->

---

<div class="eyebrow">Host · Afternoon Session</div>

# Max Brown

<div class="intro-grid">
  <div class="panel intro-bio">
    <div class="intro-role">Effect Core Maintainer</div>
    <div class="cause-box mono">
      <div class="cause-err">Fiber #42 failed with PostLunchError:</div>
      <div class="cause-frame">  at MaxBrown.liveDemo (livorno.ts:14:15)</div>
      <div class="cause-frame">  at CodingAgent.silenceCompiler (as-any.ts:1:1)</div>
      <div class="cause-root">Caused by: <span>InsufficientEspressoError</span></div>
    </div>
    <div class="intro-links">
      <span class="tag">
        <svg class="tag-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
        @maxwellbrown
      </span>
      <span class="tag">
        <svg class="tag-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
        </svg>
        IMax153
      </span>
    </div>
  </div>
  <div class="panel intro-card">
    <img class="intro-photo" src="/max-brown.jpg" alt="Max Brown" />
    <div class="mono">Effect Days · Livorno 2026</div>
  </div>
</div>

<p v-click class="intro-blurb">If a live demo breaks today, we're blaming it on Sebastian...</p>

<!--
- Quick intro: Max Brown, Effect core maintainer.
  - Handles are on screen (`@maxwellbrown` on X, `IMax153` on GitHub) if anyone wants to reach out after the workshop.
- Point at the `PostLunchError` / `InsufficientEspressoError` stack trace to warm up the room after lunch.
- [click] Blurb appears at the bottom: "If a live demo breaks today, we're blaming it on Sebastian..."
  - Deliver the line and let it land before moving on.

→ Here is how the afternoon breaks down.
-->

---

<div class="eyebrow">Workshop Day · Afternoon</div>

<div class="schedule-header">
  <h1>Afternoon Schedule</h1>
  <div class="schedule-meta">
    <span class="tag">14:15 – 17:30</span>
    <span class="tag brand">2h 45m</span>
  </div>
</div>

<div class="schedule">
  <div class="schedule-row schedule-head mono">
    <div>Time</div>
    <div>Length</div>
    <div>Session</div>
    <div>Description</div>
  </div>
  <div class="schedule-row session">
    <div class="schedule-time">14:15 – 15:45</div>
    <div class="schedule-duration"><span class="tag brand">1h 30m</span></div>
    <div class="schedule-title">Block 1</div>
    <div class="schedule-desc">Guardrails, testing &amp; telemetry</div>
  </div>
  <div class="schedule-row break">
    <div class="schedule-time">15:45 – 16:15</div>
    <div class="schedule-duration"><span class="tag">30m</span></div>
    <div class="schedule-title">Break</div>
    <div class="schedule-desc">Coffee and networking</div>
  </div>
  <div class="schedule-row session">
    <div class="schedule-time">16:15 – 17:30</div>
    <div class="schedule-duration"><span class="tag brand">1h 15m</span></div>
    <div class="schedule-title">Block 2</div>
    <div class="schedule-desc">Building durable systems by default</div>
  </div>
  <div class="schedule-row closing">
    <div class="schedule-time">17:30</div>
    <div class="schedule-duration"><span class="tag">Closing</span></div>
    <div class="schedule-title">Closing</div>
    <div class="schedule-desc">Wrap-up and Q&amp;A</div>
  </div>
</div>

<!--
- Two working blocks separated by a 30-minute coffee break, hard stop at 17:30.
- Block 1 (14:15 to 15:45, 90m): guardrails, testing, and telemetry.
  - 14:15 Lecture 1 (backpressure + 5m live demo), 14:30 Lecture 2 (service seams), 14:45 Exercise 1 (Timed Poll service and tests), 15:05 Lecture 3 (telemetry), 15:20 Exercise 2 (local telemetry debugging), 15:40 cliffhanger into break.
- Break (15:45 to 16:15, 30m): coffee and networking.
- Block 2 (16:15 to 17:30, 75m): building durable systems by default.
  - 16:15 Lecture 4 (`effect/workflow`), 16:30 Exercise 3 (durable Workflow migration), 16:50 Lecture 5 (`effect/cluster`), 17:00 Exercise 4 (durable runtime layer), 17:20 closing and Q&A.

→ What you will be able to do by 17:30.
-->

---

<div class="eyebrow">Afternoon Objectives</div>

# What You'll Learn

<div class="obj-list">
  <div class="obj-row">
    <div class="obj-num mono">01</div>
    <div class="obj-verb">Configure</div>
    <div class="obj-text">Keep coding agents on track with fast checks and focused context</div>
  </div>
  <div class="obj-row">
    <div class="obj-num mono">02</div>
    <div class="obj-verb">Design</div>
    <div class="obj-text">Design Effect services around clean interfaces rather than implementations</div>
  </div>
  <div class="obj-row">
    <div class="obj-num mono">03</div>
    <div class="obj-verb">Instrument</div>
    <div class="obj-text">Export Effect telemetry so agents can diagnose runtime defects</div>
  </div>
  <div class="obj-row">
    <div class="obj-num mono">04</div>
    <div class="obj-verb">Build</div>
    <div class="obj-text">Make a multi-step service durable with Effect workflows</div>
  </div>
</div>

<!--
- Four concrete skills, all built on one multi-step service (the Timed Poll) across the four exercises.
- 01 Configure: pair fast static checks (`pnpm check`) with focused, routed context (`AGENTS.md` and `.repos/`) so agents stay on track.
- 02 Design: build Effect services around clean interfaces (`Context.Service`), typed errors, and swappable `Layer`s for fast in-process tests without mocks.
- 03 Instrument: export local Effect spans, logs, and metrics so an agent can diagnose runtime defects that types and unit tests miss.
- 04 Build: turn the service into a durable `effect/workflow`, swap its in-memory engine for `effect/cluster` on persisted storage, and verify it through tests and traces.

→ Here is how each exercise works.
-->

---

<div class="eyebrow">Workshop Format</div>

# Anatomy of an Exercise

<div class="anat-timeline">
  <div class="anat-bracket"><div class="anat-bracket-line"><span><b>20 min</b> exercise</span></div></div>
  <div class="anat-bar">
    <div class="anat-seg lecture">lecture</div>
    <div class="anat-seg build">build · 15m</div>
    <div class="anat-seg debrief">debrief · 5m</div>
  </div>
</div>

<div class="anat-cols">
  <div class="anat-col">
    <div class="anat-step">before</div>
    <div class="anat-title">See the idea</div>
    <p>A short talk on a specific concept</p>
  </div>
  <div class="anat-build">
    <div class="anat-col">
      <div class="anat-step">build · with your agent</div>
      <div class="anat-title">Steer, don't type</div>
      <p>Guide your agent to a working solution</p>
    </div>
    <div class="anat-col">
      <div class="anat-step">build · with each other</div>
      <div class="anat-title">Talk it out</div>
      <p>Talk through your approach with a neighbor</p>
    </div>
  </div>
  <div class="anat-col">
    <div class="anat-step">debrief</div>
    <div class="anat-title">Share back</div>
    <p>Compare approaches as a group</p>
  </div>
</div>

<!--
- Every exercise follows the same 20-minute rhythm: short lecture first, 15 minutes to build, 5 minutes to debrief.
  - Each handout splits the 15-minute build into 10 minutes with your coding agent and 5 minutes comparing with a neighbor.
- Steer, do not type: let your coding agent write the code while you steer its plan, inspect types and tests, and catch drift.
- Talk it out: bounce ideas off your neighbor when you hit a snag or finish early.
- Each exercise has a starter branch (`exercise/1-timed-poll` through `exercise/4-cluster`) and a matching `-solution` branch if you get stuck or want to compare.

→ Before Lecture 1, let's join the live polling app you just cloned.
-->

---

<div class="eyebrow">Interactive · Live Polls</div>

# Join the Workshop App

<div class="poll-grid">
  <div class="poll-steps">
    <div class="panel poll-step">
      <div class="panel-head"><span>01</span> Scan to join</div>
      <p>Scan the QR code or type the URL to join in on live polls</p>
    </div>
    <div class="panel poll-step">
      <div class="panel-head"><span>02</span> Vote live</div>
      <p>Keep the tab open - each poll appears on your screen when I open it</p>
    </div>
    <div class="panel poll-step">
      <div class="panel-head"><span>03</span> Read the code</div>
      <p>The app you're voting in is the project you've just cloned</p>
    </div>
  </div>
  <div class="panel poll-qr-card">
    <div class="poll-qr-code">
      <JoinQr />
    </div>
    <span class="tag brand">Live audience polling</span>
  </div>
</div>

<!--
- Give the room 30 to 60 seconds to scan the QR code or open the URL.
- Ask everyone to keep the tab open: each Poll appears automatically when the deck lands on a Poll slide, and closes when you leave it.
- Point at step 03: the polling app they are voting in right now is the repo they just cloned.
  - Built with Effect on Cloudflare Workers and Durable Objects (with Durable Object SQLite) and Effect UI on the frontend.
  - If `<JoinQr />` shows a placeholder instead of a QR code, go back to Workshop Setup and make sure a valid Presenter Token is saved.

→ Let's test it with two quick warm-up polls.
-->

---

```yaml
class: live-poll-slide
```

<div class="live-poll-head">
  <div class="eyebrow">Example Poll - Multiple Choice</div>
  <LivePollStatus :poll="1" />
</div>

<div class="live-poll-frame">
  <LivePoll :poll="1" />
</div>

<!--
- Landing on this slide activates Poll 1 automatically; check that `<LivePollStatus>` switches to Live.
- Give the room 20 to 30 seconds to vote, then react briefly to the live bars.
  - Results stream over Server-Sent Events (`GET /api/live/polls/:pollId`).
  - Leaving this slide closes Poll 1 automatically so late votes stop.

→ Next warm-up poll: a word cloud.
-->

---

```yaml
class: live-poll-slide
```

<div class="live-poll-head">
  <div class="eyebrow">Example Poll - Word Cloud</div>
  <LivePollStatus :poll="2" />
</div>

<div class="live-poll-frame">
  <LivePoll :poll="2" />
</div>

<!--
- Arriving here closes Poll 1 and activates Poll 2.
- Give the room 20 to 30 seconds to submit words and call out a couple of themes as they grow.
- Leaving this slide closes Poll 2 and ends the warm-up.

→ Time for Block 1, Lecture 1.
-->

---

```yaml
class: hero
```

<div class="eyebrow">Block 1 · Lecture 1</div>
<h1><span class="brand">Backpressure</span><br>beats markdown</h1>
<p class="welcome-sub">Why agents drift, and what keeps them on track</p>
<div class="welcome-meta">
  <span class="tag brand">Lecture</span>
</div>

<!--
- Prose rules in markdown are suggestions; automated backpressure from tools is what keeps coding agents on track.
- We will walk through four problems every team hits with agents in an Effect codebase, and the concrete fix for each.
  - 1) Getting real patterns into context, 2) keeping context focused, 3) making the agent follow rules, 4) getting fast, precise feedback.
- Timing: about 10 minutes of slides, then a 5-minute live demo in this repo.

→ Start with Problem 1: how an agent learns your patterns.
-->

---

```yaml
class: hero problem
```

<div class="eyebrow">Problem 1 of 4</div>
<h1>How do you give an agent proper guidance?</h1>
<p class="welcome-sub">How do the golden patterns and examples get into its context window, early?</p>

<!--
- Every team using coding agents hits this first: you already have patterns you like, and the agent does not know them.
  - How you model errors, how you structure services and layers, and what a good test looks like.
- The goal is getting those golden patterns into the context window before the agent writes a line, not fixing them in code review.

→ Look at where an agent searches when it hits an API it has never seen.
-->

---

```yaml
clicks: 4
```

<div class="eyebrow">Vendored source</div>

# Golden patterns live in the source

<SourceTrace :step="$clicks" />

<!--
- Agents write decent modern Effect, but they still guess at the edges: brand-new APIs, lightly documented options, or internals.
- Point at the thinking trace on screen: real example from `effect` 4.2.0 (pinned in `pnpm-workspace.yaml`), which added `captureStackTrace: false` to `Effect.fn` so hot paths can skip call-site stack capture while keeping the span.
- [click] Docs card appears (`written for humans`): says what an API does, rarely how it fits into real code or tests.
- [click] Web fetch card appears (`isolated snippets`): fragmented, token-hungry, and often truncated before the surrounding structure.
- [click] `node_modules` card appears with the `SKIPPED` stamp: gitignored, so most agents skip it by default.
  - Most npm packages ship compiled JS only. Effect ships `src/` and agent guides, but still no test suite.
- [click] `.repos/effect` card appears (`the real repo`): vendor key dependencies into `.repos/` with `git subtree`, pinned to the installed version.
  - Walk the four stops on screen: `src/Effect.ts:15319` (signature and JSDoc), `src/Tracer.ts:294` (`TraceOptions`), `test/Effect.test.ts:5288` (test of this exact case), and `src/ai/Chat.ts:509` (internal usage).
  - Agents are good at reading code. They get the golden pattern straight from the pinned source before writing a line.
  - To update when bumping versions: `git subtree pull --prefix=.repos/effect https://github.com/Effect-TS/effect.git effect@<version> --squash` (see `docs/development/vendored-source.md`).

→ A whole repo is a lot of files. How does the agent know where to look?
-->

---

```yaml
class: hero problem
```

<div class="eyebrow">Problem 2 of 4</div>
<h1>How much context is too much?</h1>
<p class="welcome-sub">A whole repo won't fit, and most of it is noise for any one task</p>

<!--
- The Effect repo has thousands of files, and `.repos/` holds `alchemy-effect` too.
- Dump all of it into the prompt and the agent drowns in noise; leave it out and it goes back to guessing.
- You want the agent to pay for context only when the current task needs it.

→ The answer is progressive disclosure.
-->

---

```yaml
clicks: 5
```

<div class="eyebrow">Routed context</div>

# Progressive disclosure

<ContextSubway :step="$clicks" />

<!--
- `AGENTS.md` is the hub, kept short at 32 lines.
  - Four always-on rules, two commands (`pnpm check` and `pnpm test`), and a 10-row routing table.
  - `CLAUDE.md` is a symlink to `AGENTS.md` so every agent reads the same file.
  - It teaches nothing directly. Each row points to a doc, which points to the exact source files to open next.
- [click] Green line lights up (`Effect code`): `docs/agents/effect-guidance.md` -> `.repos/effect/LLMS.md` -> `packages/*`.
  - Sends the agent to `.repos/effect/LLMS.md` first, then `packages/effect/`, `packages/platform/`, `packages/sql/`, `packages/ui/`, and `ai-docs/`.
- [click] Purple line lights up (`Web app`): `docs/architecture/web-app.md` -> `90_ui: index · basics` -> `one chapter`.
  - Starts with this repo's web layout rules (which win on conflicts), then the three required Effect UI guides (`index.md`, `01_basics/LLMS.md`, `02_composition/LLMS.md`), then only the single chapter the change touches (data, state, forms, routing, testing, and so on).
- [click] Blue line lights up (`Infrastructure`): `effect-guidance.md#alchemy` -> `.repos/alchemy-effect` -> `examples/`.
  - Loaded only when editing `apps/workshop/alchemy.run.ts`, pointing straight to `.repos/alchemy-effect/packages/cloudflare/` and `examples/`.
- [click] Amber line lights up (`Running app`): `docs/agents/telemetry.md` -> `gcx` -> `effect-ui MCP`.
  - `docs/agents/telemetry.md` covers span naming and querying the local Grafana stack with `gcx`, used in Exercises 2 to 4.
  - The `effect-ui` MCP server (`http://127.0.0.1:4774/mcp`, started by `pnpm dev`) lets the agent read the running web app's message log.
- [click] Pink line lights up (`Before handing back`): `pnpm check` -> `pnpm test`.
  - Every route ends here: formatting, linting, and typechecking always, plus tests when behavior changes.
- Takeaway: the agent rides one line per task, never loads the whole map.

→ The agent has the patterns. Will it actually follow them?
-->

---

```yaml
class: hero problem
```

<div class="eyebrow">Problem 3 of 4</div>
<h1>Will the agent follow them?</h1>
<p class="welcome-sub">Patterns in context are still only suggestions</p>

<!--
- The agent now has real patterns in `.repos/` and a short map in `AGENTS.md` to find them.
- Knowing a pattern is not the same as following it.
  - When Effect's types push back and the user wants a fix now, agents reach for escape hatches like `as any` or `Effect.orDie`, or disable a check.

→ Here is how most teams try to stop that.
-->

---

```yaml
clicks: 1
```

<div class="eyebrow">How we keep agents on track</div>

# Rules are suggestions

<ColdOpen :step="$clicks" />

<!--
- Play it straight: when an agent breaks a convention, the usual reflex is adding another rule to `AGENTS.md`.
  - Then another, then ALL CAPS, then `IMPORTANT`, `CRITICAL`, and eventually "Please."
- Ask for a show of hands: whose rules file has the word `IMPORTANT` or `CRITICAL` in it?
- [click] The "Never use `as any`" line highlights red as it scrolls past and the agent's thinking panel appears.
  - The agent reads the rule straight out of its own context, weighs it against getting the task done, and writes `(order as any).customer.email` anyway.
  - Nothing in markdown can enforce a rule.

→ Instead of louder prose, give the agent something that can say no.
-->

---

```yaml
clicks: 4
```

<div class="eyebrow">The Effect Language Service</div>

# Precision backpressure

<LspLoop :step="$clicks" />

<!--
- Same agent, now with the Effect Language Service (`@effect/tsgo`) in its loop.
  - Wraps native TypeScript-Go (`tsgo`) and `tsrs` with over 150 Effect diagnostics, quick fixes, and 20 refactors.
  - Runs in your editor, inside `tsc`/`tsrs`, inside Oxlint (`pnpm lint`), and as a standalone CLI.
- Point at the initial edit on screen: the agent writes `Layer.mergeAll(DbLive, PaymentsLive)`. Plain TypeScript accepts it and compiles.
- [click] The `effecttsgo(layer-merge-all-with-dependencies)` diagnostic appears.
  - The Effect LSP tracks what every `Layer` requires and provides. It sees `PaymentsLive` needs `Db`, and `Layer.mergeAll` builds both in parallel so that dependency stays unsatisfied.
  - Generic linters cannot catch this because they do not inspect Effect's error and requirement channels.
  - Highlight the last sentence: the diagnostic names the exact fix (`Layer.provideMerge`).
- [click] The agent's thinking trace types out.
  - It reasons directly from the message instead of guessing or casting.
- [click] The original line strikes through and the agent rewrites it to `PaymentsLive.pipe(Layer.provideMerge(DbLive))`.
- [click] `pnpm check` runs and passes green (`fmt · lint · typecheck · no problems`).
- Bottom line: that is backpressure. The rule lives in the type checker, and the error message is the instruction.

→ Last problem: how fast does the agent find out it is wrong?
-->

---

```yaml
class: hero problem
```

<div class="eyebrow">Problem 4 of 4</div>
<h1>How fast does the agent find out it's wrong?</h1>
<p class="welcome-sub">And when it does, does it know what to change?</p>

<!--
- Checks only steer an agent if feedback arrives while the edit is still fresh in context.
- Speed alone is not enough: fast and vague makes the agent guess; precise and slow wastes turns waiting.
- You need both fast and precise in one command.

→ Here is what that loop looks like in this repo.
-->

---

```yaml
clicks: 3
```

<div class="eyebrow">Fast feedback</div>

# Tighten the loop

<FeedbackCycle :step="$clicks" />

<!--
- Walk around the four stations on the left: edit, run `effect-tsgo` via `pnpm check`, read the diagnostic, apply the fix it names.
- [click] The dot starts orbiting at real speed: about 4 seconds per `pnpm check` lap on this repo.
  - Each lap cycles through real rules from this repo (`floating-effect`, `layer-merge-all-with-dependencies`, `catch-unfailable-effect`, `leaking-requirements`, `outdated-api`, `try-catch-in-effect-gen`).
- [click] The **Fast** card appears: why a full check takes seconds.
  - Native compiler: runs on TypeScript-Go (`tsgo`) or `tsrs` (this repo uses `effect-tsgo tsrs --build` for `pnpm typecheck`).
  - Effect rules can run inside `effect-tsgo tsc` in one pass, or inside `effect-tsgo oxlint --type-aware` (our `pnpm lint`).
  - `.github/workflows/check.yml` runs the same `pnpm fmt`, `pnpm lint`, `pnpm typecheck`, and `pnpm test` commands in CI, so CI speeds up too.
- [click] The **Precise** card appears: why each failure tells the agent what to change.
  - 155 type-aware Effect diagnostics in `@effect/tsgo` 0.74.1 that read the error and requirement channels of every Effect.
  - Quick fixes and 20 refactors in the editor.
  - Dedicated diagnostics CLI supports `--format json` for agents and tools, or `--format github-actions` for inline PR annotations.
- Layered model takeaway: push everything a machine can check down into types, LSP, lint, and fast tests; save prose rules for judgment calls.

→ Enough slides. Let's see the backpressure live in this repo.
-->

---

```yaml
class: hero
```

<div class="eyebrow">Block 1 · Live demo</div>
<h1>Show me the<br><span class="brand">backpressure</span></h1>
<p class="welcome-sub">The same repo you just cloned, with the guardrails switched on</p>
<div class="welcome-meta">
  <span class="tag brand">Demo</span>
</div>

<!--
BEFORE THE SESSION
- Run `pnpm install` so tools are warm, open the editor at the repo root with a terminal beside it, and stay on `main` until step 2.

1. TOUR: what is in the repo (about 1m 30s, on `main`)
- Open `AGENTS.md`: 32 lines, short and routed.
  - Point at the Effect guidance row: sends agents to `docs/agents/effect-guidance.md`, which points to `.repos/effect/LLMS.md` and `.repos/effect/` for core Effect and lists which `ai-docs/src/90_ui/` chapter to read per UI topic.
- Show `.repos/`: `effect` (4.2.0) and `alchemy-effect` (2.0.0-beta.87) via `git subtree`, pinned to `pnpm-workspace.yaml`.
  - Open `.repos/effect/LLMS.md`. Read-only reference, never edited or imported.
- Open `tsconfig.base.json`: `@effect/language-service` plugin block.
  - `"diagnostics": false` disables Effect diagnostics in `pnpm typecheck` and leaves Effect rules to `pnpm lint`.
  - `"effectFn": ["inferred-span", "untraced"]` sets which fix variants `effectFnOpportunity` suggests (the default `["span"]` only matches code already calling `Effect.withSpan`).
  - `unstableApiUsage` and `experimentalApiUsage` are set to `"off"` on purpose.
- Open `.oxlintrc.json`: line 3 extends `./node_modules/@effect/tsgo/oxlint-presets/strict.json` (100 `effecttsgo/*` rules).
  - Lines 13 to 15 disable `unstable-api-usage` and `experimental-api-usage` with a comment explaining why, and the `**/test/**` override on lines 78 to 82 disables `strict-effect-provide` because each test is an entry point.
- Open `package.json` and `.github/workflows/check.yml`.
  - `pnpm check` runs `pnpm fmt && pnpm lint && pnpm typecheck` (`dprint check`, `effect-tsgo oxlint --type-aware`, `effect-tsgo tsrs --build`).
  - CI runs the exact same commands across its `static`, `types`, and `test` jobs.

2. THE BUGGY EDIT (30s)
- Switch to the demo branch and show the diff.
  - `git switch demo/lsp-bugs`
  - Open `apps/workshop/src/server/PresenterTokens.ts` and run `git diff HEAD~1`.
- Frame the service before reading the bugs.
  > "PresenterTokens is a real service in this app: it issues, lists, revokes, and verifies the 24-hour tokens a Slidev deck uses to drive live Polls. Here is what an agent edit to it could look like."
- Walk the five numbered bugs (`// Bug 1:` through `// Bug 5:`):
  1. `hash`: plain function returning `Effect.gen`, so it gets no span.
  2. `create`: wraps INSERT in `try`/`catch` inside a generator, which never sees an Effect failure.
  3. `create` catch block: calls `Effect.runPromise` inside a service, starting a second runtime outside the request span and logger.
  4. `list`: flattens the typed SQL error into a global `Error`.
  5. `revoke` (line 111): missing `yield*`, so the UPDATE never runs and revoked tokens keep working (a security bug that compiles).

3. PLAIN TYPESCRIPT SAYS YES (30s)
- Run `pnpm typecheck`: passes green, every line is valid TypeScript.
  > "This is what the agent sees without the Effect rules."

4. EFFECT SAYS NO (1m)
- Run `pnpm lint`: 7 `effecttsgo(...)` errors, all in `PresenterTokens.ts` (one or more per bug).
  - Read `floating-effect` (line 111) out loud: the revoke UPDATE never runs.
  - Read `global-error-in-effect-failure`: tells the agent to use a tagged error instead of global `Error`.
- Aside: `pnpm test` also catches bug 5 (3 failures: two in `PresenterTokens.test.ts` and one in `Telemetry.test.ts`).
  - Lint caught it first in seconds and named the exact line. Catch bugs at the cheapest layer.

5. SWITCH IT OFF, SWITCH IT ON (1m)
- Comment out `"extends"` in `.oxlintrc.json` and run `pnpm lint`: clean.
  - Same file, same five bugs, nothing stops the agent.
- Uncomment `"extends"` and run `pnpm lint`: 7 errors are back.
  > "One line of config is the difference between a rule in markdown and a rule that says no."
- Alternate switch: set `"diagnostics": true` in `tsconfig.base.json` and run `pnpm typecheck`.
  - Typecheck now fails with the same 7 Effect rules on `PresenterTokens.ts` as TypeScript diagnostics (1 error, 1 warning, 5 suggestions, plus 3 unused-directive warnings in `Worker.ts` and `WorkshopObject.ts`). Leaving `"diagnostics": false` keeps Effect rules in `pnpm lint` instead of running them twice in `pnpm check`.

6. ONE ENGINE, MANY OUTPUTS (30s)
- With `"diagnostics": true` still set, run the diagnostics CLI in three formats:
  - `pnpm exec effect-tsgo diagnostics --file $PWD/apps/workshop/src/server/PresenterTokens.ts --format pretty` (humans: code frames and severities)
  - Same with `--format json` (agents and tools: rule name, code, exact span)
  - Same with `--format github-actions` (inline PR annotations)
- Note the severity split: 1 error, 1 warning, and 5 messages here, versus 7 errors under the strict Oxlint preset.
- Tuning aside: pass `--lspconfig '{"diagnostics":true}'` to replace repo config with defaults and show the 9 `unstableApiUsage` warnings this repo turns off on purpose (1 error, 10 warnings, 4 messages, since `effectFn` also reverts to `["span"]`).
- Revert config edits: `git checkout .oxlintrc.json tsconfig.base.json`.

7. OPTIONAL: HAND IT TO THE AGENT (if time permits)
- Prompt: `"Run pnpm check and fix what it reports."`
  - The agent reads the diagnostics, applies the named fixes, and re-runs until green.
  - Do not wait on it: leave it running and move on.

AFTERWARDS
- Run `git checkout .` then `git switch main`.
- Never merge `demo/lsp-bugs`.

→ What does code built for this environment look like? Next: Block 1, Lecture 2, Design the seams.
-->

---

```yaml
class: hero
```

<div class="eyebrow">Block 1 · Lecture 2</div>
<h1>Design the <span class="brand">seams</span></h1>
<p class="welcome-sub">Services an agent can test, trace and swap, without mocks</p>
<div class="welcome-meta">
  <span class="tag brand">Lecture</span>
</div>

<!--
- Lecture 1 built the environment around the code. Lecture 2 shapes the code itself.
  - Timing: 15 minutes, 14:30 to 14:45, setting up Exercise 1 right after.
  - Lecture 1 gave the agent `.repos/`, routed `AGENTS.md` docs, strict lint rules, and `pnpm check`. Now we structure services so the type checker, tests, and agent can work with them directly.
- Define a seam: a place where you can change behavior without editing code in that spot.
  - Michael Feathers's term from *Working Effectively with Legacy Code*.
- In Effect, every seam shows up in one type: `Effect<A, E, R>`.
  - `A` is what the operation returns on success.
  - `E` is the union of typed errors a caller can handle.
  - `R` is the services it needs to run.
- Anything in that type is checked by the compiler, swappable in tests, and visible in traces.
  - No mock libraries, no monkey-patching imports.

→ Start with how this app opens and closes a Poll today, before we design the new service.
-->

---

```yaml
clicks: 2
```

<div class="eyebrow">Where we start</div>

# The current architecture

<ManualPollSequence :step="$clicks" />

<!--
- This is how a Poll opens and closes right now in the app you just voted in.
- Walk the activate flow on screen from left to right: browser, Worker, Durable Object, `WorkshopRoom`.
  - A Facilitator clicks Activate, and the browser sends `POST /api/facilitator/polls/:pollId/activate`, shortened to `POST /polls/7/activate` on the diagram.
  - The Worker in `apps/workshop/src/server/Worker.ts` holds no state. Its `ApiLayer` handler calls `WorkshopRoom.activatePoll`, and `apps/workshop/src/server/WorkshopObjectClient.ts` forwards the call over Durable Object RPC to the single `WorkshopObject` instance.
  - Inside `apps/workshop/src/server/WorkshopObject.ts`, `WorkshopRoomLayer` runs the SQLite write and notifies live subscribers.
- Point out the seam already working here: one `WorkshopRoom` interface, two implementations.
  - The Worker gets an RPC proxy layer. The Durable Object gets the real SQLite implementation. The API handlers in `apps/workshop/src/server/Api.ts` never know which one they call.
- [click] Three notes appear in the middle: the room votes while nothing in the app is waiting.
  - Once `activatePoll` returns, no timer or background fiber is watching Poll 7.
- [click] Someone has to remember to close the Poll, sending `POST /polls/7/close` down the same path.
  - Same `/api/facilitator/polls/:pollId/close` route, same RPC hop, same `WorkshopRoom.closePoll` method.

→ Let's hand that waiting and closing job to a service.
-->

---

```yaml
clicks: 5
```

<div class="eyebrow">What we're building</div>

# The Timed Poll

<TimedPollSequence :step="$clicks" />

<!--
- Introduce the Timed Poll: a Facilitator starts a Poll with a time limit, and the service runs every step that follows.
  - This single multi-step service runs through all four exercises this afternoon.
- Orient the room on the five lanes before clicking.
  - `WorkshopObject` is the Durable Object hosting app state. It calls `run(pollId, "60 seconds")` on `PollTimer`.
  - Dashed lanes are the two new services for Exercise 1: `PollTimer` and `ResultsSink`.
  - Solid lanes already exist: `WorkshopRoom` in this app and `Clock` built into Effect.
- [click] `PollTimer` calls `WorkshopRoom.activatePoll` to open the Poll.
  - `WorkshopRoom` already handles every Poll state transition and SQLite write in the app.
- [click] `PollTimer` calls `sleep("60 seconds")` on `Clock`, and the `60s pass` wait bar appears.
  - Because `Effect.sleep` uses Effect's `Clock` service, tests swap it for `TestClock` and skip those 60 seconds in milliseconds.
- [click] Time is up. `PollTimer` calls `WorkshopRoom.closePoll` and `WorkshopRoom.getResults`.
  - Three of the five steps reuse existing `WorkshopRoom` methods, leaving Exercise 1 time for new service wiring and tests.
- [click] `PollTimer` calls `ResultsSink.deliver(snapshot)`, crossing into the `outside the app` zone.
  - `ResultsSink` is the only call that leaves the app, whether it logs results, posts to a webhook, or archives them. `PollTimer` retries this call on failure.
- [click] `PollTimer` returns `ResultsSnapshot` back to `WorkshopObject`.
- Four services: `PollTimer`, `WorkshopRoom`, `Clock`, and `ResultsSink`. Four swappable seams, all in the types.

→ Where do you start building this? Not with the implementation. Start with the contract.
-->

---

```yaml
class: code code-lg
```

<div class="eyebrow">The Contract</div>

# Code to an interface

````md magic-move
```ts
export interface PollTimerShape {
  readonly run: (input: {
    readonly pollId: PollId
    readonly duration: Duration.Input
  }) => Effect.Effect<
    ResultsSnapshot,
    PollNotFound | ResultsDeliveryFailed
  >
}

export class PollTimer extends Context.Service<
  PollTimer,
  PollTimerShape
>()("workshop/PollTimer") {}
```

```ts
export interface ResultsSinkShape {
  readonly deliver: (
    snapshot: ResultsSnapshot
  ) => Effect.Effect<void, ResultsDeliveryFailed>
}

export class ResultsSink extends Context.Service<
  ResultsSink,
  ResultsSinkShape
>()("workshop/ResultsSink") {}
```
````

<!--
- Write the interface first. It is the contract shared by callers, tests, and your coding agent.
  - Both contracts shown here already exist on the `exercise/1-timed-poll` starter branch in `apps/workshop/src/server/PollTimer.ts` and `apps/workshop/src/server/ResultsSink.ts`.
- Read `PollTimerShape`, a plain TypeScript interface with one method, `run`.
  - Takes `{ pollId: PollId, duration: Duration.Input }`. Says what the service does, nothing about SQL, timers, or HTTP.
- Walk through the return type `Effect<A, E, R>`:
  - `A` is `ResultsSnapshot` from `packages/domain/src/Polling.ts`.
  - `E` is `PollNotFound | ResultsDeliveryFailed`, two tagged errors a caller can act on.
  - `PollNotFound` lives in `packages/domain/src/Polling.ts`, a `Schema.TaggedError` with `message: Schema.String` and `httpApiStatus: 404`.
  - `ResultsDeliveryFailed` lives in `apps/workshop/src/server/ResultsSink.ts`, a `Schema.TaggedError` with `pollId: Schema.Int` and `cause: Schema.Defect()`.
  - `SqlError` stays out of `E`. A broken SQLite database is a defect, not something a caller recovers from, so repositories convert it with `Effect.orDie`.
  - `R` is omitted, meaning `never`. Callers never inherit implementation dependencies like `WorkshopRoom` or `ResultsSink`.
- The Effect linter enforces this with `effecttsgo/leaking-requirements`, named `leakingRequirements` in the LSP.
  - Enabled as an error in `.oxlintrc.json` via `@effect/tsgo/oxlint-presets/strict.json`.
  - Fires when two or more methods on a service require the same dependency: `"Methods of this Service require <Dep> from every caller... Resolve these dependencies at Layer creation..."`
  - Catch to watch for: a single-method service like `PollTimer` slips past `leakingRequirements`, so keeping `run`'s `R` at `never` is on you.
- Point at `class PollTimer extends Context.Service` below the interface.
  - Binds `PollTimerShape` to the unique key `"workshop/PollTimer"`. Code asks for it with `yield* PollTimer`, and layers supply the implementation.
  - Naming `PollTimerShape` separately lets production and test layers implement the same type cleanly.
- [click] Code switches to `ResultsSinkShape` and `ResultsSink` with key `"workshop/ResultsSink"`.
  - One method: `deliver(snapshot: ResultsSnapshot) => Effect.Effect<void, ResultsDeliveryFailed>`.
  - Same `Context.Service` pattern. Because this is the only side effect leaving the app, it is the seam tests swap out.

→ Once the contract exists, you can write callers against it before any implementation exists.
-->

---

```yaml
class: code code-lg
```

<div class="eyebrow">The Contract</div>

# Use it before it exists

````md magic-move
```ts {all|4}
// A Facilitator endpoint: there's no PollTimer implementation yet
const startTimedPoll = Effect.fn("startTimedPoll")(
  function*(pollId: PollId) {
    const timer = yield* PollTimer
    return yield* timer.run({ pollId, duration: "60 seconds" })
  }
)
```

```ts
// A Facilitator endpoint: there's no PollTimer implementation yet
const startTimedPoll = Effect.fn("startTimedPoll")(
  function*(pollId: PollId) {
    const timer = yield* PollTimer
    return yield* timer.run({ pollId, duration: "60 seconds" })
  }
)

// (pollId: PollId) => Effect<
//   ResultsSnapshot,
//   PollNotFound | ResultsDeliveryFailed,
//   PollTimer
// >
```

```ts
// A Facilitator endpoint: there's no PollTimer implementation yet
const startTimedPoll = Effect.fn("startTimedPoll")(
  function*(pollId: PollId) {
    const timer = yield* PollTimer
    return yield* timer.run({ pollId, duration: "60 seconds" })
  }
)

Effect.runPromise(startTimedPoll(pollId))
// ✕ Type 'PollTimer' is not assignable to type 'never'.
```
````

<!--
- Here is a Facilitator handler calling `PollTimer` before `PollTimer.layer` exists anywhere in the repo.
  - Illustrative example. Exercise 1 leaves adding an HTTP endpoint as a stretch goal, and Exercise 2 adds `POST /api/facilitator/polls/:pollId/timer`.
- [click] Line 4 highlights: `const timer = yield* PollTimer`.
  - Ask for the service by its tag and call `timer.run({ pollId, duration: "60 seconds" })`.
  - This compiles and passes `pnpm check` against the interface alone.
- [click] The inferred return type appears below the function.
  - `A` (`ResultsSnapshot`) and `E` (`PollNotFound | ResultsDeliveryFailed`) come straight from `PollTimerShape.run`.
  - `R` becomes `PollTimer`. Effect carries the requirement up the call stack automatically.
- [click] `Effect.runPromise(startTimedPoll(pollId))` appears with a TypeScript error: `Type 'PollTimer' is not assignable to type 'never'.`
  - `Effect.runPromise` requires `R = never`, so forgetting to provide a layer fails at compile time instead of at runtime.
  - You only need an implementation at the edge, like app startup in `Worker.ts` or `WorkshopObject.ts`, or test setup in `PollTimer.test.ts`.
- The interface is the unit of work.
  - One person or agent writes the endpoint, another builds the layer, and tests wire their own fake. All three meet at `PollTimer`.

→ If callers never see `PollTimer`'s dependencies, where do those dependencies go? Into the layer.
-->

---

```yaml
class: code code-lg
```

<div class="eyebrow">Requirements</div>

# Requirements belong to the layer

````md magic-move
```ts {all|6}
// ✕ Every caller of register must provide Users and Mailer
class Signup extends Context.Service<Signup, {
  readonly register: (email: string) => Effect.Effect<
    User,
    EmailTaken,
    Users | Mailer
  >
}>()("app/Signup") {}
```

```ts {3-6|8-13}
// ✓ The method asks for nothing
class Signup extends Context.Service<Signup, {
  readonly register: (email: string) => Effect.Effect<
    User,
    EmailTaken
  >
}>()("app/Signup") {}

// The layer constructor resolves them, once
const make = Effect.gen(function*() {
  const users = yield* Users
  const mailer = yield* Mailer
  return Signup.of({ register }) // register closes over both
})
```

```ts {8-10}
// The layer constructor resolves them, once
const make = Effect.gen(function*() {
  const users = yield* Users
  const mailer = yield* Mailer
  return Signup.of({ register }) // register closes over both
})

const SignupLayer = Layer.effect(Signup, make)
// Layer<Signup, never, Users | Mailer>
//                      ^ the requirement lives here now
```
````

<!--
- Walk through a small generic `Signup` example so the mechanics stay clear without app noise.
  - `Signup.register` needs two other services: `Users` and `Mailer`.
- [click] Line 6 highlights `Users | Mailer` in `register`'s `R` channel.
  - Putting them on the method forces every caller of `Signup.register` to provide `Users` and `Mailer`.
  - Adding a third dependency later breaks every caller's type signature.
- [click] Code switches to the clean interface and highlights `register` on lines 3 to 6, with `R` removed.
  - `register` now returns `Effect.Effect<User, EmailTaken>`. Callers see only what it returns and how it fails.
- [click] Lines 8 to 13 highlight `make`, the layer constructor.
  - `make` yields `Users` and `Mailer` once when the layer builds, and `register` closes over both values before returning `Signup.of({ register })`.
- [click] `Layer.effect(Signup, make)` appears at the bottom with type `Layer<Signup, never, Users | Mailer>`.
  - The requirements moved from the method's `R` to the layer's third type parameter, `RIn`.
  - App assembly wires `Users` and `Mailer` once when building `SignupLayer`. Every caller in the codebase only asks for `Signup`.
- Tie this straight to Exercise 1: `PollTimer` has the exact same shape.
  - `PollTimer.make` resolves `WorkshopRoom` and `ResultsSink` once, `run` closes over them, and `PollTimer.layer` has type `Layer.Layer<PollTimer, never, WorkshopRoom | ResultsSink>`.
  - The `PollTimerShape` interface on the starter branch stays unchanged.

→ Once requirements live in layers instead of method signatures, tests can swap the edges cleanly.
-->

---

```yaml
clicks: 1
class: code
```

<div class="eyebrow">Testing</div>

# Swap the seams

<LayerSwapPlugs :step="$clicks" />

<!--
- Picture the app as a box with real business logic on top and one socket per external edge below.
  - Inside the top half: `ApiLayer`, `LiveUpdates`, `PresenterTokens`, and `WorkshopRoom`. None of them know where they run.
  - Plugged into the left side in production:
    - `SqlClient`: Durable Object SQLite via `@effect/sql-sqlite-do` in `apps/workshop/src/server/WorkshopObject.ts`.
    - `FacilitatorIdentity`: Cloudflare Access JWT verification via `CloudflareAccessIdentityLayer` in `apps/workshop/src/server/FacilitatorIdentity.ts`.
    - `WorkshopConfig`: deployed secrets `JOIN_CODE` and `PARTICIPANT_COOKIE_KEY` via `Config.Redacted` in `apps/workshop/src/server/WorkshopConfig.ts`.
- [click] Production cables unplug and test cables plug into the same three sockets: `SqlClient`, `FacilitatorIdentity`, and `WorkshopConfig`.
  - `SqlClient`: in-memory Node SQLite via `SqliteClient.layer({ filename: ":memory:" })` from `@effect/sql-sqlite-node`.
  - `FacilitatorIdentity`: `StandInIdentityLayer`, which trusts a plain request header.
  - `WorkshopConfig`: `TestConfigLayer` with fixed test secrets.
  - Nothing inside the box changes.
- This diagram matches `apps/workshop/test/TestApp.ts` directly.
  - `TestApp.makeApp` wires `ApiLayer`, `LiveUpdatesLayer`, `PresenterTokensLayer`, and `WorkshopRoomLayer` into `HttpRouter.toWebHandler`, then calls routes through typed `HttpApiClient` clients in-process.
  - No HTTP server, no network, no Cloudflare `workerd` runtime.
- Why this beats mocks: the entire middle runs for real in every test.
  - Real route handlers, real auth middleware, real SQLite migrations, and real SQL queries inside `WorkshopRoom`.
  - A bug in `activatePoll` fails a test instead of passing a stubbed `expect(activatePoll).toHaveBeenCalled()`.
- In Exercise 1, `ResultsSink` is your swapped edge.
  - `apps/workshop/test/PollTimer.test.ts` plugs in `RecordingResultsSink` for `ResultsSink` and keeps `WorkshopRoomLayer` real over in-memory SQLite.

→ That handles storage, auth, and config. One edge left: time.
-->

---

```yaml
clicks: 2
class: code
```

<div class="eyebrow">Swap the seams · time</div>

# Simulating time with TestClock

<TestClockScrubber :step="$clicks" />

<!--
- Time is a service in Effect, which makes time a swappable seam too.
  - `apps/workshop/src/server/PresenterTokens.ts` sets `PRESENTER_TOKEN_LIFETIME` to 24 hours and reads `Clock.currentTimeMillis` in `create` and `verify`, never `Date.now()`.
  - Under `@effect/vitest`'s `it.effect`, Effect replaces the live `Clock` with `TestClock`. Virtual time starts at `00:00:00` and stays frozen until the test moves it.
- Read the visual like a video scrubber over a Presenter Token's 24-hour life.
  - At `00:00`, `createPresenterToken()` returns `200 OK` and the playhead sits at the start of the green 24-hour bar.
  - Based on the real test `"a Presenter Token stops working 24 hours after it was created"` in `apps/workshop/test/PresenterTokens.test.ts`. The visual writes the durations as strings; the test calls `Duration.hours(23)` and `Duration.hours(1)`.
- [click] `adjust("23 hours")` lights up and the playhead jumps to `23:00:00`. `activatePoll(7)` returns `200 OK` after 2 ms of real time.
- [click] `adjust("1 hour")` pushes the playhead to `24:00:00` in the red `expired` zone. `closePoll(7)` fails with `401 Unauthorized` after 3 ms of real time.
  - Zero real waiting, zero `setTimeout` flakiness.
- Exercise 1 uses the exact same `Clock` seam for the Timed Poll.
  - `Effect.sleep(input.duration)` reads `Clock`, so `TestClock.adjust` lets you check the Poll at 59 seconds, still active, and at 60 seconds, closed, in milliseconds.
  - One catch to watch for: `PresenterTokens` only reads the current time, whereas `PollTimer.run` sleeps. If a test yields `timer.run(...)` directly, the test fiber goes to sleep and never reaches `TestClock.adjust`. Fork `timer.run(...)` with `Effect.forkChild` first, adjust the clock, then `Fiber.join`.

→ You have contracts, layers, swapped edges, and `TestClock`. Your turn to build the Timed Poll.
-->

---

```yaml
class: hero
```

<div class="eyebrow">Block 1 · Exercise 1</div>
<h1>Build the <span class="brand">Timed Poll</span></h1>
<p class="welcome-sub">Put contracts, layers and TestClock to work on a real service</p>
<div class="welcome-meta">
  <span class="tag brand">Exercise</span>
</div>

<!--
- Three required steps in order, plus a design-only bonus. Step 1 is the minimum target.
  - Step 1: implement `PollTimer.layer` in `apps/workshop/src/server/PollTimer.ts`, resolving `WorkshopRoom` and `ResultsSink` in the layer constructor so `run` keeps `R = never`.
  - Step 2: add `ResultsSink.layerLogger` in `apps/workshop/src/server/ResultsSink.ts`, a second implementation of `ResultsSink` that logs results through `Effect.log`.
  - Step 3: fill in five `it.todo` tests in `apps/workshop/test/PollTimer.test.ts` using `RecordingResultsSink` and `TestClock`.
  - Step 4, bonus design only: work through four design questions for `ResultsSink.layerWebHook` at the bottom of `apps/workshop/src/server/ResultsSink.ts`.
- Starter branch `exercise/1-timed-poll` starts broken on purpose until Step 1 exports `PollTimer.layer`.
  - Ships `PollTimerShape` and `PollTimer`, `ResultsDeliveryFailed` and `ResultsSink`, `RecordingResultsSink`, and `PollTimer.test.ts` with one failing test and five `it.todo` tests.
  - No containers, Cloudflare account, or network access needed. Everything runs in-process on Node SQLite.
- Timing: 20 minutes total, 14:45 to 15:05.
  - 10 minutes to build with your agent, 5 minutes to compare with neighbours, 5 minutes to discuss as a room.
  - Steer your agent instead of typing by hand. Point it at `AGENTS.md` and `docs/workshops/afternoon/exercises/1-timed-poll.md`, then let `pnpm check` and the tests push back.
  - If running late: skip Step 4, and if most of the room has not finished Step 3 by minute 10, walk through `git diff exercise/1-timed-poll origin/exercise/1-timed-poll-solution` from the podium before Discussion.

→ Here is where to start.
-->

---

```yaml
class: code
```

<div class="eyebrow">Exercise 1</div>

# Instructions

<div class="ex-start">
<ol class="ex-steps">
  <li>
    <b>Implement <code>PollTimer.layer</code></b>
    <span class="mono">src/server/PollTimer.ts</span>
  </li>
  <li>
    <b>Add <code>ResultsSink.layerLogger</code></b>
    <span class="mono">src/server/ResultsSink.ts</span>
  </li>
  <li>
    <b>Write the five <code>it.todo</code> tests</b>
    <span class="mono">test/PollTimer.test.ts</span>
  </li>
  <li>
    <b><em class="bonus-tag">Bonus</em> Design <code>ResultsSink.layerWebHook</code></b>
    <span class="mono">src/server/ResultsSink.ts</span>
  </li>
</ol>
<div class="ex-term">

```bash
git switch exercise/1-timed-poll
```

<div class="ex-given">
  <p>Everything else is in the handout:</p>
  <ul>
    <li><code>docs/workshops/afternoon/exercises/1-timed-poll.md</code></li>
    <li>What's already there, what "done" means for each step, and hints</li>
    <li>Point your agent at it, along with <code>AGENTS.md</code></li>
  </ul>
  <div class="ex-timing">
    <div><b>10 min</b>build with your agent</div>
    <div><b>5 min</b>compare with your neighbours</div>
    <div><b>5 min</b>discuss as a room</div>
  </div>
</div>
</div>
</div>

<!--
- Start on `exercise/1-timed-poll` and run the checks from the repo root.
  - Commands: `git switch exercise/1-timed-poll`, `pnpm check`, `pnpm --filter @workshop/app test PollTimer`.
  - The slide shortens paths to `src/server/...` and `test/...`. Full paths live under `apps/workshop/`.
  - Expected baseline on a clean checkout, broken on purpose because `apps/workshop/test/PollTimer.test.ts` imports `PollTimer.layer` before it exists:
    - `pnpm check` runs `pnpm fmt`, `pnpm lint`, and `pnpm typecheck` in order, stopping at `pnpm lint` with two errors in `PollTimer.test.ts`: `"layer" not found in imported namespace` and `any-unknown-in-error-context`.
    - `pnpm typecheck` fails with one error: property `layer` does not exist on `PollTimer.ts`.
    - `pnpm --filter @workshop/app test PollTimer` reports `1 failed, 5 todo`. Every other test file passes.
- Step 1: implement `PollTimer.layer` in `apps/workshop/src/server/PollTimer.ts`.
  - Reference solution on `exercise/1-timed-poll-solution`, inspect with `git diff exercise/1-timed-poll origin/exercise/1-timed-poll-solution`:
    - Export `make` with `Effect.gen`, yielding `WorkshopRoom` and `ResultsSink` once so `run` closes over both and keeps `R = never`.
    - Wrap `run` in `Effect.fn("PollTimer.run")`: call `room.activatePoll(input.pollId)`, `Effect.sleep(input.duration)`, `room.closePoll(input.pollId)`, `const snapshot = yield* room.getResults(input.pollId)`, and `sink.deliver(snapshot).pipe(Effect.retry({ schedule: Schedule.exponential("1 second"), times: 3 }))`, then return `snapshot`.
    - Note: the reference solution also calls `yield* Effect.annotateCurrentSpan(Telemetry.Attr.pollId, input.pollId)` at the top of `run`. That is optional in Exercise 1 and required in Exercise 2.
    - Export `export const layer = Layer.effect(PollTimer, make)`, with type `Layer.Layer<PollTimer, never, WorkshopRoom | ResultsSink>`.
    - Good in-repo examples to point an agent at: `make` and `Layer.effect` in `apps/workshop/src/server/PresenterTokens.ts` or `apps/workshop/src/server/RoomChanges.ts`.
  - Done looks like on screen: `pnpm check` passes and `pnpm --filter @workshop/app test PollTimer` reports `1 passed, 5 todo`. The starter test checks that the Poll is `"active"` at 59 seconds and `"closed"` at 60 seconds.
- Step 2: add `ResultsSink.layerLogger` in `apps/workshop/src/server/ResultsSink.ts`.
  - Reference solution: `Layer.succeed(ResultsSink, ResultsSink.of({ deliver: Effect.fn("ResultsSink.deliver")(function*(snapshot) { ... }) }))`, matching `StandInIdentityLayer` in `apps/workshop/src/server/FacilitatorIdentity.ts`.
  - Formats `snapshot.options` with `option.count ?? 0`, because `OptionResult.count` in `packages/domain/src/Polling.ts` uses `Schema.optionalKey(Schema.Int)`, and logs one line via `Effect.log`: `` `Poll ${snapshot.pollId} "${snapshot.question}": ${counts} (total ${snapshot.total})` ``.
  - Why `Effect.log` instead of `console.log`: routes to configured Loggers, sending output to the console by default and to local telemetry under `pnpm dev`. Its error type is `never`, which satisfies `Effect.Effect<void, ResultsDeliveryFailed>`.
  - Done looks like on screen: `pnpm check` passes, `layerLogger` has type `Layer.Layer<ResultsSink>`, and `deliver` uses `Effect.fn("ResultsSink.deliver")` and `Effect.log`.
- Step 3: write the five `it.todo` tests in `apps/workshop/test/PollTimer.test.ts`.
  - Starter already provides `TestLayer(options?: { readonly failFirst: number })` with real `PollTimer.layer`, real `WorkshopRoomLayer` over `:memory:` SQLite, `RecordingResultsSink`, fixed `WorkshopConfig`, and `addPoll`.
  - Reference solution replaces all five `it.todo` placeholders with `it.effect`:
    - Final results delivered on close: fork `timer.run` with `Effect.forkChild`, call `TestClock.adjust("60 seconds")`, `Fiber.join`, and assert `Ref.get(delivered)` equals `[snapshot]`.
    - Nothing delivered before time limit: `Effect.forkChild`, `TestClock.adjust("59 seconds")`, assert `(yield* Ref.get(delivered)).length` is `0`.
    - Missing Poll fails with `PollNotFound`: `timer.run({ pollId: PollId.make(999), duration: "60 seconds" }).pipe(Effect.flip)`. No fork needed because `activatePoll` fails before sleeping. Assert `error._tag === "PollNotFound"`.
    - Retries a sink failing twice and delivers once: `TestLayer({ failFirst: 2 })`, `Effect.forkChild`, `TestClock.adjust("2 minutes")` to clear the 60 s wait plus `1 s + 2 s` backoff, `Fiber.join`, assert `delivered.length === 1`.
    - Permanent failure fails with `ResultsDeliveryFailed`: `TestLayer({ failFirst: 100 })`, `Effect.forkChild`, `TestClock.adjust("10 minutes")` to clear the 60 s wait plus `1 s + 2 s + 4 s` backoff, `Fiber.join(fiber).pipe(Effect.flip)`, assert `error._tag === "ResultsDeliveryFailed"`.
  - Done looks like on screen: `pnpm check` passes and `pnpm --filter @workshop/app test PollTimer` reports `6 passed` and `0 todo`, finishing in well under a second.
- Step 4, bonus design only: four questions at the bottom of `apps/workshop/src/server/ResultsSink.ts` for `layerWebHook`.
  - Different target payloads for Slack, Discord, and a generic URL: put a `WebHook` service behind the sink with one layer per target.
  - URL and secret: load via `Config` and `Config.Redacted`, like `apps/workshop/src/server/WorkshopConfig.ts`, and decide whether missing config fails startup or falls back to `layerLogger`.
  - Error mapping: separate permanent 4xx errors from retryable 5xx and timeouts. `HttpClient.filterStatusOk` in `apps/workshop/src/server/Worker.ts` is the starting point.
  - Testing without a network: swap `HttpClient` underneath.
  - Stretch goals from the handout if someone finishes early: add a `startTimedPoll` Facilitator endpoint in `packages/domain/src/Api.ts` and `apps/workshop/src/server/`, or implement `layerWebHook` on `HttpClient`.
- Common ways people get stuck while you walk the room:
  - Test hangs and hits Vitest's 5 s timeout: they yielded `timer.run(...)` directly instead of forking with `Effect.forkChild` before `TestClock.adjust`, or called `TestClock.adjust` before starting `timer.run`.
  - Retry tests hang even when forked: `TestClock.adjust("60 seconds")` only clears the Poll wait and leaves the fiber sleeping on retry backoff, `1 s + 2 s + 4 s`. Advance by `"2 minutes"` for the retry test and `"10 minutes"` for the permanent failure test.
  - Permanent failure test never stops retrying: they passed `Schedule.exponential("1 second")` without `times: 3` or `Schedule.recurs(3)`, leaving the retry schedule unbounded.
  - `run` leaks `WorkshopRoom` or `ResultsSink` in `R`: they yielded dependencies inside `run` instead of inside `make`, failing typecheck against `PollTimerShape`.
  - `effect-fn-opportunity` lint error: they wrote `(input) => Effect.gen(...)` instead of `Effect.fn("PollTimer.run")(function*(input) { ... })`. The lint suggests `Effect.fnUntraced`, which drops the span, so point them back to `Effect.fn("PollTimer.run")`.
  - `effect-fn-implicit-any` lint error: `run` is a separate `const` with an unannotated `input`. Annotate it or inline `run` in `PollTimer.of({ ... })`.
  - TypeScript error on `option.count` in `layerLogger`: `count` is optional via `Schema.optionalKey(Schema.Int)`, so default it with `option.count ?? 0`.
  - Completely stuck: inspect the reference solution without switching branches using `git diff exercise/1-timed-poll origin/exercise/1-timed-poll-solution`.
- Watch the clock: 10 minutes build, 5 minutes compare with neighbours, 5 minutes room discussion.
  - At minute 10, prompt everyone to pause and compare solutions with the person next to them. If the room is behind, skip Step 4 and move to Discussion on time at minute 15.

→ Call time after 15 minutes and move to Discussion.
-->

---

```yaml
class: code
clicks: 4
```

<div class="eyebrow">Exercise 1</div>

# Discussion

<div class="ex-discuss">
  <div class="panel">
    <div class="panel-head"><span>01</span> The contract</div>
    <p>Where did you resolve <code>WorkshopRoom</code> and <code>ResultsSink</code>? What's the <code>R</code> of <code>run</code> now?</p>
    <div v-click="1" class="ex-answer">
      <div>In the layer constructor. <code>run</code> needs nothing: <code>R = never</code>.</div>
      <div class="ex-proof">Layer&lt;PollTimer, never, WorkshopRoom | ResultsSink&gt;</div>
    </div>
  </div>
  <div class="panel">
    <div class="panel-head"><span>02</span> The seams</div>
    <p>What did your tests fake, and what did they keep real? Would a mocked <code>WorkshopRoom</code> have caught more?</p>
    <div v-click="2" class="ex-answer">
      <div>Only the sink. A real room proves the Poll closed.</div>
      <div class="ex-proof">RecordingResultsSink + WorkshopRoomLayer (SQLite)</div>
    </div>
  </div>
  <div class="panel">
    <div class="panel-head"><span>03</span> Time</div>
    <p>Why does the test fork <code>PollTimer.run</code> before moving the <code>TestClock</code>? What happens if it doesn't?</p>
    <div v-click="3" class="ex-answer">
      <div>So the test fiber can move the clock. Unforked, it hangs.</div>
      <div class="ex-proof">Effect.forkChild → TestClock.adjust → Fiber.join</div>
    </div>
  </div>
  <div class="panel">
    <div class="panel-head"><span>04</span> <em class="bonus-tag">Bonus</em></div>
    <p>What did you put behind <code>layerWebHook</code>? Where does Slack differ from a plain URL?</p>
    <div v-click="4" class="ex-answer">
      <div>A <code>WebHook</code> service, one layer per target payload.</div>
      <div class="ex-proof">HttpClient underneath · tests swap HttpClient</div>
    </div>
  </div>
</div>

<p class="ex-teaser">In the test, a sink that failed twice still received the results exactly once. Would a real webhook?</p>

<style>
.ex-discuss .panel { padding: 16px 22px; }
.ex-discuss p { margin-top: 8px !important; font-size: 20px !important; line-height: 1.4 !important; }
.ex-answer { margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--border); font-size: 17px; line-height: 1.4; color: var(--fg); }
.ex-answer code { font-size: 15px; }
.ex-proof { margin-top: 4px; font-family: "JetBrains Mono", monospace; font-size: 15px; color: var(--muted); }
.ex-teaser { margin-top: 18px !important; font-size: 19px !important; }
</style>

<!--
- Last 5 minutes as a room, after 5 minutes in small groups. Ask 2 or 3 people per card before clicking to reveal the answer.
  - Pull up the whole reference solution on one screen with `git diff exercise/1-timed-poll origin/exercise/1-timed-poll-solution` if helpful.
  - If running late: skip Card 04, keep Cards 01 to 03 tight, and protect 30 seconds for the bottom teaser because Lecture 3 and Exercise 2 start from it.
- [click] Card 01 reveals `In the layer constructor. run needs nothing: R = never.` and `Layer<PollTimer, never, WorkshopRoom | ResultsSink>`.
  - Steering answer: `make` yields `WorkshopRoom` and `ResultsSink` once, and `run` closes over them. That keeps `run`'s `R` at `never` and moves both dependencies onto `PollTimer.layer`.
  - Yielding `WorkshopRoom` inside `run` breaks `PollTimer.of({ run })` against `PollTimerShape` and leaks implementation details to every caller.
  - Ask the room: did your agent get that right on the first try, or did `pnpm check` push back?
- [click] Card 02 reveals `Only the sink. A real room proves the Poll closed.` and `RecordingResultsSink + WorkshopRoomLayer (SQLite)`.
  - Steering answer: `TestLayer` swaps only the edges: `RecordingResultsSink`, `:memory:` SQLite, and fixed `WorkshopConfig`. Keeping `WorkshopRoomLayer` real proves the Poll moved from `draft` to `active` to `closed` and produced a real `ResultsSnapshot`.
  - A mocked `WorkshopRoom` would only verify that `activatePoll` and `closePoll` were called.
  - `ResultsSink.layerLogger` sits behind the exact same contract on the production side.
- [click] Card 03 reveals `So the test fiber can move the clock. Unforked, it hangs.` and `Effect.forkChild → TestClock.adjust → Fiber.join`.
  - Steering answer: under `it.effect`, `Effect.sleep` waits on `TestClock`, which never advances until `TestClock.adjust` runs. Yielding `timer.run` directly puts the test fiber to sleep for 60 virtual seconds, so it never reaches `adjust` and Vitest kills it at the 5 s timeout.
  - Calling `TestClock.adjust` before `timer.run` also hangs, because `run` starts sleeping after the jump and waits 60 more virtual seconds.
  - In the retry tests, `adjust` must also clear the exponential backoff, `1 s + 2 s + 4 s`. Done right, all 6 tests finish in well under a second.
- [click] Card 04 reveals `A WebHook service, one layer per target payload.` and `HttpClient underneath · tests swap HttpClient`.
  - Steering answer: keep `ResultsSink` as one contract and push target payload formatting for Slack, Discord, and a generic URL into a `WebHook` service with one layer per target. Load the URL and secrets from `Config` and `Config.Redacted`, keep permanent 4xx errors separate from retryable 5xx and timeouts, and swap `HttpClient` in tests instead of hitting a network.
- Read the bottom teaser out loud and leave it unanswered for now: `"In the test, a sink that failed twice still received the results exactly once. Would a real webhook?"`
  - Hold this for Exercise 2: `RecordingResultsSink` fails cleanly with zero side effects, whereas a real webhook can store the payload and time out on the response, making the retry deliver a second time.
  - Second failure waiting in the wings: `Effect.sleep` lives in memory inside a Durable Object. If Cloudflare evicts the object during the 60-second wait, the timer disappears and the Poll stays open forever.

→ Static checks and unit tests both passed. Let's see what happens at runtime.
-->

---

```yaml
class: hero
```

<div class="eyebrow">Block 1 · Lecture 3</div>
<h1>Closing the<br><span class="brand">runtime gap</span></h1>
<p class="welcome-sub">Telemetry your agent can actually use, locally and in production</p>
<div class="welcome-meta">
  <span class="tag brand">Lecture</span>
</div>

<!--
- Static checks via `pnpm check` and fast in-process tests with `TestApp` and `TestClock` catch a lot, but both stop where the real runtime begins.
  - Timing: 15 minutes, 15:05 to 15:20, setting up Exercise 2. Spend about 20 seconds on this opener.
- Name the gap: slow networks, partial deliveries, and Durable Object evictions only happen when the app runs for real.
- Preview the two halves of this lecture:
  - Part A, traces: explain *why* a single run went wrong. Effect builds a clean span hierarchy almost for free when you name boundaries, give background work its own root, and carry `traceparent` across network hops.
  - Part B, metrics: show *that* something went wrong, including work that died before finishing. Export both locally so your coding agent can query them in its own loop.

→ Start by looking at the trace one Timed Poll run produces out of the box.
-->

---

```yaml
clicks: 5
class: code
```

<div class="eyebrow">Traceable by default</div>

# The trace writes itself

<TraceWaterfall :step="$clicks" />

<!--
- Here is one Timed Poll run as a trace viewer draws it.
  - Budget: about 1m 30s. If Lecture 3 is running tight, skip straight from the root span to the failed delivery and retry.
  - Point at `Spans not to scale` in the bottom right. The 60-second wait is compressed across the `≈` break so the millisecond spans stay readable, and real durations sit inside each bar.
  - This is the shape of the trace you will query in Exercise 2. There, `pnpm timed-poll` uses a 10-second timer so telemetry arrives fast, and the real webhook's HTTP spans nest under each delivery attempt.
- Before clicking, point at the root span `PollTimer.run`, `61.4 s`, and the header chips: `service.name workshop`, `workshop.poll.id 7`, `6 spans`.
  - All the tracing code `PollTimer` wrote is `Effect.fn("PollTimer.run")` plus one `Effect.annotateCurrentSpan` call for `workshop.poll.id`.
- [click] `WorkshopRoom.activatePoll`, `16 ms`, appears nested under `PollTimer.run`.
  - Free nesting: `WorkshopRoom` wraps its own methods in `Effect.fn`, so calling `room.activatePoll` attaches its span to the active parent automatically.
- [click] The shaded `Effect.sleep` band, `60 s · no span`, appears across the time break.
  - `Effect.sleep` creates no span. The clock just waits. Tell the room to remember this gap.
- [click] Time is up. `WorkshopRoom.closePoll`, `15 ms`, and `WorkshopRoom.getResults`, `8 ms`, appear in sequence.
  - Both nest under `PollTimer.run` for free, just like `activatePoll`.
- [click] First `ResultsSink.deliver`, `185 ms`, appears in red, tagged `✕ ResultsDeliveryFailed`.
  - Typed failures from Effect's `E` channel land on the span that failed and mark it with error status.
- [click] Second `ResultsSink.deliver`, `140 ms`, appears tagged `retry 1` and succeeds.
  - `Effect.retry` re-runs `deliver`, so each attempt gets its own span in the waterfall.
- Ask the room to hold two questions from this picture for Part B and Block 2:
  - What happens if Cloudflare evicts the Durable Object during that 60-second gap?
  - What happens if that red `185 ms` delivery actually landed on the remote server before failing?

→ Next, let's look at the two APIs that wrote these spans without passing a trace object anywhere: `Effect.fn` and `Effect.withSpan`.
-->

---
src: ./pages/telemetry/02-name-the-boundary.md
---

---
src: ./pages/telemetry/03-parent-in-the-fiber.md
---

---
src: ./pages/telemetry/04-background-own-root.md
---

---
src: ./pages/telemetry/05-crossing-the-network.md
---

---
src: ./pages/telemetry/06-parent-or-link.md
---

---
src: ./pages/telemetry/07-what-a-trace-cant-show.md
---

---
src: ./pages/telemetry/08-five-instruments.md
---

---
src: ./pages/telemetry/10-labels-vs-attributes.md
---

---
src: ./pages/telemetry/11-agent-loop.md
---

---
src: ./pages/telemetry/12-exercise-2.md
---

---
src: ./pages/durable/00-hero.md
---

---
src: ./pages/durable/01-two-failures.md
---

---
src: ./pages/durable/02-progress-in-memory.md
---

---
src: ./pages/durable/03-cost-by-hand.md
---

---
src: ./pages/durable/05-workflow-contract.md
---

---
src: ./pages/durable/04-write-it-down.md
---

---
src: ./pages/durable/06-activities.md
---

---
src: ./pages/durable/07-durable-sleep.md
---

---
src: ./pages/durable/08-idempotency-keys.md
---

---
src: ./pages/durable/09-pluggable-engine.md
---

---
src: ./pages/durable/10-tests-in-process.md
---

---
src: ./pages/durable/10b-tests-run-fast.md
---

---
src: ./pages/durable/11-workflow-telemetry.md
---

---
src: ./pages/durable/12-exercise-3.md
---

---
src: ./pages/runtime/00-hero.md
---

---
src: ./pages/runtime/01-journal-gap.md
---

---
src: ./pages/runtime/02-swap-engine.md
---

---
src: ./pages/runtime/03-journal-rows.md
---

---
src: ./pages/runtime/04-wake-object.md
---

---
src: ./pages/runtime/06-telemetry-now.md
---

---
src: ./pages/runtime/07-exercise-4.md
---

---
src: ./pages/closing/thank-you.md
---
