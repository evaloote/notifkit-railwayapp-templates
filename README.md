# notifkit on Railway

Unofficial [Railway](https://railway.com) template for [notifkit](https://notifkit.dev), self-hosted notification infrastructure (email, SMS, push, webhook). It deploys notifkit with Postgres and Redis and sends email over any SMTP server. The app runs on [Bun](https://bun.sh) and is configured with [Effect](https://effect.website).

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
| `src/server.ts` | starts notifkit with the SMTP transport; graceful shutdown |
| `scripts/` | `migrate.ts`, `bootstrap.ts`, `check-env.ts` |
| `Dockerfile`, `railway.json` | image build and `/ready` healthcheck |

## Credits

All the heavy lifting is done by **notifkit**, created and maintained by [devkitshq](https://github.com/devkitshq). This template is an unofficial deployment wrapper, not affiliated with or endorsed by the notifkit authors, and it adds no notification logic of its own.

- notifkit: [notifkit.dev](https://notifkit.dev) · [source](https://github.com/devkitshq/notifkit) · [docs](https://notifkit.dev/docs/index.html) · [Railway guide](https://notifkit.dev/docs/deploy/railway)
- `@notifkit/provider-smtp` (SMTP transport, built on [nodemailer](https://nodemailer.com))
- [Effect](https://effect.website) and [Bun](https://bun.sh)

If notifkit is useful to you, star the [notifkit repository](https://github.com/devkitshq/notifkit) and consider supporting its authors. Bugs in notifkit itself belong in [its issue tracker](https://github.com/devkitshq/notifkit/issues); this repo's issues are for the template only.

## License

MIT (see [LICENSE](./LICENSE)). notifkit is MIT licensed by its authors; its copyright and license terms remain theirs.
