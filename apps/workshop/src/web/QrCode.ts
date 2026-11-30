import { encode } from "uqr"

export interface QrMatrix {
  readonly size: number
  readonly cells: ReadonlyArray<{ readonly x: number; readonly y: number }>
}

/** Encodes a URL into a QR code matrix in the browser using `uqr`. */
export function encodeQrMatrix(text: string): QrMatrix {
  const { data, size } = encode(text, { ecc: "M", border: 2 })
  const cells: Array<{ readonly x: number; readonly y: number }> = []
  for (let y = 0; y < size; y++) {
    const row = data[y]
    if (!row) continue
    for (let x = 0; x < size; x++) {
      if (row[x]) {
        cells.push({ x, y })
      }
    }
  }
  return { size, cells }
}
