import type { Html } from "effect/ui/html"

/** A `// label` section heading in effect.website's style, with optional trailing content. */
export const SectionHeading = <M>(h: Html.H<M>, text: string) =>
  h.div.class("mb-3 flex items-center justify-between gap-2").children(
    h.h3.class("eyebrow font-normal").children(text)
  )
