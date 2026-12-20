# notifkit on Railway

Unofficial [Railway](https://railway.com) template for [notifkit](https://notifkit.dev), self-hosted notification infrastructure (email, SMS, push, webhook, WhatsApp). It deploys notifkit with Postgres and Redis and delivers over the channels you configure. The app runs on [Bun](https://bun.sh) and is configured with [Effect](https://effect.website).

[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/deploy/notifkit)

**What it does, variables, dashboard login, first project, custom domain and troubleshooting: see [RAILWAY_DESC.md](./RAILWAY_DESC.md)** (the same text is used as the template description on Railway).

## Local Development

Requires Bun 1.4.5, Postgres and Redis (`maxmemory-policy noeviction`).

```bash
bun install
cp .env.example .env     # fill in values
bun run check-env        # validate config
bun run build && bun start
bun test && bun run typecheck
```

## Channels

Each group is optional; set all variables of a group to enable it. At least one is required, and a half-filled group fails at startup (`bun run check-env` shows what is enabled).

| Channel | notifkit channel | Variables | Contact `target` |
|---|---|---|---|
| Email | `email` | `SMTP_HOST` `SMTP_USER` `SMTP_PASS` `SMTP_FROM` | email address |
| Mobile push (iOS/Android) | `push` | `FCM_SERVICE_ACCOUNT_JSON` | FCM registration token |
| Web push | `push` | `VAPID_SUBJECT` `VAPID_PUBLIC_KEY` `VAPID_PRIVATE_KEY` | browser push subscription JSON |
| WhatsApp | `whatsapp` | `WHATSAPP_PHONE_NUMBER_ID` `WHATSAPP_ACCESS_TOKEN` | E.164 phone number |
| Webhook | `webhook` | `WEBHOOK_ENABLED=true` (+ optional `WEBHOOK_SIGNING_SECRET`) | `https://` endpoint URL |

FCM and web push share `push`; delivery routes by target format (token vs subscription JSON), so register both kinds as `push` contacts.

**WhatsApp:** free-form text (`content.text`) only works inside Meta's 24-hour customer-service window. Cold, business-initiated sends need approved message templates, which the provider does not build.

**Webhook:** same contract as the [notifkit webhook recipe](https://notifkit.dev/docs/packages/webhook), plus guards. The target must be a public `https://` URL (private/loopback hosts and redirects are refused). Body is `{ id, ...template content }`, so a chat app's incoming-webhook JSON (e.g. `msg_type`, `content`) goes straight in the template content. `id` is the task id, stable across retries: dedupe on it. With `WEBHOOK_SIGNING_SECRET`, requests carry `X-Signature: sha256=<hex HMAC-SHA256 of the raw body>`; verify with a constant-time compare:

```ts
const expected = "sha256=" + createHmac("sha256", secret).update(rawBody).digest("hex")
const ok = sig.length === expected.length && timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
```

404/410 deactivates the contact, 429 is throttled, 5xx and network errors retry, other 4xx fail permanently. A 200 whose JSON body has a non-zero `code` counts as a failure.

## Scripts

| Script | Purpose |
|---|---|
| `bun run bootstrap` | create the first project (`NOTIFKIT_URL`, `ADMIN_API_KEY`) |
| `bun run migrate` | run migrations (pre-deploy command when scaling past one replica) |
| `bun run check-env` | validate config without starting the server |

## Project Layout

| Path | Purpose |
|---|---|
| `src/config.ts` | environment schema (Effect `Config` + `Schema`, secrets redacted) |
| `src/server.ts` | starts notifkit with the enabled transports; graceful shutdown |
| `src/transports/webhook.ts` | generic outbound webhook transport |
| `scripts/` | `migrate.ts`, `bootstrap.ts`, `check-env.ts` |
| `Dockerfile`, `railway.json` | image build and `/ready` healthcheck |

## Credits

All the heavy lifting is done by **notifkit**, created and maintained by [devkitshq](https://github.com/devkitshq). This template is an unofficial deployment wrapper, not affiliated with or endorsed by the notifkit authors, and it adds no notification logic of its own.

- notifkit: [notifkit.dev](https://notifkit.dev) · [source](https://github.com/devkitshq/notifkit) · [docs](https://notifkit.dev/docs/index.html) · [Railway guide](https://notifkit.dev/docs/deploy/railway)
- `@notifkit/provider-smtp` (SMTP transport, built on [nodemailer](https://nodemailer.com)), `provider-fcm`, `provider-web-push`, `provider-whatsapp`
- [Effect](https://effect.website) and [Bun](https://bun.sh)

If notifkit is useful to you, star the [notifkit repository](https://github.com/devkitshq/notifkit) and consider supporting its authors. Bugs in notifkit itself belong in [its issue tracker](https://github.com/devkitshq/notifkit/issues); this repo's issues are for the template only.

## License

MIT (see [LICENSE](./LICENSE)). notifkit is MIT licensed by its authors; its copyright and license terms remain theirs.
