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
- First lecture of the afternoon: how to keep coding agents on track in an Effect codebase.
- Three problems everyone here has hit, and what fixes each one.

→ Let's start with the question every team hits.
-->

---

```yaml
class: hero problem
```

<div class="eyebrow">Problem 1 of 4</div>
<h1>How do you give an agent proper guidance?</h1>
<p class="welcome-sub">How do the golden patterns and examples get into its context window, early?</p>

<!--
- Every team using agents hits this first.
- You have patterns you like: how errors are modelled, how services are built, what a good test looks like.
- How does the agent learn them before it writes its first line, not after review?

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
- Your golden patterns already exist, as code. For Effect, the best examples of idiomatic Effect are Effect's own source, its tests, and how it uses itself.
- Agents write good modern Effect. Where they still guess is the edges: APIs that are brand new, barely documented, or that you need to understand from the inside.
- Here's a real one. 4.2.0 shipped on 2 December and added `captureStackTrace: false` to Effect.fn.
- So where does the agent look?
- [click] First, the docs. They're written for humans: they say what an API does, not how it's used.
- [click] Web fetch: isolated snippets with no surrounding structure. Token-hungry, and the context comes back in fragments.
- [click] node_modules: gitignored, so most agents skip it by default. And most packages only ship compiled code there. Effect ships its source, but not its tests.
- [click] Or the real repo, vendored into .repos/ with git subtree and pinned to the version we install.
- Now the agent reads code, which is what it's good at: the signature and JSDoc, the option type, a test of exactly this case, and how Effect itself uses it.
- That's the golden pattern, straight from the source, in context before the agent writes a line.
- I wrote this up on the Effect blog: "The one weird git trick that makes coding agents more Effect-ive".

→ But a whole repo is a lot of context. So how does the agent know where to look?
-->

---

```yaml
class: hero problem
```

<div class="eyebrow">Problem 2 of 4</div>
<h1>How much context is too much?</h1>
<p class="welcome-sub">A whole repo won't fit, and most of it is noise for any one task</p>

<!--
- We just gave the agent the entire Effect repo. That's thousands of files.
- Dump it all into context and the agent drowns. Leave it out and it guesses again.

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
- AGENTS.md is the hub, and it's short on purpose: 32 lines. Four rules that apply to every task, two commands, and a table: if you're doing this, read that. (CLAUDE.md is a symlink to it, so every agent gets the same file.)
- It doesn't try to teach anything. Each row sends the agent to one guide in docs/, and that guide sends it on to the source. The agent opens the next file only when the task takes it there.
- [click] Writing Effect code? docs/agents/effect-guidance.md says where to look: .repos/effect/LLMS.md first, then the source, tests and examples in .repos/effect: packages/effect, platform, sql, ui and ai-docs.
- [click] Changing the web app? It goes deeper, one layer at a time. First this repo's web app rules, then the Effect UI guides' index and the basics and composition chapters, then only the chapter the change touches: data, state, routing, testing.
- [click] Touching infrastructure? The Alchemy section of the Effect guidance, then the vendored alchemy-effect source: packages/cloudflare and its examples.
- [click] Debugging the running app? The telemetry guide first: it shows how to query the local Grafana stack with gcx. That's exercise 2. And the effect-ui MCP server reads the web app's message log.
- [click] And before handing work back: pnpm check, and pnpm test.
- Each step down costs context only when the task needs it. The agent reads one route, not the whole map.

→ So the agent has the patterns. Will it follow them?
-->

---

```yaml
class: hero problem
```

<div class="eyebrow">Problem 3 of 4</div>
<h1>Will the agent follow them?</h1>
<p class="welcome-sub">Patterns in context are still only suggestions</p>

<!--
- Now the agent has the real patterns, and a map to find them.
- But knowing a pattern isn't the same as following it. Especially when the types push back and the user wants it done.

→ Here's how most teams try to make it follow them.
-->

---

```yaml
clicks: 1
```

