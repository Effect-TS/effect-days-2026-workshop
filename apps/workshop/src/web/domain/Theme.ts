import { Schema } from "effect"

/** The Dashboard's colour scheme (`data-theme` on <html>, which `styles.css` reads). */
export const Theme = Schema.Literals(["light", "dark"])
export type Theme = typeof Theme.Type
