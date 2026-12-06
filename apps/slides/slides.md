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
- Keeping coding agents on track in an Effect codebase
  - First lecture of the afternoon
- Four problems everyone here has hit, and what fixes each one

→ Start with the question every team hits.
-->

---

```yaml
class: hero problem
```

<div class="eyebrow">Problem 1 of 4</div>
<h1>How do you give an agent proper guidance?</h1>
<p class="welcome-sub">How do the golden patterns and examples get into its context window, early?</p>

<!--
- Every team using agents hits this first
- You already have patterns you like
  - How errors are modelled
  - How services are built
  - What a good test looks like
- Goal: agent learns them before writing a line, not after review

→ Start where those patterns already live: in code.
-->

---

```yaml
clicks: 4
```

<div class="eyebrow">Vendored source</div>

# Golden patterns live in the source

<SourceTrace :step="$clicks" />

<!--
- Golden patterns already exist as code
  - Best idiomatic Effect examples: Effect's own source, its tests, and how it uses itself
- Agents write good modern Effect, but still guess at the edges
  - Brand new APIs, barely documented APIs, or internals you need to read directly
- Real example: 4.2.0 shipped 2 December, adding `captureStackTrace: false` to Effect.fn
  - Where does the agent look?
- [click] Docs: written for humans
  - Say what an API does, not how it's used
- [click] Web fetch: fragmented and token-hungry
  - Isolated snippets with no surrounding structure
- [click] node_modules: usually skipped and incomplete
  - Gitignored, so most agents skip it by default
  - Most packages ship only compiled code; Effect ships source, not tests
- [click] Vendored repo in .repos/ via git subtree, pinned to installed version
  - Agent reads code, which it's good at: signature, JSDoc, option type, matching test, internal usage
  - Golden pattern straight from source, in context before writing a line
- Blog post: "The one weird git trick that makes coding agents more Effect-ive"

→ A whole repo is a lot of context. How does the agent know where to look?
-->

---

```yaml
class: hero problem
```

<div class="eyebrow">Problem 2 of 4</div>
<h1>How much context is too much?</h1>
<p class="welcome-sub">A whole repo won't fit, and most of it is noise for any one task</p>

<!--
- The entire Effect repo is thousands of files
- Dump it all in and the agent drowns
- Leave it out and it guesses again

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
- AGENTS.md is the hub, kept short at 32 lines
  - Four always-on rules, two commands, and a routing table
  - CLAUDE.md is a symlink to it so every agent gets the same file
  - Teaches nothing directly: rows point to docs/ guides, which point to source
  - Agent opens the next file only when the task takes it there
- [click] Writing Effect code: docs/agents/effect-guidance.md
  - .repos/effect/LLMS.md first
  - Then source, tests, and examples in .repos/effect: packages/effect, platform, sql, ui, ai-docs
- [click] Changing the web app: deeper one layer at a time
  - This repo's web app rules first
  - Then Effect UI guides' index, basics, and composition chapters
  - Then only the chapter the change touches: data, state, routing, testing
- [click] Touching infrastructure: Alchemy section of Effect guidance
  - Then vendored alchemy-effect source: packages/cloudflare and its examples
- [click] Debugging the running app: telemetry guide and effect-ui MCP
  - Telemetry guide shows querying the local Grafana stack with gcx (Exercise 2)
  - effect-ui MCP server reads the web app's message log
- [click] Before handing work back: pnpm check and pnpm test
- Context is paid only when needed: one route, not the whole map

→ The agent has the patterns. Will it follow them?
-->

---

```yaml
class: hero problem
```

<div class="eyebrow">Problem 3 of 4</div>
<h1>Will the agent follow them?</h1>
<p class="welcome-sub">Patterns in context are still only suggestions</p>

<!--
- The agent has real patterns and a map to find them
- Knowing a pattern isn't the same as following it
  - Especially when the types push back and the user wants it done

→ How most teams try to make it follow them.
-->

---

```yaml
clicks: 1
```

