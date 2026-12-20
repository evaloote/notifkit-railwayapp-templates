import { describe, expect, test } from "bun:test"
import { ConfigProvider, Effect, Exit, Redacted } from "effect"
import { appConfig } from "../src/config.ts"

const base = {
  DATABASE_URL: "postgres://u:p@h:5432/d",
  REDIS_URL: "redis://h:6379?family=0",
  PUBLIC_URL: "https://x.up.railway.app",
  UNSUBSCRIBE_SECRET: "0123456789abcdef0123",
  ADMIN_API_KEY: "admin-key",
  SMTP_HOST: "smtp.example.com",
  SMTP_USER: "user",
  SMTP_PASS: "pass",
  SMTP_FROM: "Acme <n@example.com>",
}

const run = (env: Record<string, string>) =>
  Effect.runPromiseExit(appConfig.pipe(Effect.provide(ConfigProvider.layer(ConfigProvider.fromEnv({ env })))))

describe("appConfig", () => {
  test("decodes with defaults and redacts secrets", async () => {
    const exit = await run(base)
    expect(Exit.isSuccess(exit)).toBe(true)
    if (Exit.isSuccess(exit)) {
      expect(exit.value.PORT).toBe(3000)
      expect(exit.value.SMTP_PORT).toBe(587)
      expect(exit.value.NODE_ENV).toBe("production")
      expect(Redacted.value(exit.value.ADMIN_API_KEY)).toBe("admin-key")
      expect(String(exit.value.UNSUBSCRIBE_SECRET)).not.toContain("0123456789")
    }
  })
  test("rejects short UNSUBSCRIBE_SECRET", async () => {
    expect(Exit.isFailure(await run({ ...base, UNSUBSCRIBE_SECRET: "short" }))).toBe(true)
  })
  test("rejects missing DATABASE_URL", async () => {
    const { DATABASE_URL: _, ...rest } = base
    expect(Exit.isFailure(await run(rest))).toBe(true)
  })
})