<div class="eyebrow">How we keep agents on track</div>

# Rules are suggestions

<ColdOpen :step="$clicks" />

<!--
- (PLAY IT STRAIGHT) The usual fix when an agent misbehaves: add a rule to AGENTS.md.
- Then another. Then one in capitals. Then "Please."
- Show of hands: whose rules file has the word IMPORTANT in it?
- [click] And here's the agent, reading it. It finds the rule. It weighs it. It casts anyway.
- The rule was right there in its context. Nothing stopped it.

→ So instead of more rules, give the agent something that can say no.
-->

---

```yaml
clicks: 4
```

<div class="eyebrow">The Effect Language Service</div>

# Precision backpressure

<LspLoop :step="$clicks" />

<!--
- Same agent, different setup: the Effect Language Service is in its loop.
- It's TypeScript-Go and tsrs with Effect built in: 156 Effect diagnostics, quick fixes and refactors, in the editor, in tsc, in Oxlint (that's our pnpm lint) and as a CLI for tools.
- Here the agent merges two layers. Plain TypeScript is happy with this. It compiles.
- [click] The Effect LSP isn't. It knows what every Layer needs and provides, so it knows PaymentsLive needs Db, and that mergeAll builds them side by side.
- No generic linter can say this. It needs Effect's types: the errors and requirements live in the type.
- And look at the last sentence: the diagnostic tells the agent how to fix it.
- [click] So the agent doesn't guess. It reasons from the message.
- [click] It applies the fix the diagnostic named.
- [click] And runs pnpm check. Green.
- That's what I mean by backpressure: the rule lives in the type checker, and the error message is the instruction.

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
- All of these checks only help if the agent hears about a mistake while it can still act on it, and if the message tells it what to do.
- Fast and vague means guessing. Precise and slow means waiting.

→ So let's look at the loop.
-->

---

```yaml
clicks: 3
```

<div class="eyebrow">Fast feedback</div>

# Tighten the loop

<FeedbackCycle :step="$clicks" />

<!--
- This is the agent's loop: edit, check, read the diagnostic, fix. Round and round.
- [click] Here it is at real speed. One lap is one pnpm check on this repo: about 4 seconds.
- Each lap, the diagnostic that comes back is a real Effect rule, with a reason and usually the fix.
- [click] Why it's fast: it runs on a native compiler. Use the TypeScript-Go build (tsgo) or the tsrs build, whichever your project uses. This repo uses tsrs. Effect's rules can run inside the type check itself, so one pass gives you types and Effect diagnostics. And the same rules run inside Oxlint, which is our pnpm lint.
- Fast checks aren't only for the agent. The same command runs in CI, so CI gets faster too.
- [click] Why it's precise: 156 diagnostics that read the error and requirement types of every Effect. Quick fixes and refactors in the editor. And a diagnostics command with JSON output for agents and tools, or github-actions annotations for CI.
- Fast and precise: the agent hears about the mistake while the edit is still in its context, and the message tells it what to change.

→ Enough slides. Let's see it in the repo.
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
- Run `pnpm install` on `demo/lsp-bugs` so tools are warm. Open the editor at the repo root, with a terminal beside it.
- Stay on `main` until step 2.

1. TOUR: what's in the repo (about 1m 30s, on `main`)
- `AGENTS.md`: short and routed. Point at "Effect guidance": it sends the agent to `.repos/effect/LLMS.md`, and names which `ai-docs` chapter to read for each area.
- `.repos/`: `effect` and `alchemy-effect` as git subtrees, pinned to the installed versions. Open `.repos/effect/LLMS.md`. Read-only reference, never imported.
- `tsconfig.base.json`: the `@effect/language-service` plugin block. `diagnostics: false` keeps the type check fast and leaves the Effect rules to lint. `effectFn` sets which fix `effectFnOpportunity` suggests. Unstable and experimental API rules are off on purpose.
- `.oxlintrc.json`: line 3 extends the Effect strict preset (about 100 `effecttsgo/*` rules). Then the overrides, each with a comment saying why. That's the suppression rule from the lecture: every disabled check states its reason.
- `package.json`: `pnpm check` is fmt, then lint, then typecheck. `.github/workflows/check.yml` runs the same commands in CI.

