# Deploy and Host notifkit on Railway

[notifkit](https://notifkit.dev) is self-hosted notification infrastructure: one API call delivers to email, SMS, push and webhook, routed by user preferences, quiet hours and consent. This template deploys notifkit with Postgres and Redis, sending email through any SMTP server.

## About Hosting notifkit

notifkit is an HTTP API plus background workers. Messages move through Redis streams and are stored in Postgres. The template runs everything in one container, migrates the database on start, validates its config at boot, and drains in-flight sends on redeploy. It also serves an admin dashboard at `/admin`.

## Common Use Cases

- Transactional email (receipts, password resets, alerts) through your own SMTP relay
- Per-user preferences, quiet hours and unsubscribe handling out of the box
- One notification API shared by several apps, with scheduled and workflow sends

## Dependencies for notifkit Hosting

### Deployment Dependencies

- PostgreSQL and Redis: provisioned and wired by the template. Redis runs with `maxmemory-policy noeviction`; any other policy silently drops queued messages.
- An SMTP server (SES, SendGrid, Postmark, Mailgun, Brevo, Gmail or your own).
- Fill in at deploy: `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` and `ADMIN_EMAIL`. Everything else is preset or generated, including `ADMIN_PASSWORD` and `ADMIN_API_KEY`.

### Implementation Details

**1. Open the dashboard.** Go to `https://<your-domain>/admin` and sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD` (copy the password from the service's Variables tab). The admin user is created once, on first start. Changing these variables later does not update it.

**2. Create a project and API key.** Use `ADMIN_API_KEY` from Variables:

```bash
curl -X POST https://<your-domain>/v1/projects \
  -H "Authorization: Bearer $ADMIN_API_KEY" \
  -H "Content-Type: application/json" -d '{"name":"production"}'
```

The response holds the project key (`nk_live_...`). Send it as `Authorization: Bearer <key>`, and see the [quickstart](https://notifkit.dev/docs/quickstart.html) and [API reference](https://notifkit.dev/api-reference/index.html).

**3. Use a custom domain.**
1. Service → Settings → Networking → Custom Domain, enter the domain (e.g. `notify.example.com`).
2. Add the DNS record Railway shows at your DNS provider (usually a `CNAME`; use `ALIAS`/`ANAME` or CNAME flattening for an apex domain). Wait until Railway shows the domain as verified and issues the certificate.
3. Set `PUBLIC_URL=https://notify.example.com`. It is used in unsubscribe links and provider webhooks, so it must match the domain people actually reach. Redeploy.
4. Optionally remove the `*.up.railway.app` domain.

**Notes.**
- Never rotate `UNSUBSCRIBE_SECRET`: existing unsubscribe links stop working.
- Leave `PORT` unset. If the public URL says "Application failed to respond", the domain's target port differs from the port in the log line `notifkit listening on 0.0.0.0:<port>`. Fix it under Networking.
- More than one replica: set `AUTO_MIGRATE=false` and the pre-deploy command `bun run migrate`.
- Health check: `GET /ready`.

## Why Deploy notifkit on Railway?

Railway is a singular platform to deploy your infrastructure stack. Railway will host your infrastructure so you don't have to deal with configuration, while allowing you to vertically and horizontally scale it.

By deploying notifkit on Railway, you are one step closer to supporting a complete full-stack application with minimal burden. Host your servers, databases, AI agents, and more on Railway.

Credit: notifkit is created by [devkitshq](https://github.com/devkitshq) (MIT). This template is an unofficial wrapper, not affiliated with the notifkit authors. Source: https://github.com/evaloote/notifkit-railway-template
