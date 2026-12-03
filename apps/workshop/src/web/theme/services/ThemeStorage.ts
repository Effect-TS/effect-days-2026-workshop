import type { Theme } from "#domain/Theme"
import { Context, Effect, Layer } from "effect"

/** Where the chosen theme is kept. `index.html` reads it before the first paint. */
const STORAGE_KEY = "workshop.theme"

/** The Dashboard's light or dark theme, remembered in this browser. */
export class ThemeStorage extends Context.Service<
  ThemeStorage,
  {
    /**
     * Switches between light and dark (`data-theme` on <html>, which
     * `styles.css` reads) and remembers the choice. Succeeds with the theme
     * now showing.
     */
    readonly toggle: Effect.Effect<Theme>
  }
>()("theme/ThemeStorage") {
  static readonly layer = Layer.succeed(
    ThemeStorage,
    ThemeStorage.of({
      toggle: Effect.sync((): Theme => {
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
    })
  )
}