<div class="eyebrow">How we keep agents on track</div>

# Rules are suggestions

<ColdOpen :step="$clicks" />

<!--
- (PLAY IT STRAIGHT) Usual fix when an agent misbehaves: add a rule to AGENTS.md
  - Then another, then one in capitals, then "Please."
- Show of hands: whose rules file has the word IMPORTANT in it?
- [click] Agent reads it, weighs it, and casts anyway
  - Rule was right in its context; nothing stopped it

→ Instead of more rules, give the agent something that can say no.
-->

---

```yaml
clicks: 4
```

<div class="eyebrow">The Effect Language Service</div>

# Precision backpressure

<LspLoop :step="$clicks" />

<!--
- Same agent, with the Effect Language Service in its loop
  - TypeScript-Go and tsrs with Effect built in: 156 Effect diagnostics, quick fixes, and refactors
  - Runs in editor, tsc, Oxlint (our pnpm lint), and as a CLI for tools
- Agent merges two layers; plain TypeScript accepts it and compiles
- [click] Effect LSP rejects it
  - Tracks what every Layer needs and provides
  - Knows PaymentsLive needs Db, and mergeAll builds them side by side
  - Generic linters can't catch this; it needs Effect's error and requirement types
  - Last sentence of the diagnostic tells the agent how to fix it
- [click] Agent reasons from the message instead of guessing
- [click] Applies the fix the diagnostic named
- [click] Runs pnpm check: green
- Backpressure: the rule lives in the type checker, and the error is the instruction

→ Last problem: how fast does the agent find out it's wrong?
-->

---

```yaml
class: hero problem
```

<div class="eyebrow">Problem 4 of 4</div>
<h1>How fast does the agent find out it's wrong?</h1>
<p class="welcome-sub">And when it does, does it know what to change?</p>

<!--
- Checks only help if feedback arrives while the agent can act
  - Message also has to say what to change
- Fast and vague means guessing; precise and slow means waiting

→ Look at the loop.
-->

---

```yaml
clicks: 3
```

<div class="eyebrow">Fast feedback</div>

# Tighten the loop

<FeedbackCycle :step="$clicks" />

<!--
- The agent's loop: edit, check, read diagnostic, fix
- [click] Real speed: one pnpm check lap on this repo takes about 4 seconds
  - Each lap returns a real Effect rule with a reason and usually the fix
- [click] Why it's fast: native compiler
  - TypeScript-Go (tsgo) or tsrs build; this repo uses tsrs
  - Effect rules can run inside typecheck for a single pass, and inside Oxlint (our pnpm lint)
  - Same command runs in CI, so CI speeds up too
- [click] Why it's precise: 156 type-aware diagnostics
  - Reads error and requirement types of every Effect
  - Quick fixes and refactors in the editor
  - Diagnostics CLI outputs JSON for agents/tools or github-actions annotations for CI
- Fast and precise loop
  - Agent catches mistakes while the edit is still in context, and knows what to change

→ Enough slides: see it in the repo.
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
- Run `pnpm install` on `demo/lsp-bugs` so tools are warm
- Open editor at repo root with a terminal beside it
- Stay on `main` until step 2

1. TOUR: what's in the repo (about 1m 30s, on `main`)
- `AGENTS.md`: short and routed
  - Point at "Effect guidance": sends agent to `.repos/effect/LLMS.md`, names which `ai-docs` chapter to read per area
- `.repos/`: `effect` and `alchemy-effect` as git subtrees, pinned to installed versions
  - Open `.repos/effect/LLMS.md`; read-only reference, never imported
- `tsconfig.base.json`: `@effect/language-service` plugin block
  - `diagnostics: false` keeps typecheck fast, leaves Effect rules to lint
  - `effectFn` sets which fix `effectFnOpportunity` suggests
  - Unstable and experimental API rules are off on purpose
- `.oxlintrc.json`: line 3 extends Effect strict preset (about 100 `effecttsgo/*` rules)
  - Overrides below each state why: every disabled check explains its reason
