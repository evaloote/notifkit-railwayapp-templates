import { createHmac, timingSafeEqual } from "node:crypto"
import { describe, expect, test } from "bun:test"
import type { NotificationDispatchedPayload } from "notifkit"
import { WebhookTransport } from "../src/transports/webhook.ts"

const task = (destination: string | undefined, content: Record<string, unknown>) =>
  ({
    taskId: "t1",
    recipientId: "u1",
    channel: "webhook",
    destination,
    deliveryOptions: { maxAttempts: 3, timeoutMs: 1000 },
    renderedContent: { content },
  }) as unknown as NotificationDispatchedPayload

const mock = (status: number, body = "", headers: Record<string, string> = {}) => {
  const calls: { url: string; init: RequestInit }[] = []
  const fetch = (async (url: URL, init: RequestInit) => {
    calls.push({ url: String(url), init })
    return new Response(body, { status, headers })
  }) as unknown as typeof globalThis.fetch
  return { calls, fetch }
}

describe("WebhookTransport", () => {
  test("accepts https public URLs only", () => {
    const t = new WebhookTransport()
    expect(t.accepts("https://hooks.example.com/x")).toBe(true)
    for (const bad of ["http://hooks.example.com/x", "https://localhost/x", "https://127.0.0.1/x", "https://10.0.0.5/x", "https://169.254.169.254/", "https://u:p@a.com/", "not a url", '{"endpoint":"x"}'])
      expect(t.accepts(bad)).toBe(false)
  })
  test("posts {id, ...content} with providerMessageId = taskId", async () => {
    const m = mock(200)
    const r = await new WebhookTransport({ fetch: m.fetch }).send(task("https://a.com/h", { event: "x", id: "spoof", msg_type: "text" }))
    expect(r).toEqual({ success: true, providerMessageId: "t1" })
    expect(JSON.parse(String(m.calls[0]!.init.body))).toEqual({ id: "t1", event: "x", msg_type: "text" })
    expect((m.calls[0]!.init.headers as Record<string, string>)["x-signature"]).toBeUndefined()
  })
  test("signs raw body (docs verifier)", async () => {
    const m = mock(200)
    await new WebhookTransport({ fetch: m.fetch, signingSecret: "s3" }).send(task("https://a.com/h", { text: "x" }))
    const raw = String(m.calls[0]!.init.body)
    const sig = (m.calls[0]!.init.headers as Record<string, string>)["x-signature"]!
    const expected = Buffer.from(`sha256=${createHmac("sha256", "s3").update(raw).digest("hex")}`)
    expect(timingSafeEqual(Buffer.from(sig), expected)).toBe(true)
  })
  test("maps statuses", async () => {
    const send = (status: number, body = "") => new WebhookTransport({ fetch: mock(status, body).fetch }).send(task("https://a.com/h", { text: "x" }))
    expect(await send(500)).toMatchObject({ success: false, retryable: true })
    expect(await send(429)).toMatchObject({ throttled: true })
    expect(await send(404)).toMatchObject({ invalidToken: true, retryable: false })
    expect(await send(400)).toMatchObject({ retryable: false })
    expect(await send(200, '{"code":19001,"msg":"bad"}')).toMatchObject({ success: false, retryable: false })
    expect(await send(200, '{"code":0}')).toMatchObject({ success: true })
  })
  test("rejects missing/blocked destination", async () => {
    const t = new WebhookTransport()
    expect(await t.send(task(undefined, {}))).toMatchObject({ success: false, retryable: false })
    expect(await t.send(task("https://localhost/x", {}))).toMatchObject({ success: false, retryable: false })
  })
})
