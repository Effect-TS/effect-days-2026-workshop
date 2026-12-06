// Data for the "thread" diagrams: a fiber tree drawn top-down (FiberParentThread.vue),
// with the current span's trace as a coloured thread running down every fork. One
// branch can be cut: on a given click its subtree drifts sideways and becomes its own
// trace. An "orphan" cut is an accident and leaves nothing behind; a "link" cut is on
// purpose and ties a dashed knot back to the parent (slide 4: `root: true` plus a span
// link). The colours are shared with slide 3's fiber lanes (FiberParentLanes.vue).

export const serviceColors: Record<string, string> = {
  PollTimer: "var(--brand)",
  WorkshopObject: "#2dd4bf",
  WorkshopRoom: "#60a5fa",
  ResultsSink: "#f472b6",
  HttpClient: "#a78bfa"
}

export const threadColors = {
  trace: "var(--brand)",
  orphan: "#f87171",
  link: "#fbbf24"
} as const

export interface ThreadNode {
  readonly id: string
  readonly parent?: string
  /** Centre x and top y of the card, in the diagram's pixels. */
  readonly x: number
  readonly y: number
  readonly fiber: string
  readonly span: string
  readonly service: string
}

export interface ThreadCut {
  /** The node whose edge to its parent is cut; it moves with its whole subtree. */
  readonly node: string
  /** The click that makes the cut. */
  readonly at: number
  /** How far the subtree drifts. */
  readonly dx: number
  readonly dy?: number
  readonly kind: "orphan" | "link"
  /** Shown where the thread is cut, e.g. the call that cut it. */
  readonly label: string
  /** The new trace's id, shown on the drifted subtree. */
  readonly trace: string
  /** Which side of the cut its label sits on; right by default. */
  readonly labelSide?: "left" | "right"
}

export interface ThreadTree {
  readonly width: number
  readonly height: number
  readonly trace: string
  readonly nodes: ReadonlyArray<ThreadNode>
  readonly cut?: ThreadCut
}

export const CARD = { w: 280, h: 64 } as const

/**
 * Slide 4: a request starts a Timed Poll and returns; the run is cut off on purpose
 * as a new root, with a link back to the request.
 */
export const backgroundOwnRoot: ThreadTree = {
  width: 1136,
  height: 420,
  trace: "4bf92f35…4736",
  nodes: [
    {
      id: "start",
      x: 310,
      y: 10,
      fiber: "fiber #1 · RPC · 10 ms",
      span: "TimedPolls.start",
      service: "WorkshopObject"
    },
    {
      id: "run",
      parent: "start",
      x: 310,
      y: 180,
      fiber: "fiber #2 · waitUntil fork",
      span: "PollTimer.run",
      service: "PollTimer"
    },
    {
      id: "activate",
      parent: "run",
      x: 160,
      y: 350,
      fiber: "fiber #2",
      span: "activatePoll",
      service: "WorkshopRoom"
    },
    {
      id: "deliver",
      parent: "run",
      x: 460,
      y: 350,
      fiber: "fiber #2 · 60 s later",
      span: "ResultsSink.deliver",
      service: "ResultsSink"
    }
  ],
  cut: {
    node: "run",
    at: 1,
    dx: 520,
    kind: "link",
    labelSide: "left",
    label: "root: true",
    trace: "7d02b6e1…3c95"
  }
}