2. THE BUGGY EDIT (30s)
- `git switch demo/lsp-bugs`, then open `apps/workshop/src/server/PresenterTokens.ts`. Show `git diff HEAD~1` to see just the planted bugs.
- "PresenterTokens is a real service in this app: it issues and revokes the tokens a Slidev deck uses to show live Polls. Here's what an agent's edit to it could look like." Five numbered bugs:
  1. `hash` became a plain function that only returns `Effect.gen`, so it has no span.
  2. `create` wraps the INSERT in try/catch, which never sees an Effect failure.
  3. Its catch block calls `Effect.runPromise`, starting a second runtime outside the request's span and logger.
  4. `list` flattens the typed SQL error into a global `Error`.
  5. `revoke` lost its `yield*`. The UPDATE never runs, so a revoked key keeps working. A security bug that compiles.

3. PLAIN TYPESCRIPT SAYS YES (30s)
- `pnpm typecheck`: green. Every line is valid TypeScript. "This is what the agent sees without the Effect rules."

4. EFFECT SAYS NO (1m)
- `pnpm lint`: 7 `effecttsgo(...)` errors, all in `PresenterTokens.ts`. Read two out loud:
  - `floating-effect` on line 111: the revoke never happens.
  - `global-error-in-effect-failure`: the message says what to do instead (a tagged error, with the original as its `cause`).
- Aside: `pnpm test` also fails on bug 5 (three tests that revoke a token). Lint got there first, in a few seconds, and named the line. That's the layered model: catch it at the cheapest layer.

5. SWITCH IT OFF, SWITCH IT ON (1m)
- In `.oxlintrc.json`, comment out the `extends` line, then run `pnpm lint`: clean. Same file, same bugs, nothing stops the agent.
- Uncomment it, run again: 7 errors back. "One line of config is the difference between a rule in markdown and a rule that says no."
- The other switch: set `"diagnostics": true` in `tsconfig.base.json` and run `pnpm typecheck`. Now the type check itself reports the same Effect rules, as `TS377xxx` codes. It's slower, which is why this repo leaves them to lint.
- `git checkout .oxlintrc.json tsconfig.base.json` when done.

6. ONE ENGINE, MANY OUTPUTS (30s)
- With `"diagnostics": true` still set, run the diagnostics CLI on the file:
  - `pnpm exec effect-tsgo diagnostics --file $PWD/apps/workshop/src/server/PresenterTokens.ts --format pretty` for humans: code frames and severities.
  - Same with `--format json` for agents and tools: rule name, code, exact span.
  - Same with `--format github-actions`: `::error file=...` lines that GitHub turns into inline PR annotations.
- Severities differ from lint here (1 error, 1 warning, 5 messages), because the strict lint preset raises them all to error. Add `--strict` to fail on warnings.
- Tuning aside: instead pass `--lspconfig '{"diagnostics":true}'`, which replaces the repo's config. Eleven unstable-API warnings flood the output. That's the noise the repo switches off on purpose.