- `package.json`: `pnpm check` runs fmt, lint, typecheck
  - `.github/workflows/check.yml` runs the same commands in CI

2. THE BUGGY EDIT (30s)
- Switch and show the planted bugs
  - `git switch demo/lsp-bugs`
  - Open `apps/workshop/src/server/PresenterTokens.ts`
  - Show `git diff HEAD~1`
- Frame the service
  - Say: "PresenterTokens is a real service in this app: it issues and revokes the tokens a Slidev deck uses to show live Polls. Here's what an agent's edit to it could look like."
- Five numbered bugs:
  1. `hash`: plain function returning `Effect.gen`, so no span
  2. `create`: wraps INSERT in try/catch, which never sees an Effect failure
  3. `create` catch block: calls `Effect.runPromise`, starting a second runtime outside request span and logger
  4. `list`: flattens typed SQL error into a global `Error`
  5. `revoke`: missing `yield*`, so UPDATE never runs and revoked keys keep working (security bug that compiles)

3. PLAIN TYPESCRIPT SAYS YES (30s)
- Run `pnpm typecheck`: green, every line is valid TypeScript
  - Say: "This is what the agent sees without the Effect rules."

4. EFFECT SAYS NO (1m)
- Run `pnpm lint`: 7 `effecttsgo(...)` errors, all in `PresenterTokens.ts`
  - Read `floating-effect` (line 111) out loud: revoke never happens
  - Read `global-error-in-effect-failure`: tells you to use a tagged error with original as `cause`
- Aside: `pnpm test` also catches bug 5 (3 revoke tests fail)
  - Lint got there first in seconds and named the line: catch at the cheapest layer

5. SWITCH IT OFF, SWITCH IT ON (1m)
- Comment out `extends` in `.oxlintrc.json`, run `pnpm lint`: clean
  - Same file, same bugs, nothing stops the agent
- Uncomment `extends`, run `pnpm lint`: 7 errors back
  - Say: "One line of config is the difference between a rule in markdown and a rule that says no."
- Alternate switch: set `"diagnostics": true` in `tsconfig.base.json`, run `pnpm typecheck`
  - Typecheck reports the same Effect rules as `TS377xxx` codes
  - Slower, which is why this repo leaves them to lint

6. ONE ENGINE, MANY OUTPUTS (30s)
- With `"diagnostics": true` still set, run the diagnostics CLI:
  - `pnpm exec effect-tsgo diagnostics --file $PWD/apps/workshop/src/server/PresenterTokens.ts --format pretty` (humans: code frames and severities)
  - Same with `--format json` (agents and tools: rule name, code, exact span)
  - Same with `--format github-actions` (`::error file=...` inline PR annotations)
- Severities differ from lint: 1 error, 1 warning, 5 messages
  - Strict lint preset raises all to error; add `--strict` to fail on warnings
- Tuning aside: pass `--lspconfig '{"diagnostics":true}'` to replace repo config
  - Eleven unstable-API warnings flood output: the noise this repo disables on purpose
- Revert when done: `git checkout .oxlintrc.json tsconfig.base.json`

