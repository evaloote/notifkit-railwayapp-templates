import { BunRuntime } from "@effect/platform-bun"
import { Config, Data, Effect, Redacted, Schema } from "effect"
import { migrateDatabase } from "notifkit"

class MigrateError extends Data.TaggedError("MigrateError")<{ readonly cause: unknown }> {}

const dbUrl = Config.schema(Schema.Redacted(Schema.NonEmptyString), "DATABASE_URL")

/** Pre-deploy command when running more than one replica (AUTO_MIGRATE=false). */
BunRuntime.runMain(
  Effect.gen(function* () {
    const url = yield* dbUrl
    const schema = yield* Effect.tryPromise({
      try: () => migrateDatabase({ url: Redacted.value(url) }),
      catch: (cause) => new MigrateError({ cause }),
    })
    yield* Effect.log(`migrations applied to schema "${schema}"`)
  }),
)
