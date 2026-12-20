import { BunRuntime } from "@effect/platform-bun"
import { Effect } from "effect"
import { appConfig, resolveChannels } from "../src/config.ts"

BunRuntime.runMain(
  appConfig.pipe(
    Effect.tap((cfg) => Effect.log(`config ok (port ${cfg.PORT}, env ${cfg.NODE_ENV})`)),
    Effect.tap((cfg) =>
      resolveChannels(cfg).pipe(Effect.flatMap((ch) => Effect.log(`channels: ${Object.keys(ch).join(", ")}`))),
    ),
    Effect.asVoid,
  ),
)
