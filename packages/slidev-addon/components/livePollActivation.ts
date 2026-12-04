// No imports, so it can be copied into a deck next to `LivePoll.vue`.
//
// Slidev renders a slide in several places at once. Print and export pages
// use the "slide" render context too, so print mode is checked on its own.

export interface SlideRendering {
  readonly renderContext: string
  readonly printMode: boolean
}

export function shouldActivatePoll(rendering: SlideRendering): boolean {
  if (rendering.printMode) return false

  return rendering.renderContext === "slide" ||
    rendering.renderContext === "presenter"
}
