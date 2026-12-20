import { BunRuntime } from "@effect/platform-bun"
import { FcmTransport } from "@notifkit/provider-fcm"
import { SmtpTransport } from "@notifkit/provider-smtp"
import { WebPushTransport } from "@notifkit/provider-web-push"
import { WhatsAppTransport } from "@notifkit/provider-whatsapp"
import { Data, Effect } from "effect"
import { NotifkitServer, type Transport } from "notifkit"
import { appConfig, reveal, resolveChannels } from "./config.ts"
import { WebhookTransport } from "./transports/webhook.ts"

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

  const ch = yield* resolveChannels(cfg)
  const providers: Transport[] = []
  if (ch.smtp)
    providers.push(
      new SmtpTransport({
        smtp: {
          host: ch.smtp.host,
          port: ch.smtp.port,
          secure: ch.smtp.secure,
          auth: { user: ch.smtp.user, pass: ch.smtp.pass },
          pool: true,
        },
        from: ch.smtp.from,
      }),
    )
  if (ch.fcm) providers.push(new FcmTransport({ serviceAccountJson: ch.fcm.serviceAccountJson }))
  if (ch.webPush)
    providers.push(
      new WebPushTransport({
        vapidSubject: ch.webPush.subject,
        vapidPublicKey: ch.webPush.publicKey,
        vapidPrivateKey: ch.webPush.privateKey,
      }),
    )
  if (ch.whatsapp)
    providers.push(new WhatsAppTransport({ phoneNumberId: ch.whatsapp.phoneNumberId, accessToken: ch.whatsapp.accessToken }))
  if (ch.webhook) providers.push(new WebhookTransport(ch.webhook))
  yield* Effect.logInfo(`channels enabled: ${Object.keys(ch).join(", ")}`)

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
          providers,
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
