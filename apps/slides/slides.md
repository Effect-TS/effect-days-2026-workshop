---
theme: default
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

class: hero
---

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
    <div class="obj-text">Pair fast static backpressure with focused, high-signal context to keep coding agents on track.</div>
  </div>
  <div class="obj-row">
    <div class="obj-num mono">02</div>
    <div class="obj-verb">Design</div>
    <div class="obj-text">Design Effect services around clean interfaces rather than implementations.</div>
  </div>
  <div class="obj-row">
    <div class="obj-num mono">03</div>
    <div class="obj-verb">Instrument &amp; diagnose</div>
    <div class="obj-text">Export local Effect spans, logs, and metrics so an agent can diagnose runtime defects that types and unit tests miss.</div>
  </div>
  <div class="obj-row">
    <div class="obj-num mono">04</div>
    <div class="obj-verb">Build &amp; deploy</div>
    <div class="obj-text">Convert a multi-step service into a durable <code>@effect/workflow</code> and swap its in-memory engine for an <code>@effect/cluster</code> runtime layer, verifying execution through tests and activity traces.</div>
  </div>
</div>

---

<div class="eyebrow">Interactive · Live Polls</div>

# Join the Workshop App

<div class="poll-grid">
  <div class="poll-steps">
    <div class="panel poll-step">
      <div class="panel-head"><span>01</span> Scan to join</div>
      <p>Scan the QR code or type the URL to join in on live polls.</p>
    </div>
    <div class="panel poll-step">
      <div class="panel-head"><span>02</span> Vote live</div>
      <p>Keep the tab open. Each poll appears on your screen when I open it.</p>
    </div>
    <div class="panel poll-step">
      <div class="panel-head"><span>03</span> Read the code</div>
      <p>This app is the full-stack Effect codebase we'll work in this afternoon.</p>
    </div>
  </div>
  <div class="panel poll-qr-card">
    <div class="poll-qr-embed">
      <JoinQr theme="dark" />
    </div>
    <span class="tag brand">Live audience polling</span>
  </div>
</div>

---

<div class="eyebrow">Pre-Flight Check</div>

# Environment Setup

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

---

<div class="eyebrow">Workshop Format</div>

# How the Exercises Work

<div class="ex-flow">
  <div class="panel ex-step">
    <div class="panel-head"><span>Ex 01</span> 20m</div>
    <div class="ex-step-title">Build &amp; test</div>
    <p>Wire a multi-step service behind clean interfaces with fast in-process tests.</p>
  </div>
  <div class="panel ex-step">
    <div class="panel-head"><span>Ex 02</span> 20m</div>
    <div class="ex-step-title">Observe</div>
    <p>Add telemetry so the agent diagnoses a runtime bug and surfaces a durability flaw.</p>
  </div>
  <div class="panel ex-step block-2">
    <div class="panel-head"><span>Ex 03</span> 20m</div>
    <div class="ex-step-title">Workflow</div>
    <p>Migrate that same service into a typed <code>@effect/workflow</code> with in-process verification.</p>
  </div>
  <div class="panel ex-step block-2">
    <div class="panel-head"><span>Ex 04</span> 20m</div>
    <div class="ex-step-title">Cluster</div>
    <p>Swap the in-memory engine for an <code>@effect/cluster</code> runtime layer with zero logic changes.</p>
  </div>
</div>

<div class="rules-grid">
  <div class="panel rule-card">
    <div class="panel-head"><span>//</span> Short sprints</div>
    <p>Each exercise is 15 to 20 minutes with a quick debrief before moving on.</p>
  </div>
  <div class="panel rule-card">
    <div class="panel-head"><span>//</span> One evolving service</div>
    <p>Every exercise builds directly on the previous one. No throwaway toy scripts.</p>
  </div>
  <div class="panel rule-card">
    <div class="panel-head"><span>//</span> Checkpoint branches</div>
    <p>Stuck or behind? Jump straight to the next checkpoint branch at any time.</p>
  </div>
</div>
