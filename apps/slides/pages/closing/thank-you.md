```yaml
class: hero
```

<LogoStack state="still" class="welcome-mark" />
<div class="eyebrow">Effect Days 2026 · Livorno · Afternoon Workshop</div>
<h1>Thank <span class="brand">you</span></h1>
<p class="welcome-sub">Questions?</p>
<div class="welcome-meta">
  <span class="tag brand">Max Brown</span>
  <span class="tag">Agent-Ready Effect</span>
</div>

<!--
- Slot is 10 minutes (17:20 to 17:30): 3 minutes for the Monday-morning recap, then open Q&A with a hard stop at 17:30
- Recap what to take home on Monday, tying John's morning architecture principles to the afternoon's agent environment
  - Guardrails first: vendor key dependencies into `.repos/`, keep `AGENTS.md` short and routed, and put formatting, Effect LSP lint rules, and typecheck into one fast `pnpm check`
  - Seams in types: build services around `Context.Service` interfaces with typed errors and swappable layers so agents test in-process with `TestClock` and SQLite, without mocks
  - Telemetry in the loop: export local spans, logs, and metrics so agents diagnose runtime bugs with `gcx` instead of guessing from unit tests
  - Durability by default: write multi-step services as `effect/workflow` against `WorkflowEngine`, then swap in `effect/cluster` when they need to survive restarts without changing workflow code
- Point people to `https://github.com/Effect-TS/effect-days-2026-workshop` for all workshop material
  - Branches: `demo/lsp-bugs`, plus all four exercise starter and solution pairs from `exercise/1-timed-poll` through `exercise/4-cluster-solution`
  - Handouts: all four guides under `docs/workshops/afternoon/exercises/`, plus `docs/workshops/afternoon/branches.md`
- Thank the room for sticking with it all afternoon and open the floor for questions until 17:30
-->
