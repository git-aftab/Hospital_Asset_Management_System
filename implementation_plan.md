# Hospital Asset Management System Implementation Plan

## Scope and source

This plan uses the attached **Hospital Asset Management System: Product and Architecture Blueprint** as the product and architecture reference. The blueprint's proposed workflows, modules, compliance packs, and six-month roadmap are requirements context; this file is the requested implementation plan. The date ranges in the blueprint are treated as its proposal, not as a committed delivery schedule.

The current repository contains a backend only (`Backend/`). No web or mobile application is present yet.

## Current completion

**QR and breakdown repair MVP: implemented and tested. Overall product completion: about 25–30%.** The percentage is an approximate scope estimate, not a count of lines or a verified delivery metric. The first usable asset, QR, and repair slice is in place; preventive maintenance, most later modules, SaaS/on-premise packaging, and production operations remain.

**TypeScript migration: complete and build-verified.** Application, test, and script files are TypeScript; backend and frontend TypeScript builds pass. Jest/Supertest and Playwright checks pass. JavaScript ESLint configuration remains a tooling config.

### Delivered through the QR and breakdown repair MVP

- **Foundation:** Node/Express TypeScript build, MongoDB/Mongoose, Zod validation, Jest/Supertest, and installable React PWA build.
- **Tenant and asset slice:** organisation-aware login, tenant-scoped user/location/asset/work-order/notification/evidence queries, asset create/list/detail/edit/archive, location list/create, Excel import/export, QR generation, and scan audit events. Tenant filters are explicit in repository queries and covered by API tests.
- **QR and repair slice:** camera and manual QR lookup, offline cached scan queue, safe-to-use/Do-not-use display, fault intake, SLA due time and BullMQ escalation notifications, assignment/acknowledgement/repair/verification transitions, parts/labour/safety notes, restricted photo/PDF evidence storage, and downtime calculation.
- **Web UI:** login, asset register, work-order board, role-specific actions, import/export, and phone-friendly QR/fault flows.
- **Verification:** backend build and Jest/Supertest suite pass; frontend build and Chromium Playwright flow pass.

The application stores uploaded repair evidence on local disk for this MVP. The blueprint's S3 cloud adapter and release packaging remain later deployment work.

### Present in the repository

- Express app, health routes, environment validation, MongoDB connection, logging, and centralized error handling.
- Organisation, user, location, asset, work-order, and audit-log Mongoose models.
- JWT cookie login/logout, role checks for admin, engineer, and nurse, Zod request schemas, and password hashing.
- Create-user and create-location endpoints; asset creation, filtering/listing, detail, QR image generation, and soft archive.
- Fault reporting, work-order listing, assignment/start/complete/verify transitions, and audit events for several writes.
- A small app structure test suite and an organisation initialization script.

### Partially covered or not yet demonstrated

- Tenant IDs appear on core records and several lookups filter by `orgId`, but there is no shared tenant enforcement layer or isolation test coverage. Login lookup is by email alone.
- The asset and work-order flows are an initial subset. SLA timers, escalation, downtime, repair evidence, parts/labour, required safety checklist completion, and strong closure signatures are not implemented.
- Audit logging exists, but immutable versioned corrections and broad coverage of changes are not established.
- The codebase has not yet passed a TypeScript build after dependency installation.

### Not present in the repository

- React/TypeScript web UI or installable PWA, mobile offline scanning, label printing, and user-facing dashboards.
- Preventive maintenance plans, scheduling, checklists, calibration, and certificates.
- Procurement, inventory/spares, contracts/vendors, transfers/loans, recalls/incidents, physical audit, disposal, finance, replacement planning, and reporting.
- India/US country packs, SSO/MFA, notifications, queue/jobs, file storage, Docker deployment, backups/restore, monitoring, and SaaS/on-premise packaging.

## Implementation sequence

### 0. Stabilize the TypeScript foundation

1. Install from the updated pnpm lockfile and run `pnpm build`.
2. Resolve compiler and runtime issues while preserving current endpoint behavior.
3. Confirm the existing Vitest suite discovers TypeScript tests and uses `src/tests/setup.ts`.
4. Align lint/format tooling with TypeScript so the existing `check` workflow covers migrated source.
5. Document required environment variables and local startup/build commands.

**Exit criteria:** clean dependency installation, successful TypeScript build, and existing checks pass.

### 1. Secure the core tenant and asset foundation

1. Define organisation/site/department/location boundaries and the required tenant context for every request.
2. Add a shared Mongoose tenant-scoping approach and indexes for tenant-owned collections; ensure create, read, update, list, and related-record lookups consistently enforce tenant scope.
3. Make authentication unambiguous across organisations and define user/site/department permissions.
4. Add automated cross-tenant access tests, including assets, users, locations, and work orders.
5. Expand asset registration to the blueprint's identity and lifecycle fields: device model, category, UDI, risk class, owner department, purchase and warranty data, and lifecycle status.
6. Add asset edit and import/export workflows, with validation and an import error report.

**Exit criteria:** an organisation can register, find, edit, and import assets; automated tests demonstrate one organisation cannot read or modify another's records.

### 2. Complete QR and breakdown repair MVP

