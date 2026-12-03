import { Theme } from "#domain"
import { Effect } from "effect"
import { Command } from "effect/ui"

/** `index.html` reads this key before the first paint. */
const STORAGE_KEY = "workshop.theme"

export class ToggleTheme extends Command.Service<ToggleTheme>()(
  "theme/ToggleTheme",
  { args: {}, success: Theme }
) {
  static readonly layer = this.toLayer(() =>
    Effect.sync((): Theme => {
      const root = document.documentElement
      const next: Theme = root.dataset.theme === "light" ? "dark" : "light"

      root.dataset.theme = next
      try {
        localStorage.setItem(STORAGE_KEY, next)
      } catch {
        // Storage can be blocked (private windows); the switch still applies to this page.
      }

      return next
    })
  )
}
