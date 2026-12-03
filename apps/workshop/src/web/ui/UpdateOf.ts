import type { Component } from "effect/ui"

/**
 * `$` in a component's `update`, named from its definition.
 *
 * NOTE: A component split by role exports its `update` from its own file. The
 * type TypeScript infers for that export uses Effect UI's unexported
 * `UpdateBase`, which a declaration can't name (TS4023), so `update.ts`
 * annotates `$` with this alias instead.
 */
export type UpdateOf<Def> =
  Def extends Component.Definition<
    infer _Name,
    infer Props,
    infer Model,
    infer Message,
    infer Events,
    infer _Elements,
    infer Queries,
    infer _Receives,
    infer _Slots,
    infer _Reads,
    infer _Shares,
    infer _Collected,
    infer _SharedKey,
    infer _Children
  >
    ? Component.Update<Model, Message, Events, Props, Queries>
    : never
