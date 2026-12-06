import { Layer } from "effect"
import { ClusterWorkflowEngine, SingleRunner } from "effect/cluster"
import { Digest } from "effect/crypto"
import type { SqlClient } from "effect/sql"
import type { WorkflowEngine } from "effect/workflow"

/**
 * The persisted WorkflowEngine: Effect Cluster in one process, keeping the
 * workflow journal and its durable clocks in SQL. In the Durable Object, the
 * SqlClient is the object's own SQLite, next to the `polls` table.
 */
export const layer: Layer.Layer<
  WorkflowEngine.WorkflowEngine,
  never,
  SqlClient.SqlClient
> = ClusterWorkflowEngine.layer.pipe(
  Layer.provide(
    SingleRunner.layer({
      // One Durable Object is one runner, so there are no shard locks to share.
      runnerStorage: "memory",
      // How often the engine looks for messages that are due, such as a
      // durable clock. The default is 10 seconds, late for a 10-second poll.
      shardingConfig: { entityMessagePollInterval: "1 second" }
    })
  ),
  Layer.provide(Digest.layerWebCrypto),
  // SingleRunner reads its ShardingConfig from the environment.
  Layer.orDie
)
