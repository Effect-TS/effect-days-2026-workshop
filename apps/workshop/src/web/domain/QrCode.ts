import { Array } from "effect"
import { encode } from "uqr"

export interface QrMatrix {
  readonly size: number
  readonly cells: ReadonlyArray<{ readonly x: number; readonly y: number }>
}

/** Encodes a URL into a QR code matrix in the browser using `uqr`. */
export function encodeQrMatrix(text: string): QrMatrix {
  const { data, size } = encode(text, { ecc: "M", border: 2 })
  const cells = Array.flatMap(
    data,
    (row, y) => Array.flatMap(row, (dark, x) => (dark ? [{ x, y }] : []))
  )

  return { size, cells }
}
