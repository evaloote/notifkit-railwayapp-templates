import { Config, Effect, Redacted, Schema } from "effect"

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
  SMTP_HOST: Schema.NonEmptyString,
  SMTP_PORT: Port.pipe(Schema.withDecodingDefaultKey(Effect.succeed("587"))),
  SMTP_SECURE: Schema.Literals(["true", "false"]).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed("false" as const)),
  ),
  SMTP_USER: Schema.Redacted(Schema.NonEmptyString),
  SMTP_PASS: Schema.Redacted(Schema.NonEmptyString),
  SMTP_FROM: Schema.NonEmptyString,
})

export type AppConfig = typeof AppConfigSchema.Type

export const appConfig: Config.Config<AppConfig> = Config.schema(AppConfigSchema)

/** Unwrap a redacted value at the one place a library needs the raw string. */
export const reveal = Redacted.value
