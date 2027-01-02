# HEMS

**Hospital Equipment Management System** helps hospital teams register equipment, scan QR labels, report breakdowns, and manage repairs.

| Web app | API | Database |
| --- | --- | --- |
| React, TypeScript, Vite | Node.js, Express, TypeScript | MongoDB |

## What you can do

- **Admin:** review equipment and safety summaries, manage assets and locations, import or export XLSX files, add users, and assign repair work.
- **Engineer:** view assigned repair work, follow SLA deadlines, record repairs, and attach service evidence.
- **Nurse:** scan equipment, check its safety status, and report a breakdown.
- **All users:** view their profile and the in-app user guide.

The web app can cache QR scan results for offline viewing. Scans made offline are queued to sync when the connection returns.

## Run locally

### Requirements

- Node.js 20 or newer
- pnpm 9
- MongoDB
- Redis for SLA escalation jobs (optional in local development)

Install and start the API in one terminal:

```sh
cd Backend
pnpm install --frozen-lockfile
cp .env.example .env
```

Edit `Backend/.env` and set `JWT_SECRET` to a random value with at least 32 characters. The example connects to MongoDB at `127.0.0.1:27017`.

If Redis is not running locally, remove or comment out `REDIS_URL` in `Backend/.env`. The app will run without scheduled SLA escalation. Production requires Redis.

Then start the API:

```sh
pnpm dev
```

In a second terminal, start the web app:

```sh
cd Frontend
pnpm install --frozen-lockfile
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173). The API runs at `http://localhost:4000`; its health check is `http://localhost:4000/health`.

## Register a hospital

1. Choose **Register a hospital** on the sign-in screen.
2. Enter the hospital and contact details.
3. Create the first administrator account.

The administrator step can be resumed for 10 minutes. After that, start the registration again. Once complete, HEMS signs in the first administrator.

## Import assets from Excel

On **Asset registration**, an Admin can choose columns, download a matching XLSX template, fill it in, and upload it. HEMS shows the row count for confirmation before adding anything. Keep the selected header names in the first row. `name`, `building`, `department`, `location`, `category`, and `riskClass` are required.

| Column | Required | What to enter |
| --- | --- | --- |
| `name` | Yes | Asset or equipment name |
| `building` | Yes | Hospital building name |
| `department` | Yes | Department name, such as `Orthology` or `Radiology` |
| `location` | Yes | Room or floor label, such as `Room 205` or `2nd Floor` |
| `assetCode` | Automatic | Optional unique code; HEMS generates one when blank or omitted |
| `category` | Yes | Equipment category, such as X-Ray, Monitor, or Ventilator |
| `manufacturer` | No | Manufacturer name |
| `model` | No | Equipment model |
| `serial` | No | Serial number |
| `purchaseDate` | No | Date of purchase |
| `purchaseCost` | No | Purchase price |
| `riskClass` | Yes | `LIFE_SUPPORT`, `HIGH`, `MEDIUM`, or `LOW` |
| `accessories` | No | Included accessories |
| `warrantyEnd` | No | Warranty expiry date |
| `amcVendor` | No | AMC service provider |
| `amcStart` | No | AMC start date |
| `amcEnd` | No | AMC expiry date |

HEMS matches locations within the hospital using building, department, and location text. It creates a location if there is no match, then links the asset to it. Reuse the same spelling for rows that refer to the same place. Nurses receive a department assignment when the administrator creates their account and see assets assigned to that department.

Warranty and AMC status are calculated from their dates. Do not add manual status columns. The workbook can contain up to 1,000 asset rows.

## Build and test

Run commands from the relevant folder:

```sh
# Backend
cd Backend
pnpm build
pnpm test

# Frontend
cd ../Frontend
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

## Run with Docker Compose

MongoDB and Redis must be reachable by the backend container. For a hosted demo, use managed MongoDB and Redis, and keep database credentials and the JWT secret in the host's environment settings. For local Compose, create a root `.env` file from the example:

```sh
cp .env.example .env
```

Set `MONGODB_URI`, `REDIS_URL`, and `JWT_SECRET` to real values. Use a unique random JWT secret with at least 32 characters. The browser reaches the API through the frontend container, so the default `/v1` API path and `COOKIE_SAME_SITE=lax` keep the app and API on the same origin.

Build and start the containers:

```sh
docker compose up --build -d
```

Open [http://localhost:8000](http://localhost:8000). For a hosted deployment, set `FRONTEND_ORIGIN` to the public HTTPS app origin and terminate HTTPS at the hosting provider or reverse proxy. The backend port stays private. Persist the `backend_uploads` volume because it stores fault photos and service evidence.

To inspect deployment status and logs:

```sh
docker compose ps
docker compose logs -f backend frontend
```

The backend health check verifies database readiness. The frontend proxies `/v1` requests to the backend and exposes `/health` for an HTTP health check.

## CI and published images

GitHub Actions runs backend build/tests, frontend build, and Chromium browser tests for pull requests and pushes to `main`. A successful push to `main` publishes `ghcr.io/<owner>/<repository>-backend` and `ghcr.io/<owner>/<repository>-frontend`, tagged `latest` and with the commit SHA. The workflow publishes images; connect your host's deployment hook to those images if you want automatic deployment after publishing.

## Project folders

```text
Backend/    Express API, MongoDB models, validation, and tests
Frontend/   React web app and browser tests
```
