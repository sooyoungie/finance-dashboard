# Vercel deployment guide

## Status: deployed

Everything in this guide has been executed. The live app is:

| Piece | URL / value |
|---|---|
| Web app | https://finance-dashboard-web-teal.vercel.app |
| API | https://finance-dashboard-api-zeta.vercel.app |
| API health | https://finance-dashboard-api-zeta.vercel.app/api/v1/health |
| Neon project | `spring-dew-37912210` (pooled endpoint, ap-southeast-1) |
| Migrations | applied (`prisma migrate deploy`) |
| Demo account | seeded (`demo@example.com` / `Demo1234!`) |

Verified: login works from the live web app, CORS preflight returns the web
origin with credentials, the cron endpoint returns 200 with the secret and 401
without it, and account registration succeeds.

## Live deployment (current)

| Piece | URL / value |
|---|---|
| Web app | https://finance-dashboard-web-teal.vercel.app |
| API | https://finance-dashboard-api-zeta.vercel.app |
| API health | https://finance-dashboard-api-zeta.vercel.app/api/v1/health |
| Vercel team | `tqq1` (hobby) |
| Neon project | `spring-dew-37912210` (AWS ap-southeast-1, pooled) |
| Demo login | `demo@example.com` / `Demo1234!` |

Swagger docs are disabled in production (`NODE_ENV=production`); run the API
locally (`npm run dev` in `apps/api`) and open `http://localhost:3000/docs`.

The Vercel projects are linked to this checkout (`apps/api/.vercel`,
`apps/web/.vercel`, both scoped to `tqq1`), so redeploying is:

```powershell
# API (builds the CJS bundle via the npm build script)
cd apps/api
npm install --no-save esbuild
npm run build
vercel deploy --prod --yes --scope tqq1

# Web
cd ../apps/web
vercel deploy --prod --yes --scope tqq1
```

Environment variables (Production) are already set on both projects; update
them with `vercel env add <NAME> production --scope tqq1` (value on stdin).

## Deployment architecture

- The API ships as a single CJS bundle (`dist/server.cjs`) produced by
  `esbuild --bundle --minify`. NestJS 12 deps are ESM-only, which Vercel's
  CJS lambda loader rejects, hence the bundle. `@fastify/static`,
  `@nestjs/microservices`, `@nestjs/websockets`, `argon2` and
  `swagger-ui-dist` stay external.
- `apps/api/vercel.json` routes all traffic to `dist/server.cjs`.
- The web app is a standard Angular build (`dist/web/browser`); the API base
  URL is hardcoded in `apps/web/src/environments/environment.prod.ts` and
  must match the live API origin.

## 1. Database (Neon)

1. Create a Neon project (region closest to your users, e.g. `aws-ap-southeast-1`).
2. Copy the pooled connection string, e.g.
   `postgresql://user:pass@ep-xxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`.
3. Apply migrations from your machine:

   ```powershell
   cd apps/api
   $env:DATABASE_URL = "<neon pooled url>"
   npx prisma migrate deploy
   ```

## 2. API project on Vercel

1. `vercel link` inside `apps/api` (or create the project in the dashboard),
   name it e.g. `finance-dashboard-api`.
2. Set environment variables (Project > Settings > Environment Variables):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | Neon pooled connection string |
   | `JWT_SECRET` | long random string (`openssl rand -hex 32`) |
   | `WEB_ORIGIN` | `https://<web-app>.vercel.app` (add custom domains later, comma separated) |
   | `API_PREFIX` | `api/v1` |
   | `CRON_SECRET` | long random string |

3. Build settings: Root Directory `apps/api`, Build Command `npm run build`,
   Output Directory `dist` (the bundled `vercel.json` routes everything to
   `dist/main.js` via `@vercel/node`).
4. Deploy. Swagger docs then live at `https://<api>/docs`.

## 3. Web project on Vercel

1. `vercel link` inside `apps/web`, name it e.g. `finance-dashboard-web`.
2. Set environment variables used at build time:

   | Name | Value |
   |---|---|
   | `API_URL` | `https://<api-app>.vercel.app/api/v1` |

   `environment.prod.ts` reads the API base; if you keep the committed default,
   replace it with your real API URL before the first production build.
3. Build settings: Root Directory `apps/web`, Build Command `npm run build`,
   Output Directory `dist/web/browser`. Angular preset detects the rest.
4. Deploy, then log in with the demo account (step 4).

## 4. Demo seed on the hosted DB

Run once against Neon (it creates `demo@example.com` / `Demo1234!`):

```powershell
cd apps/api
$env:DATABASE_URL = "<neon pooled url>"
npm run seed:demo
```

## 5. Recurring rules cron

Root `vercel.json` registers an hourly cron hitting
`POST /api/v1/recurring/cron/run`. Vercel automatically sends the
`Authorization: Bearer <CRON_SECRET>` header when the deployment has a
`CRON_SECRET` env var; the endpoint fails closed (401) when it is unset or
wrong. The in-process hourly timer still runs on the API instance but is
harmless (rules advance by `nextRunOn`, so a second run creates nothing).

## 6. Post-deploy checks

- `GET https://<api>/api/v1/health` returns 200.
- Login from the web app works (CORS + cookies: refresh uses `credentials:
  'include'`, so WEB_ORIGIN must exactly match the browser origin, scheme and
  port included).
- The refresh cookie is `SameSite=None; Secure` in production because the web
  app and the API are on separate `vercel.app` sites; a `SameSite=Lax` cookie is
  never sent on a cross-site `/auth/refresh`, which logged users out on reload.
  If both apps ever share one site, set `COOKIE_SAMESITE=lax` on the API.
- Add a transaction, attach a receipt (max 5 MB, stored in Postgres), confirm
  the thumbnail appears in the ledger.
- Check Vercel dashboard > Cron: `recurring-cron` shows hourly successes.

## Notes and limits

- Attachments live in Postgres (`attachments.data bytea`, 5 MB cap). Neon
  storage billing applies; if receipts grow past a few hundred MB, move to a
  blob store (Vercel Blob / S3) and keep the same API shape.
- Serverless cold starts: the API boots Prisma on each invocation; the pooled
  Neon endpoint avoids connection exhaustion.
- BigInt money is serialized as strings end to end; no change needed.
