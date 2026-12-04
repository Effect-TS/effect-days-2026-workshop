// Data for SequenceDiagram.vue: lanes are services, calls are arrows between them.
export interface Lane {
  readonly name: string
  readonly sub: string
  readonly x: number
  readonly color: string
  readonly isNew?: boolean
}
export interface Call {
  readonly at: number
  readonly from: number
  readonly to: number
  readonly y: number
  readonly label: string
  readonly color: string
  readonly back?: boolean
}
export interface Wait {
  readonly at: number
  readonly x: number
  readonly y: number
  readonly height: number
  readonly label: string
}
export interface Note {
  readonly at: number
  readonly x: number
  readonly y: number
  readonly text: string
}
export interface Outside {
  readonly from: number
  readonly to: number
  readonly label: string
}
