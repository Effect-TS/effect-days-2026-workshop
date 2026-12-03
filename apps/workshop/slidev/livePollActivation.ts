/**
 * When `<LivePoll>` may activate its Poll (ADR 0005).
 *
 * Slidev renders a slide in several places at once: the play view, the
 * presenter view, the presenter's next-slide preview, the overview, and the
 * print and export pages. Only the play and presenter views mean the
 * Facilitator has reached the slide. Print and export pages use the "slide"
 * render context too, so print mode is checked on its own.
 *
 * This file has no imports so it can be copied into a deck next to
 * `LivePoll.vue`.
 */

/** How Slidev is rendering the slide: `useSlideContext().$renderContext` and `useNav().isPrintMode`. */
export interface SlideRendering {
  /** Slidev's `RenderContext`: "slide", "presenter", "previewNext", "overview" or "none". */
  readonly renderContext: string
  readonly printMode: boolean
}

/** Whether entering the slide in this rendering should activate the Poll. */
export function shouldActivatePoll(rendering: SlideRendering): boolean {
  if (rendering.printMode) return false

  return rendering.renderContext === "slide" ||
    rendering.renderContext === "presenter"
}