1. Make QR scans open an asset-safe result with status, location, due maintenance, and active work.
2. Add label output and a mobile-friendly scan/report flow.
3. Complete the work-order lifecycle: assignment, priorities, acknowledgements, SLA due times, escalation, diagnosis, parts/labour, attachments, downtime, safety/performance checks, ward verification, and closure evidence.
4. Enforce the “Do not use” screen for quarantined, condemned, or safety-overdue assets.
5. Add role-specific work queues and a basic dashboard for open/overdue work.

**Exit criteria:** nurse-to-engineer-to-ward fault flow is usable end to end, with audit history and required safety evidence before closure.

### 3. Add preventive maintenance and calibration

1. Model maintenance plans, checklist versions, test equipment, due dates, and checklist results.
2. Build plan/checklist administration and engineer execution flows with readings and pass/fail limits.
3. Schedule due work orders ahead of time and support assignment balancing.
4. Quarantine failed equipment, open follow-up repair work, and generate signed pass certificates.
5. Add PM due/completion and calibration reporting.

**Exit criteria:** plans create due work, checklist readings are recorded, failures block use, and passing calibration produces retrievable evidence.

### 4. Add operational modules

Deliver these as separately reviewable modules, reusing tenant, permissions, audit, and file foundations:

1. Warranty/contracts and vendor service tracking.
2. Spares inventory, batches/expiry, stock movements, and issue to work orders.
3. Procurement indents, approvals, quote comparison, purchase orders, receipt, and inspection.
4. Transfers, loans, custody handover, return dates, and cleaning checks.
5. Recalls/incidents with asset matching, quarantine, assigned actions, and closure evidence.
6. Physical audits with found/missing/misplaced lists and offline scan synchronization.
7. Condemnation/disposal approvals, decontamination, data-wipe evidence, and e-waste records.

**Exit criteria:** each module has tenant-safe APIs and a complete user workflow with audit evidence.

### 5. Add finance, reporting, and country packs

1. Track acquisition and service costs and implement configured depreciation methods.
2. Calculate the blueprint's KPIs (uptime, PM completion, MTTR, MTBF, and service-cost ratio) from defined source events.
3. Add replacement scoring with hospital-configurable weights and transparent input factors.
4. Build India and US country-pack configuration for fields, checklists, reminders, and report templates.
5. Add exportable management, maintenance, compliance, and finance reports.

**Exit criteria:** KPI definitions are documented and reproducible; financial and country-specific reports can be generated from stored evidence.

### 6. Build web and mobile experiences

1. Add the React/TypeScript/Vite web application with role-aware navigation and the blueprint's core pages.
2. Prioritize asset register/detail, scan result, fault report, work board/detail, PM calendar, and admin setup.
3. Make scan and fault reporting responsive for phones; add PWA installability and offline audit scans with later synchronization.
4. Add dashboards, search, site switching, and accessibility-focused states for unsafe assets.

**Exit criteria:** the phase-one backend workflows are usable by hospital roles without direct API calls; offline scans reconcile safely.

### 7. Prepare SaaS and hospital-server releases

1. Add notification and background-job infrastructure for PM creation and escalations.
2. Add encrypted file storage, backup/restore, audit retention, secrets handling, health/metrics, and operational logging.
3. Package the application and database for hospital-server Docker Compose installation, including offline update and backup procedures.
4. Define SaaS tenant/region deployment and data residency boundaries.
5. Add security, load, recovery, and end-to-end acceptance checks before a first-hospital release.

**Exit criteria:** documented clean install, upgrade, backup, restore, and recovery procedures work; release acceptance checks pass for both deployment modes.

## Cross-cutting requirements

- Enforce organisation/site/department authorization in every data access path and test isolation.
- Preserve records through soft deletion or versioned corrections; capture actor, time, reason, and before/after evidence where required.
- Keep patient data out of the system by default; retain only a flag and wipe evidence when relevant.
- Require safety checks and electronic sign-off where the workflow demands them.
- Treat India/US regulatory mappings as configurable evidence support and have applicable requirements reviewed before commercial release.
- Keep the backend modular as a monolith, consistent with the blueprint; introduce a separate service only when an operational need justifies it.

## Immediate next steps

1. Restore dependency installation and complete the TypeScript build/check pass.
2. Write down tenant and role access rules, then implement and test consistent tenant isolation.
3. Extend the asset model and APIs to support the full register lifecycle.
4. Complete the breakdown repair journey and its safety/SLA evidence.
5. Start the React/TypeScript UI against those stable APIs.

## Progress tracking

| Plan step | Status | Evidence |
| --- | --- | --- |
| 0. Stabilize the TypeScript foundation | Done | `Backend` and `Frontend` production builds pass; Jest setup targets TypeScript. |
| 1. Secure the core tenant and asset foundation | Done for this MVP | Tenant-scoped login and CRUD/import/export paths; Supertest checks tenant scoping, asset editing, and request validation. |
| 2. Complete QR and breakdown repair MVP | Done | QR/fault/repair API tests and Chromium nurse scan/report test pass. |
| 3. Preventive maintenance and calibration | Not started | Next implementation phase. |
| 4–7. Operational modules, finance/country packs, broader product UI, and release packaging | Not started | Follow-on phases. |

Revisit the overall product estimate as preventive maintenance and the later modules land. The MVP estimate above is limited to the implemented slice and is not a release-readiness claim.