7. OPTIONAL: HAND IT TO THE AGENT (if there's time)
- Prompt: "Run pnpm check and fix what it reports." It reads the diagnostics, applies the named fixes and runs check again until it's green. Don't wait on it: leave it running and move on.

AFTERWARDS
- `git checkout .` then `git switch main`. Never merge `demo/lsp-bugs`.

→ So what does code built for this look like?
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
- Lecture 1 was about the environment around the code: guides, checks, fast loops.
- This one is about the code itself. How do you shape a service so the agent, the type checker and the tests can all see what it does?
- A seam is a place where you can change what a program does without editing it there. Michael Feathers' word, from Working Effectively with Legacy Code.
- In Effect, every seam shows up in one type. A is what you get back. E is how it can fail. R is what it needs to run.
- If something is in that type, the LSP can check it, the tests can swap it, and the trace can show it.

→ Let's design one. It's the service you'll build in Exercise 1.
-->

---

```yaml
clicks: 2
```

<div class="eyebrow">Where we start</div>

# The current architecture

<ManualPollSequence :step="$clicks" />

<!--
- Here's how a Poll opens and closes in the app you just voted in.
- A Facilitator clicks Activate. The browser calls the Api in the Worker. The Worker doesn't hold any state: it forwards the call over RPC to the WorkshopObject, the Durable Object that hosts WorkshopRoom, which does the work.
- Notice the Worker's handler just asks for WorkshopRoom. In the Worker, that service is a layer that forwards over RPC; in the Durable Object, it's the real thing with SQL. Same interface, two implementations. Hold that thought.
- [click] Then the room votes, and nothing in the app is waiting for anything.
- [click] Someone has to remember to come back and close the Poll. Same path down.

→ So let's give that job to a service.
-->

---

```yaml
clicks: 5
```

<div class="eyebrow">What we're building</div>

# The Timed Poll

<TimedPollSequence :step="$clicks" />

<!--
- The Timed Poll: a Facilitator starts a Poll with a time limit, and it closes itself when time is up.
- Every lane is a service. WorkshopObject is the Durable Object that hosts the app's state. A Facilitator's request reaches it over RPC, and it starts the run.
- PollTimer is the new service: you'll build it in Exercise 1. Dashed means new.
- [click] It activates the Poll through WorkshopRoom, the service behind every endpoint in this app.
- [click] Then it sleeps on the Clock. That's Effect's own Clock service, the one TestClock replaces in tests. The gap is where the 60 seconds go.
- [click] It closes the Poll and takes a snapshot of the results. WorkshopRoom again: three of the five calls already exist.
- [click] Then it delivers the snapshot to ResultsSink, the other new service. It's the only call that leaves the app: a webhook, a team channel, an archive.
- [click] And the snapshot comes back to the caller.
- Four services, four seams. Each one shows up in a type, and each one can be swapped.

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
- Write the interface before any implementation. It's the contract the agent, the tests and the callers all code against.
- This code is on the starter branch: the contract is given, the implementation is yours.
- Start with the shape, a plain TypeScript interface. PollTimer has one method, run. It says what the service is for, not how: nothing here mentions SQL, sleeping or HTTP.
- Read the return type. A: the final results. E: exactly two ways it can fail, both tagged errors a caller can act on. PollNotFound comes from the domain; ResultsDeliveryFailed is on the starter branch. A broken database isn't in E: it's a defect. R: empty. Nothing in the type says what it needs.
- That last part is deliberate. If run required WorkshopRoom, every caller would have to provide it, and the implementation would leak into the interface.
- The Effect LSP backs this up: when two or more methods of a service require the same dependency, leaking-requirements fires: "Methods of this Service require WorkshopRoom from every caller... Resolve these dependencies at Layer creation." Another rule that names its fix. (A single leaky method, like run would be, slips past it: that one is on you.)
- Below it, the service itself. Context.Service binds the shape to a key, "workshop/PollTimer". The class is what code asks for with yield* PollTimer, and what a layer provides. Keeping the shape separate means a live layer and a test layer implement the same named type.
- [click] The sink gets the same treatment: its own shape, its own service. It's the one side effect that leaves the app, so it's the one you'll swap in tests.

→ And you can use it before anything implements it.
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
- Once the contract exists, you can use it. Nothing has to implement PollTimer yet.
- Here's the endpoint a Facilitator would call to start a Timed Poll.
- [click] It asks for the service with yield* PollTimer and calls run. This compiles and lints today, against the interface alone.
- [click] Look at its type. A and E come straight from run. And R now says PollTimer: the requirement travels with the code that uses it, all the way up to whoever runs it.
- [click] Try to run it without providing a layer and the compiler stops you: PollTimer isn't never. That's the only place an implementation is needed: at the edge, where the app is assembled, or in a test.
- That's what makes the contract the unit of work. One person, or one agent, writes the endpoint; another writes the layer; the tests bring their own. They meet at the interface.

→ So who does the work? The layer.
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
- Signup registers a user: it needs a Users repository and a Mailer.
- [click] Here they're in the method's R, so every caller of register has to provide both.
- [click] Take them out of the method: register now asks for nothing.
- [click] The layer constructor, make, asks for them once, when the layer is built, and register closes over them.
- [click] The requirement didn't disappear: it moved to the layer's type. Layer<Signup, never, Users | Mailer>. Whoever builds the app provides them, once. Everyone else just asks for Signup.
- PollTimer has the same shape: make resolves WorkshopRoom and ResultsSink, and run closes over them. The interface you were given stays exactly as it is.

→ And because requirements live in layers, tests can swap them.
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
- The app is a box with one socket per edge. In production, the left-hand implementations are plugged in: Durable Object SQLite, Cloudflare Access, deployed secrets.
- [click] For tests, unplug them and plug the right-hand ones into the same sockets: SQLite in memory, a stand-in identity that trusts a header, test config. Nothing inside the box changes.
- This is exactly how test/TestApp.ts builds the app: the real ApiLayer, LiveUpdates, PresenterTokens and WorkshopRoom, with those three layers provided differently. Real API, in-process, no server, no network.
- The middle runs for real everywhere: every endpoint handler, the live streams, Presenter Tokens and WorkshopRoom with all its SQL. If activatePoll has a bug, the tests find it.
- Only the edges change: storage, sign-in and secrets. Each is a seam: one interface, a production layer and a test layer. No mocks, no "expect this to have been called with".
- In Exercise 1, ResultsSink is your edge: give it a test layer that records what it receives, and keep WorkshopRoom real.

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
- A Presenter Token expires after 24 hours, and this repo has a test for exactly that. It runs in milliseconds.
- It works because PresenterTokens reads time from the Clock service, never Date.now. In tests, it.effect swaps the Clock for a TestClock: virtual time that stands still until the test moves it.
- Think of the TestClock as a video you can scrub. The green band is the key's 24-hour life.
- [click] The test presses fast-forward: 23 hours. A request at 23:00 still succeeds.
- [click] One more hour: the playhead crosses into the red. The same request is refused. Nothing slept, nothing waited.
- Your Timed Poll has the same shape: a time limit, checked just before and just after. Effect.sleep reads the same Clock, so TestClock.adjust moves it too. One catch: run waits, so fork it before you move the clock.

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
- Three steps, in order. Step 1 is the minimum everyone should reach; 2 and 3 are where you practise the rest of the lecture.
- Step 1 puts the contract and the layer constructor to work: resolve WorkshopRoom and ResultsSink once, and keep run's requirements at never.
- Step 2 is the other side of a seam: a second implementation of the same contract. Logging is enough.
- Step 3 is the testing half: TestClock to move time, the recording sink as the faked edge, WorkshopRoom kept real.
- Step 4 is a bonus, and it's design only: how would a webhook sink work? It's the same seam question one level down.
- 15 minutes to build, 5 to compare. Steer, don't type: point your agent at AGENTS.md and let the checks push back.

→ Here's exactly where to start.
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
    <em>Done: <code>pnpm check</code> and the PollTimer test pass</em>
  </li>
  <li>
    <b>Add <code>ResultsSink.layerLogger</code></b>
    <span class="mono">src/server/ResultsSink.ts</span>
    <em>Done: <code>deliver</code> logs the question, counts and total</em>
  </li>
  <li>
    <b>Write the five <code>it.todo</code> tests</b>
    <span class="mono">test/PollTimer.test.ts</span>
    <em>Done: 6 passed, 0 todo</em>
  </li>
  <li>
    <b><em class="bonus-tag">Bonus</em> Design <code>ResultsSink.layerWebHook</code></b>
    <span class="mono">src/server/ResultsSink.ts</span>
    <em>Plan how the sink could post to a webhook</em>
  </li>
</ol>
<div class="ex-term">

```bash
git switch exercise/1-timed-poll

pnpm check
# ✕ "layer" not found in imported
#   namespace "../src/server/PollTimer.ts"

pnpm --filter @workshop/app test PollTimer
# ✕ 1 failed · 5 todo
```

<div class="ex-given">
  <p>What's already implemented:</p>
  <ul>
    <li><code>PollTimer</code> and <code>ResultsSink</code> service definitions</li>
    <li><code>ResultsDeliveryFailed</code> error</li>
    <li><code>RecordingResultsSink</code> for tests</li>
  </ul>
</div>
</div>
</div>

<!--
- Switch to the branch first. It's deliberately broken: pnpm check fails because the test uses PollTimer.layer, and nothing exports it yet. That error is your first instruction.
- The one real test is the target for step 1: the Poll is still active at 59 seconds and closed at 60.
- Step 1: export layer from PollTimer.ts. Resolve WorkshopRoom and ResultsSink in the layer constructor; run does activatePoll, sleep, closePoll, getResults, deliver, with a retry on delivery. Wrap run in Effect.fn so it's a span. Done when pnpm check and the test pass.
- Step 2: layerLogger in ResultsSink.ts. A Layer<ResultsSink> whose deliver sends nothing anywhere: it logs one line with the Poll's question, the count for each option and the total. Use Effect.log, not console.log, so the line goes to whichever Loggers are configured: the console by default, and the local telemetry backend under pnpm dev. It can't fail, so it never returns ResultsDeliveryFailed. That's a second implementation of the same contract: the production edge to the recording sink's test edge.
- Step 3: the five it.todo tests. RecordingResultsSink records deliveries in DeliveredResults, and RecordingResultsSink({ failFirst: n }) fails the first n calls. Remember to fork run before you move the TestClock.
- Stuck? exercise/1-timed-poll-solution has a reference solution. Look after you've tried.
- Bonus, step 4: design layerWebHook, a sink that POSTs the results to a webhook. No code needed; the questions are at the bottom of ResultsSink.ts. Slack, Discord and a generic URL each want a different payload: do you put a WebHook service behind the sink with one layer per target, or something else? Where do the URL and secret come from? Which HTTP failures become ResultsDeliveryFailed, and which are worth retrying? How do you test it without a network? Good answers end up looking like this lecture: another contract, another seam.
- Stretch: a Facilitator endpoint that starts a Timed Poll. And watch for one thing: what happens to the delivery if the sink is slow and the retry fires twice? Hold that thought for Exercise 2.
-->

---

```yaml
class: code
```

<div class="eyebrow">Exercise 1</div>

# Discussion

<div class="ex-discuss">
  <div class="panel">
    <div class="panel-head"><span>01</span> The contract</div>
    <p>Where did you resolve <code>WorkshopRoom</code> and <code>ResultsSink</code>? What's the <code>R</code> of <code>run</code> now?</p>
  </div>
  <div class="panel">
    <div class="panel-head"><span>02</span> The seams</div>
    <p>What did your tests fake, and what did they keep real? Would a mocked <code>WorkshopRoom</code> have caught more?</p>
  </div>
  <div class="panel">
    <div class="panel-head"><span>03</span> Time</div>
    <p>Why does the test fork <code>PollTimer.run</code> before moving the <code>TestClock</code>? What happens if it doesn't?</p>
  </div>
  <div class="panel">
    <div class="panel-head"><span>04</span> <em class="bonus-tag">Bonus</em></div>
    <p>What did you put behind <code>layerWebHook</code>? Where does Slack differ from a plain URL?</p>
  </div>
</div>

<p class="ex-teaser">In the test, a sink that failed twice still received the results exactly once. Would a real webhook?</p>

<!--
- 5 minutes. Ask, don't tell: get two or three people to answer each card, then show the reference if it helps. `git diff exercise/1-timed-poll exercise/1-timed-poll-solution` shows the whole solution in one screen.
- The contract: the answer we want is "in the layer constructor". make does yield* WorkshopRoom and yield* ResultsSink once, and run closes over them, so run's R is never and the requirement shows up on the layer: Layer<PollTimer, never, WorkshopRoom | ResultsSink>. If someone's run still asks for WorkshopRoom, that's the leak from the requirements slide. Did the agent get it right first time, or did lint push back?
- The seams: the tests faked only the sink (RecordingResultsSink) and kept WorkshopRoom real over in-memory SQLite. A mocked WorkshopRoom would only check that activatePoll and closePoll were called; the real one proves the Poll is actually closed and the results are real. layerLogger is the same contract again, on the production side.
- Time: under it.effect, Effect.sleep reads a TestClock, and a TestClock only moves when the test calls TestClock.adjust. PollTimer.run sleeps for 60 seconds. If the test yields run directly, the test fiber is the one sleeping: it never reaches the adjust call, nothing else moves the clock, and the test hangs until vitest kills it after 5 seconds with "Test timed out". Forking puts run on its own fiber, so the test fiber stays free to move the clock, check the Poll at 59 seconds and 60, then Fiber.join the result. Adjusting first and then calling run doesn't help either: run starts sleeping after the jump and still waits 60 more virtual seconds. Done right, the whole file runs in well under a second.
- Bonus: listen for a WebHook service with a layer per target (Slack, Discord, generic) and layerWebHook built on it, with the URL from Config and HttpClient underneath. Then ResultsSink stays one contract and the targets are another seam. Testing it means swapping HttpClient, not the network.
- The teaser at the bottom: in the retry test, RecordingResultsSink fails the first two calls, run retries, and the third call succeeds, so the results arrive exactly once. That only works because the test sink's failures are clean: a failed call never delivered anything. A real webhook isn't that tidy. If the request reaches the server but the response times out, the server has the results and we see a failure, so the retry sends them again and the webhook gets them twice. And because the timer is a plain Effect.sleep inside the Durable Object, an eviction during the 60 seconds loses the timer entirely, so the Poll never closes. Don't answer it now: Exercise 2 starts from exactly these two failures.

→ Let's find out what's actually happening at runtime.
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
- Static checks and fast tests catch a lot. They don't catch what only happens at runtime.
- So let's look at what a run actually does.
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
- Here's one run of the Timed Poll you just built, as a trace viewer draws it. You'll query exactly this in Exercise 2. It's not to scale: drawn to scale, the 60-second wait would squeeze every other span into a sliver, so the wait is shrunk to a break and the real durations are on the labels.
- The root span is PollTimer.run, named by its Effect.fn, with the Poll's id as an attribute. That's all the tracing code we wrote: one name, one attribute.
- [click] The first child: WorkshopRoom.activatePoll. We didn't write that span. WorkshopRoom names its own functions, so its spans nest under ours for free.
- [click] Then nothing, for 60 seconds. Effect.sleep doesn't make a span: the Clock just waits, and the trace shows a gap. Remember this gap.
- [click] Time's up: closePoll and getResults, both WorkshopRoom, a few milliseconds each.
- [click] Delivery fails. The span is red and carries the error's tag, ResultsDeliveryFailed, because typed errors land on the span that failed.
- [click] A second later the retry runs: Effect.retry re-runs deliver, so each attempt is its own span. This one succeeds.
- Keep this picture: the gap and the retry are exactly where Block 2's durability problems come from. What if the Durable Object is evicted during the gap? What if the first delivery actually arrived?

→ So how does this trace get out of the app and in front of the agent?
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
