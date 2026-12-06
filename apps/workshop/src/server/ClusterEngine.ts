import type { Layer } from "effect"
import type { SqlClient } from "effect/sql"
import { WorkflowEngine } from "effect/workflow"

/**
 * The persisted WorkflowEngine: Effect Cluster in one process, keeping the
 * workflow journal and its durable clocks in SQL. In the Durable Object, the
 * SqlClient is the object's own SQLite, next to the `polls` table.
 */
// TODO (Exercise 4, Step 1): replace this placeholder, which is still the
// in-memory engine, with `ClusterWorkflowEngine.layer` from `effect/cluster`,
// running on `SingleRunner.layer({ runnerStorage: "memory" })`. SingleRunner
// needs a `Digest` (`Digest.layerWebCrypto` from `effect/crypto`) and reads
// its ShardingConfig from the environment, which can fail with ConfigError.
// Set `entityMessagePollInterval` to "1 second": it's how often the engine
// looks for messages that are due, and the default is 10 seconds.
export const layer: Layer.Layer<
  WorkflowEngine.WorkflowEngine,
  never,
  SqlClient.SqlClient
> = WorkflowEngine.layerMemory
