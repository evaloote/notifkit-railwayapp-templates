import { BunRuntime } from "@effect/platform-bun"
import { SmtpTransport } from "@notifkit/provider-smtp"
import { Data, Effect } from "effect"
import { NotifkitServer } from "notifkit"
import { appConfig, reveal } from "./config.ts"

class NotifkitError extends Data.TaggedError("NotifkitError")<{
  readonly phase: "start" | "stop"
  readonly cause: unknown
}> {}

const program = Effect.gen(function* () {
  const cfg = yield* appConfig

  // notifkit reads these two from process.env itself.
  process.env.UNSUBSCRIBE_SECRET = reveal(cfg.UNSUBSCRIBE_SECRET)
  process.env.ADMIN_API_KEY = reveal(cfg.ADMIN_API_KEY)
  process.env.PUBLIC_URL = cfg.PUBLIC_URL
  process.env.HOST = cfg.HOST

  const smtp = new SmtpTransport({
    smtp: {
      host: cfg.SMTP_HOST,
      port: cfg.SMTP_PORT,
      secure: cfg.SMTP_SECURE === "true",
      auth: { user: reveal(cfg.SMTP_USER), pass: reveal(cfg.SMTP_PASS) },
      pool: true,
    },
    from: cfg.SMTP_FROM,
  })

  const server = yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: async () => {
        const s = new NotifkitServer({
          services: ["all"],
          port: cfg.PORT,
          nodeEnv: cfg.NODE_ENV,
          logLevel: cfg.LOG_LEVEL,
          databaseUrl: reveal(cfg.DATABASE_URL),
          redisUrl: reveal(cfg.REDIS_URL),
          autoMigrate: cfg.AUTO_MIGRATE === "true",
          providers: [smtp],
        })
        // notifkit installs its own SIGTERM handler that calls stop() then exits,
        // racing our finalizer. Make stop() idempotent so both share one drain.
        const stop = s.stop.bind(s)
        let stopping: Promise<void> | undefined
        s.stop = () => (stopping ??= stop())
        await s.start()
        return s
      },
      catch: (cause) => new NotifkitError({ phase: "start", cause }),
    }),
    (s) =>
      Effect.tryPromise({
        try: () => s.stop(),
        catch: (cause) => new NotifkitError({ phase: "stop", cause }),
      }).pipe(Effect.orDie),
  )

  yield* Effect.logInfo(`notifkit listening on ${cfg.HOST}:${cfg.PORT}`)
  return yield* Effect.never.pipe(Effect.as(server))
})

BunRuntime.runMain(Effect.scoped(program))
