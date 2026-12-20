import { createHmac } from "node:crypto"
import type { DeliveryResult, NotificationDispatchedPayload, Transport } from "notifkit"

export interface WebhookTransportOptions {
  /** When set, every request carries `X-Signature: sha256=<hex HMAC-SHA256 of the raw body>`. */
  readonly signingSecret?: string
  readonly timeoutMs?: number
  /** Allow http:// and private/loopback hosts. For tests and local development only. */
  readonly allowInsecure?: boolean
  readonly limits?: { limit: number; windowSeconds: number }
  readonly fetch?: typeof fetch
}

const PRIVATE_HOST =
  /^(localhost|.*\.localhost|.*\.internal|.*\.local|0\.0\.0\.0|127\.[\d.]+|10\.[\d.]+|192\.168\.[\d.]+|172\.(1[6-9]|2\d|3[01])\.[\d.]+|169\.254\.[\d.]+|\[?(::1?|f[cd][0-9a-f]{2}:.*|fe80:.*)\]?)$/i

/** Parse a destination into a URL that is safe to call, or undefined. */
export const parseWebhookUrl = (destination: string, allowInsecure = false): URL | undefined => {
  let url: URL
  try {
    url = new URL(destination)
  } catch {
    return undefined
  }
  if (allowInsecure) return url.protocol === "http:" || url.protocol === "https:" ? url : undefined
  if (url.protocol !== "https:" || url.username || url.password) return undefined
  return PRIVATE_HOST.test(url.hostname) ? undefined : url
}

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined)

/**
 * Generic outbound webhook, the recipe from https://notifkit.dev/docs/packages/webhook
 * with extras: https-only public hosts (SSRF guard), no redirects, a per-task
 * timeout, and 200-with-error-code detection.
 *
 * The contact target is the endpoint URL. The body is `{ id, ...renderedContent }`;
 * `id` is the task id and is stable across retries, so receivers should dedupe on it.
 */
export class WebhookTransport implements Transport {
  readonly channel = "webhook" as const
  readonly limits: { limit: number; windowSeconds: number }
  private readonly secret: string | undefined
  private readonly timeoutMs: number | undefined
  private readonly allowInsecure: boolean
  private readonly doFetch: typeof fetch

  constructor(opts: WebhookTransportOptions = {}) {
    this.secret = opts.signingSecret
    this.timeoutMs = opts.timeoutMs
    this.allowInsecure = opts.allowInsecure ?? false
    this.limits = opts.limits ?? { limit: 50, windowSeconds: 1 }
    this.doFetch = opts.fetch ?? fetch
  }

  accepts(destination: string): boolean {
    return parseWebhookUrl(destination, this.allowInsecure) !== undefined
  }

  async send(task: NotificationDispatchedPayload): Promise<DeliveryResult> {
    if (!task.destination) return { success: false, retryable: false, error: "No destination URL on task" }
    const url = parseWebhookUrl(task.destination, this.allowInsecure)
    if (!url) return { success: false, retryable: false, error: "Destination is not an allowed https URL" }

    const body = JSON.stringify({ ...task.renderedContent.content, id: task.taskId })

    const headers: Record<string, string> = { "content-type": "application/json" }
    if (this.secret) {
      headers["x-signature"] = `sha256=${createHmac("sha256", this.secret).update(body).digest("hex")}`
    }

    try {
      const res = await this.doFetch(url, {
        method: "POST",
        headers,
        body,
        redirect: "manual", // a redirect could point at an internal host
        signal: AbortSignal.timeout(this.timeoutMs ?? task.deliveryOptions.timeoutMs),
      })
      if (res.ok) {
        // Some chat webhooks answer 200 with an error code in the body; surface JSON `code`/`StatusCode` != 0.
        const text = await res.text().catch(() => "")
        const failure = bodyError(text)
        if (failure) return { success: false, retryable: false, error: failure }
        return { success: true, providerMessageId: task.taskId }
      }
      const error = `Webhook responded ${res.status}`
      if (res.status === 429) return { success: false, throttled: true, error }
      if (res.status === 404 || res.status === 410) return { success: false, invalidToken: true, retryable: false, error }
      return { success: false, retryable: res.status >= 500, error }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  }
}

const bodyError = (text: string): string | undefined => {
  if (!text.startsWith("{")) return undefined
  try {
    const j = JSON.parse(text) as Record<string, unknown>
    const code = j.code ?? j.StatusCode
    if (typeof code === "number" && code !== 0) return `Webhook error code ${code}: ${str(j.msg) ?? str(j.StatusMessage) ?? ""}`.trim()
  } catch {}
  return undefined
}