7. OPTIONAL: HAND IT TO THE AGENT (if there's time)
- Prompt: "Run pnpm check and fix what it reports."
  - Agent reads diagnostics, applies named fixes, re-runs until green
  - Don't wait on it: leave it running and move on

AFTERWARDS
- `git checkout .` then `git switch main`
- Never merge `demo/lsp-bugs`

→ What does code built for this look like?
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
- Lecture 1: environment around the code (guides, checks, fast loops)
- Lecture 2: shaping the code itself
  - Make services visible to the agent, type checker, and tests
- Seam: a place to change behavior without editing code there
  - Michael Feathers' term, from Working Effectively with Legacy Code
- In Effect, every seam shows up in one type
  - A: what you get back
  - E: how it can fail
  - R: what it needs to run
- If it's in the type, LSP checks it, tests swap it, traces show it

→ Design one: the service you'll build in Exercise 1.
-->

---

```yaml
clicks: 2
```

<div class="eyebrow">Where we start</div>

# The current architecture

<ManualPollSequence :step="$clicks" />

<!--
- How a Poll opens and closes in the app you just voted in
- Activate flow: browser to Worker to Durable Object
  - Facilitator clicks Activate; browser calls Api in the Worker
  - Worker holds no state: forwards over RPC to WorkshopObject (Durable Object hosting WorkshopRoom)
  - WorkshopRoom does the actual work
- Same WorkshopRoom interface, two implementations (hold that thought)
  - Worker handler just asks for WorkshopRoom: layer forwards over RPC
  - Durable Object provides the real implementation with SQL
- [click] Room votes while nothing in the app is waiting
- [click] Someone has to remember to close the Poll
  - Same path down

→ Give that job to a service.
-->

---

```yaml
clicks: 5
```

<div class="eyebrow">What we're building</div>

# The Timed Poll

<TimedPollSequence :step="$clicks" />

<!--
- Timed Poll: Facilitator starts a Poll with a time limit; it closes itself
- Every lane is a service
  - WorkshopObject: Durable Object hosting app state; receives Facilitator RPC and starts the run
  - PollTimer (dashed = new): the service you'll build in Exercise 1
- [click] Activates the Poll through WorkshopRoom
  - WorkshopRoom is the service behind every endpoint in this app
- [click] Sleeps on the Clock for 60 seconds
  - Effect's own Clock service, swapped for TestClock in tests
  - Gap on the diagram is the 60-second wait
- [click] Closes the Poll and snapshots results via WorkshopRoom
  - Three of the five calls already exist
- [click] Delivers the snapshot to ResultsSink (the other new service)
  - Only call that leaves the app: webhook, team channel, or archive
- [click] Snapshot returns to the caller
- Four services, four seams: each in a type, each swappable

→ Where do we start? Not with the implementation.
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
- Write the interface first: contract for agent, tests, and callers
  - Already on the starter branch; the implementation is yours
- Start with the shape (plain TypeScript interface)
  - One method, run: says what, not how (no SQL, sleeping, or HTTP)
- Read the return type: A, E, R
  - A: final results
  - E: two actionable tagged errors: PollNotFound (domain) and ResultsDeliveryFailed (starter branch)
  - Broken database isn't in E; it's a defect
  - R: empty on purpose, so callers don't inherit implementation dependencies like WorkshopRoom
- Effect LSP backs this up with leaking-requirements
  - Fires when 2+ methods require the same dependency
  - Message: "Methods of this Service require WorkshopRoom from every caller... Resolve these dependencies at Layer creation."
  - Caveat: a single leaky method like run slips past it; that one is on you
- Service class below: Context.Service binds shape to key "workshop/PollTimer"
  - Code asks with yield* PollTimer; layers provide it
  - Separate shape lets live and test layers implement the same named type
- [click] ResultsSink follows the same pattern
  - Own shape, own service
  - Only side effect leaving the app, so the one you swap in tests

→ You can use it before anything implements it.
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
- Use the contract before any implementation exists
  - Facilitator endpoint that starts a Timed Poll
- [click] Asks with yield* PollTimer and calls run
  - Compiles and lints against the interface alone
- [click] Check the inferred type
  - A and E come straight from run
  - R is PollTimer: requirement travels up to whoever runs it
- [click] Run it without a layer and the compiler stops you
  - PollTimer isn't assignable to never
  - Implementation is only needed at the edge: app assembly or tests
- Contract is the unit of work
  - One person or agent writes the endpoint, another writes the layer, tests bring their own; they meet at the interface

→ Who does the work? The layer.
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
- Signup registers a user and needs Users and Mailer
- [click] Both in method's R: every caller of register must provide them
- [click] Remove them from the method: register asks for nothing
- [click] Layer constructor make resolves them once at build time
  - register closes over both
- [click] Requirements moved to the layer type: Layer<Signup, never, Users | Mailer>
  - App assembly provides them once; everyone else just asks for Signup
- PollTimer has the same shape
  - make resolves WorkshopRoom and ResultsSink; run closes over them
  - Given interface stays unchanged

→ Because requirements live in layers, tests can swap them.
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
- App as a box with one socket per edge
  - Production plugs in left-hand layers: Durable Object SQLite, Cloudflare Access, deployed secrets
- [click] Tests plug right-hand layers into the same sockets
  - In-memory SQLite, stand-in identity trusting a header, test config
  - Nothing inside the box changes
- Matches test/TestApp.ts directly
  - Real ApiLayer, LiveUpdates, PresenterTokens, and WorkshopRoom, swapping only those three layers
  - Real API, in-process, no server, no network
- Middle runs for real everywhere
  - Endpoint handlers, live streams, Presenter Tokens, WorkshopRoom with all its SQL
  - A bug in activatePoll shows up in tests
- Only edges change: storage, sign-in, secrets
  - One interface, one production layer, one test layer
  - No mocks, no "expect this to have been called with"
- Exercise 1: ResultsSink is your edge
  - Give it a recording test layer; keep WorkshopRoom real

→ And then there's time.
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
- Presenter Token 24-hour expiry test runs in milliseconds
  - PresenterTokens reads Effect's Clock service, never Date.now
  - Under it.effect, Clock swaps to TestClock: virtual time stands still until moved
- Mental model: scrubbing a video timeline
  - Green band is the key's 24-hour life
- [click] Fast-forward 23 hours: request at 23:00 succeeds
- [click] One more hour: crosses into red, same request refused
  - Nothing slept, nothing waited
- Same shape for Timed Poll: check just before and just after the limit
  - Effect.sleep uses the same Clock, so TestClock.adjust moves it too
  - Catch: run waits, so fork it before moving the clock

→ Your turn.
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
- Three steps in order; step 1 is the minimum target
  - Steps 2 and 3 practise the rest of the lecture
- Step 1: contract and layer constructor
  - Resolve WorkshopRoom and ResultsSink once; keep run's R at never
- Step 2: second implementation of the same contract
  - Logging is enough
- Step 3: testing with seams and TestClock
  - Recording sink as the faked edge, WorkshopRoom kept real
- Step 4 (bonus, design only): webhook sink
  - Same seam question one level down
- Timing: 20 minutes: 10 to build with your agent, 5 to compare with your neighbours, 5 to discuss as a room
  - Steer, don't type: point your agent at AGENTS.md and let the checks push back

→ Where to start.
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
- Switch to the branch first; it starts deliberately broken
  - pnpm check fails because the test imports PollTimer.layer before it's exported
  - That error is your first instruction
- Step 1: export layer from PollTimer.ts
  - Target: one real test (Poll active at 59 seconds, closed at 60)
  - Resolve WorkshopRoom and ResultsSink in the layer constructor
  - run does: activatePoll, sleep, closePoll, getResults, deliver (with retry on delivery)
  - Wrap run in Effect.fn so it creates a span
  - Done when pnpm check and the test pass
- Step 2: add layerLogger in ResultsSink.ts
  - Layer<ResultsSink> that logs one line: question, count per option, and total
  - Use Effect.log, not console.log, so configured Loggers get it (console by default, local telemetry under pnpm dev)
  - Cannot fail, so never returns ResultsDeliveryFailed
  - Production edge matching the recording sink's test edge
- Step 3: write the five it.todo tests
  - RecordingResultsSink records deliveries in DeliveredResults
  - RecordingResultsSink({ failFirst: n }) fails the first n calls
  - Fork run before moving TestClock
- Stuck? Check exercise/1-timed-poll-solution after trying
- Bonus (step 4): design layerWebHook, no code needed
  - Questions are at the bottom of ResultsSink.ts
  - Slack, Discord, generic URL want different payloads: WebHook service with one layer per target, or something else?
  - Where do URL and secret come from?
  - Which HTTP failures become ResultsDeliveryFailed, and which should retry?
  - How to test without a network?
  - Good answers mirror this lecture: another contract, another seam
- Stretch: add a Facilitator endpoint starting a Timed Poll
  - Question to hold for Exercise 2: what if the sink is slow and the retry fires twice?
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
- The last 5 minutes, as a room, after 5 in small groups. Ask rather than tell (2 or 3 people per card)
- Each card has one click that reveals its answer; ask the room first, then click
  - `git diff exercise/1-timed-poll exercise/1-timed-poll-solution` shows the whole solution in one screen
- Card 01 (The contract): target answer is "in the layer constructor"
  - make runs yield* WorkshopRoom and yield* ResultsSink once; run closes over them
  - run's R is never; layer type is Layer<PollTimer, never, WorkshopRoom | ResultsSink>
  - If run still asks for WorkshopRoom, that's the leak from the requirements slide
  - Ask: did the agent get it right first time, or did lint push back?
- [click] Card 01 answer: resolved in the layer constructor, R = never, and the layer type. Ask the room first.
- Card 02 (The seams): faked only RecordingResultsSink, kept WorkshopRoom real
  - Real WorkshopRoom over in-memory SQLite proves the Poll closed and results are real
  - Mocked WorkshopRoom would only check that activatePoll and closePoll were called
  - layerLogger is the same contract on the production side
- [click] Card 02 answer: only the sink faked, WorkshopRoom real, and the TestLayer that wires it. Ask the room first.
- Card 03 (Time): fork run so the test fiber stays free to move TestClock
  - Under it.effect, Effect.sleep reads TestClock, which only moves on TestClock.adjust
  - Yielding run directly puts the test fiber to sleep for 60s; never reaches adjust; vitest kills it after 5s ("Test timed out")
  - Forking lets the test move the clock, check at 59s and 60s, then Fiber.join
  - Adjusting before calling run still fails: run starts sleeping after the jump and waits 60 more virtual seconds
  - Done right, the whole file runs well under a second
- [click] Card 03 answer: fork so the test fiber can move the clock, and the forkChild, adjust, join order. Ask the room first.
- Card 04 (Bonus): listen for a WebHook service with one layer per target
  - Slack, Discord, generic targets; layerWebHook built on it; URL from Config; HttpClient underneath
  - ResultsSink stays one contract, targets become another seam
  - Tests swap HttpClient, not the network
- [click] Card 04 answer: a WebHook service with one layer per target, on HttpClient with the URL from Config. Ask the room first.
- Bottom teaser: don't answer now; Exercise 2 starts from these two failures
  - Retry test delivered once only because RecordingResultsSink fails cleanly (2 failures, 3rd succeeds)
  - Real webhook: server receives request, response times out, retry delivers a second time
  - Plain Effect.sleep in a Durable Object: eviction during the 60s loses the timer, Poll never closes

→ Find out what's actually happening at runtime.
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
- Static checks and fast tests miss runtime-only bugs
- Look at what a run actually does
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
- One Timed Poll run as a trace viewer draws it
  - You'll query this exact trace in Exercise 2
  - Not to scale: 60s wait shrunk to a break so other spans stay readable; real durations are on the labels
- Root span: PollTimer.run from Effect.fn, with Poll id as an attribute
  - All the tracing code we wrote: one name, one attribute
- [click] First child: WorkshopRoom.activatePoll
  - Free nesting: WorkshopRoom names its own functions
- [click] 60-second gap: Effect.sleep makes no span
  - Clock just waits; remember this gap
- [click] Time's up: closePoll and getResults
  - Both WorkshopRoom, a few milliseconds each
- [click] Delivery fails: red span carrying ResultsDeliveryFailed
  - Typed errors land on the span that failed
- [click] Retry a second later: succeeds
  - Effect.retry re-runs deliver, so each attempt is its own span
- Keep this picture for Block 2's durability problems
  - What if the Durable Object is evicted during the gap?
  - What if the first delivery actually arrived?

→ How does this trace get out of the app and in front of the agent?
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
