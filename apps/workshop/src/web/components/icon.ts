import { Array } from "effect"
import type { Html } from "effect/ui/html"

/** One shape of a 24×24 stroke icon (Lucide's geometry). */
type Shape =
  | { readonly path: string }
  | { readonly circle: readonly [cx: number, cy: number, r: number] }
  | {
    readonly rect: readonly [
      x: number,
      y: number,
      width: number,
      height: number,
      rx: number
    ]
  }

const icons = {
  alert: [{ circle: [12, 12, 10] }, { path: "M12 8v4M12 16h.01" }],
  arrowDown: [{ path: "M12 5v14M19 12l-7 7-7-7" }],
  arrowUp: [{ path: "m5 12 7-7 7 7M12 19V5" }],
  chart: [{ path: "M3 3v18h18" }, { path: "M18 17V9M13 17V5M8 17v-3" }],
  chevronRight: [{ path: "m9 18 6-6-6-6" }],
  cloud: [{ path: "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" }],
  copy: [{ rect: [9, 9, 13, 13, 2] }, {
    path: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
  }],
  eraser: [
    {
      path:
        "m7 21-4.3-4.3a1 1 0 0 1 0-1.4l10-10a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L11 21"
    },
    { path: "M22 21H7M5 11l9 9" }
  ],
  external: [{
    path:
      "M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"
  }],
  eye: [{ path: "M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" }, {
    circle: [12, 12, 3]
  }],
  eyeOff: [
    {
      path:
        "M10.73 5.08A10.4 10.4 0 0 1 12 5c7 0 10 7 10 7a13.2 13.2 0 0 1-1.67 2.68"
    },
    {
      path: "M6.61 6.61A13.5 13.5 0 0 0 2 12s3 7 10 7a9.7 9.7 0 0 0 5.39-1.61"
    },
    { path: "M14.08 14.16a3 3 0 0 1-4.24-4.24" },
    { path: "m2 2 20 20" }
  ],
  key: [{ circle: [7.5, 15.5, 5.5] }, { path: "m21 2-9.6 9.6" }, {
    path: "m15.5 7.5 3 3L22 7l-3-3"
  }],
  list: [{ path: "M8 6h13M8 12h13M8 18h13" }, {
    path: "M3 6h.01M3 12h.01M3 18h.01"
  }],
  lock: [{ rect: [3, 11, 18, 11, 2] }, { path: "M7 11V7a5 5 0 0 1 10 0v4" }],
  message: [{
    path: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"
  }],
  moon: [{ path: "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" }],
  pencil: [{ path: "M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" }, {
    path: "m15 5 4 4"
  }],
  play: [{
    path:
      "M6 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L7.5 3.64A1 1 0 0 0 6 4.5z"
  }],
  plus: [{ path: "M12 5v14M5 12h14" }],
  presentation: [{ path: "M2 3h20" }, {
    path: "M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"
  }, { path: "m7 21 5-5 5 5" }],
  qr: [
    { rect: [3, 3, 7, 7, 1] },
    { rect: [14, 3, 7, 7, 1] },
    { rect: [3, 14, 7, 7, 1] },
    { path: "M14 14h3v3M21 14v.01M17 21h4v-4M14 18v3" }
  ],
  radio: [
    { circle: [12, 12, 2] },
    {
      path:
        "M16.24 7.76a6 6 0 0 1 0 8.49M7.76 16.24a6 6 0 0 1 0-8.49M19.07 4.93a10 10 0 0 1 0 14.14M4.93 19.07a10 10 0 0 1 0-14.14"
    }
  ],
  rotate: [{ path: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" }, {
    path: "M3 3v5h5"
  }],
  square: [{ rect: [5, 5, 14, 14, 2] }],
  sun: [
    { circle: [12, 12, 4] },
    {
      path:
        "M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"
    }
  ],
  trash: [{
    path:
      "M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"
  }],
  users: [
    { path: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" },
    { circle: [9, 7, 4] },
    { path: "M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" }
  ],
  userMinus: [{ path: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" }, {
    circle: [9, 7, 4]
  }, { path: "M22 11h-6" }],
  x: [{ path: "M18 6 6 18M6 6l12 12" }]
} satisfies globalThis.Record<string, ReadonlyArray<Shape>>

export type IconName = keyof typeof icons

/**
 * A decorative stroke icon in the text colour around it, 16px unless a
 * `size-*` class says otherwise. Chain `.class(...)` onto the result.
 */
export const icon = <M>(h: Html.H<M>, name: IconName) =>
  h.svg
    .class("size-4 shrink-0")
    .attrs({
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.75",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true"
    })
    .children(Array.map(icons[name], (shape: Shape) => drawShape(h, shape)))

function drawShape<M>(h: Html.H<M>, shape: Shape) {
  if ("path" in shape) {
    return h.path.attr("d", shape.path)
  } else if ("circle" in shape) {
    const [cx, cy, r] = shape.circle
    return h.circle.attrs({ cx: String(cx), cy: String(cy), r: String(r) })
  } else {
    const [x, y, width, height, rx] = shape.rect
    return h.rect.attrs({
      x: String(x),
      y: String(y),
      width: String(width),
      height: String(height),
      rx: String(rx)
    })
  }
}
