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
    <div class="setup-checklist-head mono">Before we start, check all four</div>
    <ul class="setup-checks">
      <li><span class="setup-check">✓</span><span>Repo cloned</span></li>
      <li><span class="setup-check">✓</span><span>Node 24+ and pnpm, or <code>nix develop</code></span></li>
      <li><span class="setup-check">✓</span><span><code>pnpm check</code> and <code>pnpm test</code> pass</span></li>
      <li><span class="setup-check">✓</span><span>Coding agent open in the repo root</span></li>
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
    <p>The local Grafana stack runs in Docker (or OrbStack / Podman)</p>
    <p class="setup-note-alt">No Docker? The README has a Docker-free option using <code>motel</code> by Kit Langton</p>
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
    <div class="poll-qr-embed">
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
  <span class="tag">14:15 – 14:30</span>
  <span class="tag">15m</span>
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

→ The answer is routing.
-->

---

```yaml
clicks: 4
```

<div class="eyebrow">Routed context</div>

# One stop at a time

<ContextSubway :step="$clicks" />

<!--
- AGENTS.md is the hub. It's short on purpose: 37 lines.
- Its job isn't to teach. It routes the agent to the right source for the task at hand.
- [click] Writing Effect code? Start at .repos/effect/LLMS.md, then the package source and AI docs.
- [click] Touching infrastructure? alchemy.run.ts, then the vendored alchemy-effect source and its examples.
- [click] Debugging at runtime? The telemetry guide, then query Grafana with gcx or motel. That's exercise 2.
- [click] And before handing work back: pnpm check, pnpm test.
- The agent loads one line, not the whole map.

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
  <span class="tag">~7m</span>
</div>

<!--
BEFORE THE SESSION
- Run `pnpm install` on `demo/lsp-bugs` so tools are warm. Open the editor at the repo root, with a terminal beside it.
- Stay on `main` until step 2.

1. TOUR: what's in the repo (about 2m, on `main`)
- `AGENTS.md`: short and routed. Point at "Effect guidance": it sends the agent to `.repos/effect/LLMS.md`, and names which `ai-docs` chapter to read for each area.
- `.repos/`: `effect` and `alchemy-effect` as git subtrees, pinned to the installed versions. Open `.repos/effect/LLMS.md`. Read-only reference, never imported.
- `tsconfig.base.json`: the `@effect/language-service` plugin block. `diagnostics: false` keeps the type check fast and leaves the Effect rules to lint. `effectFn` sets which fix `effectFnOpportunity` suggests. Unstable and experimental API rules are off on purpose.
- `.oxlintrc.json`: line 3 extends the Effect strict preset (about 100 `effecttsgo/*` rules). Then the overrides, each with a comment saying why. That's the suppression rule from the lecture: every disabled check states its reason.
- `package.json`: `pnpm check` is fmt, then lint, then typecheck. `.github/workflows/check.yml` runs the same commands in CI.

2. THE BUGGY DRAFT (about 1m)
- `git switch demo/lsp-bugs`, then open `apps/workshop/src/server/PollTimerDraft.ts`.
- "This is an agent's first draft of the Timed Poll, the service we build in Exercise 1." Seven numbered bugs: a floating `closePoll` (the Poll never closes), try/catch inside a generator, `runPromise` inside an Effect, a typed error flattened into a global `Error`, `Layer.mergeAll` with a dependency between layers, and two style misses.
- Show the squiggles in the editor if it's using the Effect-patched tsgo.

3. PLAIN TYPESCRIPT SAYS YES (30s)
- `pnpm typecheck`: green. Every line is valid TypeScript. "This is what the agent sees without the Effect rules."

4. EFFECT SAYS NO (1m)
- `pnpm lint`: 9 `effecttsgo(...)` errors on this file. Read two out loud:
  - `floating-effect` on line 37: the Poll never closes. A real bug that compiles.
  - `layer-merge-all-with-dependencies`: the same one from the "Precision backpressure" slide. The message names the fix (`Layer.provideMerge`).

5. SWITCH IT OFF, SWITCH IT ON (1m)
- In `.oxlintrc.json`, comment out the `extends` line, then run `pnpm lint`: clean. Same file, same bugs, nothing stops the agent.
- Uncomment it, run again: 9 errors back. "One line of config is the difference between a rule in markdown and a rule that says no."
- `git checkout .oxlintrc.json` to be safe.

6. ONE ENGINE, MANY OUTPUTS (1m)
- The diagnostics CLI. This repo turns tsconfig diagnostics off, so pass `--lspconfig` to turn them on:
  - `pnpm exec effect-tsgo diagnostics --file $PWD/apps/workshop/src/server/PollTimerDraft.ts --format pretty --lspconfig '{"diagnostics":true}'` for humans: code frames and severities.
  - Same with `--format json` for agents and tools: rule name, code, exact span.
  - Same with `--format github-actions`: `::error file=...` lines that GitHub turns into inline PR annotations.
- Severities differ from lint here (message, warning, error), because the strict lint preset raises them all to error. Add `--strict` to fail on warnings.

7. OPTIONAL: HAND IT TO THE AGENT (if there's time)
- Prompt: "Run pnpm check and fix what it reports." It reads the diagnostics, applies the named fixes and runs check again until it's green. Don't wait on it: leave it running and move on.

AFTERWARDS
- `git switch main`. Never merge `demo/lsp-bugs`.

→ So what does code built for this look like?
-->

---

```yaml
class: hero
```

<div class="eyebrow">Block 1 · Lecture 2</div>
<h1>Design for<br><span class="brand">fast tests</span></h1>
<p class="welcome-sub">Clean interfaces, typed errors and swappable layers</p>
<div class="welcome-meta">
  <span class="tag brand">Lecture</span>
  <span class="tag">14:30 – 14:45</span>
  <span class="tag">15m</span>
</div>
