import { Config, Data, Effect, Redacted, Schema } from "effect"

const Port = Schema.NumberFromString.pipe(Schema.decodeTo(Schema.Int))

/**
 * All runtime settings, decoded once from the environment.
 * Secrets are `Redacted` so they never reach logs.
 */
export const AppConfigSchema = Schema.Struct({
  NODE_ENV: Schema.Literals(["development", "test", "production"]).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("production" as const)),
  ),
  HOST: Schema.String.pipe(Schema.withDecodingDefaultKey(Effect.succeed("0.0.0.0"))),
  PORT: Port.pipe(Schema.withDecodingDefaultKey(Effect.succeed("3000"))),
  DATABASE_URL: Schema.Redacted(Schema.NonEmptyString),
  REDIS_URL: Schema.Redacted(Schema.NonEmptyString),
  PUBLIC_URL: Schema.NonEmptyString,
  UNSUBSCRIBE_SECRET: Schema.Redacted(Schema.String.check(Schema.isMinLength(16))),
  ADMIN_API_KEY: Schema.Redacted(Schema.NonEmptyString),
  LOG_LEVEL: Schema.Literals(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("info" as const)),
  ),
  AUTO_MIGRATE: Schema.Literals(["true", "false"]).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("true" as const)),
  ),
  // Every channel group is optional; a group turns on only when all of its
  // required variables are set (see `resolveChannels`).
  SMTP_HOST: Schema.optionalKey(Schema.NonEmptyString),
  SMTP_PORT: Port.pipe(Schema.withDecodingDefaultKey(Effect.succeed("587"))),
  SMTP_SECURE: Schema.Literals(["true", "false"]).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("false" as const)),
  ),
  SMTP_USER: Schema.optionalKey(Schema.Redacted(Schema.NonEmptyString)),
  SMTP_PASS: Schema.optionalKey(Schema.Redacted(Schema.NonEmptyString)),
  SMTP_FROM: Schema.optionalKey(Schema.NonEmptyString),
  FCM_SERVICE_ACCOUNT_JSON: Schema.optionalKey(Schema.Redacted(Schema.NonEmptyString)),
  VAPID_SUBJECT: Schema.optionalKey(Schema.NonEmptyString),
  VAPID_PUBLIC_KEY: Schema.optionalKey(Schema.NonEmptyString),
  VAPID_PRIVATE_KEY: Schema.optionalKey(Schema.Redacted(Schema.NonEmptyString)),
  WHATSAPP_PHONE_NUMBER_ID: Schema.optionalKey(Schema.NonEmptyString),
  WHATSAPP_ACCESS_TOKEN: Schema.optionalKey(Schema.Redacted(Schema.NonEmptyString)),
  WEBHOOK_ENABLED: Schema.Literals(["true", "false"]).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("false" as const)),
  ),
  WEBHOOK_SIGNING_SECRET: Schema.optionalKey(Schema.Redacted(Schema.NonEmptyString)),
})

export type AppConfig = typeof AppConfigSchema.Type

export const appConfig: Config.Config<AppConfig> = Config.schema(AppConfigSchema)

/** Unwrap a redacted value at the one place a library needs the raw string. */
export const reveal = Redacted.value

export class ChannelConfigError extends Data.TaggedError("ChannelConfigError")<{
  readonly message: string
}> {}

export interface ChannelGroups {
  readonly smtp?: { host: string; port: number; secure: boolean; user: string; pass: string; from: string }
  readonly fcm?: { serviceAccountJson: string }
  readonly webPush?: { subject: string; publicKey: string; privateKey: string }
  readonly whatsapp?: { phoneNumberId: string; accessToken: string }
  readonly webhook?: { signingSecret?: string }
}

const rev = (v: Redacted.Redacted<string> | undefined) => (v === undefined ? undefined : reveal(v))

/**
 * Decide which channels are on. A group is enabled when all its required
 * variables are present; a half-filled group is an error (almost always a typo),
 * and so is having no channel at all.
 */
export const resolveChannels = (cfg: AppConfig): Effect.Effect<ChannelGroups, ChannelConfigError> =>
  Effect.gen(function* () {
    const partial = (name: string, vars: Record<string, unknown>) =>
      Effect.fail(
        new ChannelConfigError({
          message: `${name}: set all of ${Object.keys(vars).join(", ")} or none (missing: ${Object.entries(vars)
            .filter(([, v]) => v === undefined)
            .map(([k]) => k)
            .join(", ")})`,
        }),
      )
    const state = (vars: Record<string, unknown>) => {
      const set = Object.values(vars).filter((v) => v !== undefined).length
      return set === 0 ? "off" : set === Object.keys(vars).length ? "on" : "partial"
    }

    const groups: { -readonly [K in keyof ChannelGroups]: ChannelGroups[K] } = {}

    const smtpVars = { SMTP_HOST: cfg.SMTP_HOST, SMTP_USER: cfg.SMTP_USER, SMTP_PASS: cfg.SMTP_PASS, SMTP_FROM: cfg.SMTP_FROM }
    const smtp = state(smtpVars)
    if (smtp === "partial") return yield* partial("SMTP (email)", smtpVars)
    if (smtp === "on")
      groups.smtp = {
        host: cfg.SMTP_HOST!,
        port: cfg.SMTP_PORT,
        secure: cfg.SMTP_SECURE === "true",
        user: rev(cfg.SMTP_USER)!,
        pass: rev(cfg.SMTP_PASS)!,
        from: cfg.SMTP_FROM!,
      }

    const fcmVars = { FCM_SERVICE_ACCOUNT_JSON: cfg.FCM_SERVICE_ACCOUNT_JSON }
    if (state(fcmVars) === "on") groups.fcm = { serviceAccountJson: rev(cfg.FCM_SERVICE_ACCOUNT_JSON)! }

    const vapidVars = { VAPID_SUBJECT: cfg.VAPID_SUBJECT, VAPID_PUBLIC_KEY: cfg.VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY: cfg.VAPID_PRIVATE_KEY }
    const vapid = state(vapidVars)
    if (vapid === "partial") return yield* partial("Web Push", vapidVars)
    if (vapid === "on")
      groups.webPush = { subject: cfg.VAPID_SUBJECT!, publicKey: cfg.VAPID_PUBLIC_KEY!, privateKey: rev(cfg.VAPID_PRIVATE_KEY)! }

    const waVars = { WHATSAPP_PHONE_NUMBER_ID: cfg.WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN: cfg.WHATSAPP_ACCESS_TOKEN }
    const wa = state(waVars)
    if (wa === "partial") return yield* partial("WhatsApp", waVars)
    if (wa === "on")
      groups.whatsapp = { phoneNumberId: cfg.WHATSAPP_PHONE_NUMBER_ID!, accessToken: rev(cfg.WHATSAPP_ACCESS_TOKEN)! }

    if (cfg.WEBHOOK_ENABLED === "true") {
      const signingSecret = rev(cfg.WEBHOOK_SIGNING_SECRET)
      groups.webhook = signingSecret === undefined ? {} : { signingSecret }
    }

    if (Object.keys(groups).length === 0)
      return yield* Effect.fail(
        new ChannelConfigError({
          message: "No channel configured: set SMTP_*, FCM_SERVICE_ACCOUNT_JSON, VAPID_*, WHATSAPP_* or WEBHOOK_ENABLED=true",
        }),
      )
    return groups
  })
