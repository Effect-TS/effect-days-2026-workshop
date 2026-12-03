import { Theme } from "#domain/Theme"
import { Effect } from "effect"
import { Command } from "effect/ui"

/** Where the chosen theme is kept. `index.html` reads it before the first paint. */
const STORAGE_KEY = "workshop.theme"

/**
 * Switches the Dashboard between light and dark (`data-theme` on <html>,
 * which `styles.css` reads) and remembers the choice in this browser.
 * Succeeds with the theme now showing. Every Dashboard page offers it, and
 * none depends on which theme is showing, so each runs it with
 * `Command.asNoop`.
 */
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
