# HEMS

Hospital Equipment Management System API and installable web app.

## Backend

```sh
cd Backend
pnpm install
cp .env.example .env
pnpm build
pnpm test
pnpm dev
```

The backend requires MongoDB. Set `REDIS_URL` to enable scheduled SLA escalation; production startup requires Redis. During local development without Redis, the API logs that SLA escalation is disabled.

To create the first organisation and administrator, set `HOSPITAL_NAME` and run `pnpm org:create`; then set `ORGANISATION_ID`, `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` and run `pnpm admin:create`.

## Web PWA

```sh
cd Frontend
pnpm install
pnpm dev
```

Set `VITE_API_BASE` if the API is not at `http://localhost:4000/v1`. The app supports QR camera scans, manual asset ID entry, offline scan caching/queueing, fault reports, and work-order actions by role.

Build with `pnpm build`. Run the browser flow with `pnpm test:e2e` (install the Playwright Chromium browser if needed).
