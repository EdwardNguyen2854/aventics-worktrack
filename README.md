---
license: unlicensed
language: [en]
tags: [aventics, worktrack, timesheet, estimation, sqlite, fastify, react]
component_id: aventics.worktrack
component_type: app
version: 0.5.0
maturity: incubating
platform: windows
docs: ./docs
---

<div align="center">

**Aventics Suite · internal engineering work management**

[![version](https://img.shields.io/badge/version-0.5.0-007bc0)](CHANGELOG.md)
[![maturity](https://img.shields.io/badge/maturity-incubating-f5a800)](aventics.manifest.json)
[![host](https://img.shields.io/badge/host-web-18837e)](component.json)
[![platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux-bfc3c7)](#quick-start)
[![docs](https://img.shields.io/badge/docs-./docs-2e3033)](docs/)

</div>

# Aventics WorkTrack

A standalone application for **Task Tracking**, **Timesheet**, **Estimation & Effort Lookup**, **Performance Analytics**, and **Team Capacity**. React + TypeScript, Node/Fastify API, SQLite, with browser access and an optional Electron desktop shell. No client-side database access.

<details>
<summary>Table of contents</summary>

- [Intended use](#intended-use)
- [Out-of-scope use](#out-of-scope-use)
- [Capabilities](#capabilities)
- [Safety and limitations](#safety-and-limitations)
- [Quick start](#quick-start)
- [Architecture](#architecture)
- [UI workflows](#ui-workflows)
- [Load your private uploaded data](#load-your-private-uploaded-data)
- [Documentation](#documentation)
- [Evaluation and validation](#evaluation-and-validation)
- [Version history](#version-history)
- [Citation and contact](#citation-and-contact)
- [License](#license)

</details>

## Intended use

Engineers log dated EX and QC effort against canonical Task IDs. Administrators import the Task Tracking register and the wide Timesheet from a private Excel workbook, maintain engineer accounts, and upload reference rate tables into internal server storage. The app is deployed on a single internal server and reached through a restricted corporate network; it is a working development release (`incubating`), not a certified company-wide product.

## Out-of-scope use

- Not an offline or client-side database app: browsers and the sandboxed Electron renderer access data only through the API.
- Not an estimation-approval authority: reference rates produce a preview, and estimates reach Task Tracking only after an administrator explicitly applies them.
- Not a public multi-tenant service; do not expose the API directly to the Internet.
- No corporate SSO yet; authentication is local accounts with server-issued session cookies.

## Capabilities

| Capability | Class | Notes |
|---|---|---|
| `tasks.read` | read | 32-column Task Tracking register |
| `tasks.write`, `tasks.bulk-edit` | write | Admin-only shared task fields |
| `tasks.alias` | write | Approved Task ID alias reconciliation |
| `timesheet.read`, `timesheet.year-view` | read | Dated effort per engineer |
| `timesheet.write`, `timesheet.bulk-edit`, `timesheet.delete` | write / destructive | Owner-scoped; delete removes a day's hours after confirmation |
| `excel.preview`, `excel.import`, `excel.full-import` | preview → write | Import is preview-first and never writes before explicit confirm |
| `excel.export` | read | Task Tracking and monthly Timesheet exports |
| `estimation.read`, `estimation.write`, `estimation.apply` | read / write | Applying estimates is a separate admin-confirmed write |
| `tracking.annotations` | write | Per-user pin/highlight preferences only |
| `users.manage` | write | Admin-only accounts and passwords |
| `audit.read`, `backup.manage`, `views.manage`, `import.history` | read / write | Audit trail, SQLite backups, saved layouts, import journal |
| `branding.upload` | write | Admin SVG supergraphic override (active content rejected) |

## Safety and limitations

- The repository merge does not migrate or deploy your internal databases. Test the migration with a **copy** of your real `DATA_ROOT` before restarting the production server.
- Online backups are taken sequentially across multiple SQLite files, so a backup set is **not** a single atomic point-in-time snapshot across all users. Freeze edits during a coordinated restore, verify task/effort totals, and keep a second copy of backups on separate storage.
- Back up `DATA_ROOT/shared/catalog.sqlite` and every `DATA_ROOT/users/*/effort.sqlite` before running schema migrations.
- Store `.env`, databases, workbook archives and proprietary reference tables outside Git and the web directory.
- Never host live SQLite files on an SMB/UNC share and never run two API processes that write the same databases.
- Existing actual EX/QC baselines are kept separate from dated logs. Task actuals = baseline + logs; task estimates are never actuals.
- User annotations are personal; they cannot modify the Task Tracking source data.
- **No raw internal data is committed in this public GitHub repository.** Import of private workbooks and rate JSON runs on the server after explicit confirmation.

## Quick start

Requires Node.js >=22, access to npm dependencies, and a **local disk** for SQLite on the API host.

Keep your existing `.env` and `DATA_ROOT` unchanged on upgrade. New installs copy `.env.example` to `.env`, then set a secure `BOOTSTRAP_ADMIN_PASSWORD` and an absolute `DATA_ROOT` before the first start.

```powershell
git pull origin main
npm ci
npm run typecheck
npm test
npm run build
npm run test:integration
npm start
```

Open http://127.0.0.1:5173 for development (`npm run dev`). The production API serves the built UI at port 4177 via `npm start` (`node apps/server/dist/index.js`). Run it behind a restricted corporate HTTPS reverse proxy; set `SESSION_SECURE=true`. Use a single API process and host SQLite on the same machine, never over SMB/UNC.

## Architecture

### Electron desktop

Double-click `run-desktop.bat` or run `npm run build` followed by `npm run desktop`.
The batch launcher installs missing dependencies and rebuilds current sources.
Node.js 22+ and an initial network connection for npm/Electron downloads are required.

### Portable Windows package

`npm run package:desktop` produces a single self-contained executable at `build/desktop/Aventics-WorkTrack-<version>-portable.exe`. It bundles the Electron shell, the built web UI, the API and a Node.js runtime, so the target machine does not need Node.js installed.

- The script installs the API's production dependencies for the bundled runtime, starts that staged server and verifies `/api/health` plus a real login before packaging. A failed check aborts the build.
- It writes `Aventics-WorkTrack-<version>-portable.exe.sha256` and `build-manifest.json` (version, artifact hash, bundled Node version, build time) next to the artifact.
- First run stores data in `%APPDATA%\Aventics WorkTrack\data`. Configure the package with `worktrack.env` beside the executable (or in `%APPDATA%\Aventics WorkTrack\worktrack.env`). It accepts the same keys as `.env`: `DATA_ROOT`, `PORT`, `BOOTSTRAP_ADMIN_PASSWORD`, `SESSION_SECURE`, `WORKTRACK_SERVER_URL`. Process environment variables win over the file, and the file wins over defaults.
- The package is unsigned, so Windows SmartScreen may warn on first launch, and it is not yet suite-certified. Back up `DATA_ROOT` before upgrading.
- The bundled runtime is the build machine's `node.exe`; its version is recorded in the build manifest, and the API dependencies are installed for that exact Node ABI.

The desktop title bar follows Aventics Product Scraper: a 32 px draggable File / Edit / View / Help menu, sidebar toggle, page-history controls and native window buttons. Browser mode has no desktop title bar. The original calendar-and-clock icon is supplied as SVG, PNG and a multi-resolution Windows ICO in `resources/`.
To recreate the Windows desktop shortcut, run `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/create-desktop-shortcut.ps1`.
To regenerate the raster icons, run `npx electron scripts/build-icon.cjs`.

- Configure `.env` before first local launch: choose an absolute, server-local `DATA_ROOT` and a secure bootstrap password. Startup may migrate databases; back them up first.
- For team use, set `WORKTRACK_SERVER_URL=https://your-internal-server` in `.env` or the environment. The desktop connects to that API without starting a second server or creating local engineer databases.
- Without that setting, the development launcher reuses a healthy WorkTrack API on the configured local `PORT`, or starts one bound to loopback. Closing Electron stops only the API process this launcher started; existing servers are left running. The packaged executable starts and stops its own bundled API.
- Before opening SQLite, every API acquires an OS-owned writer lease derived from `DATA_ROOT` (a Windows named pipe, a Linux abstract socket, or a socket file elsewhere). A second writer is rejected even on another API port, and the lease is released automatically after a crash. The guard assumes one canonical absolute data path, not alternative symlink aliases. An owned API failure closes the desktop with an error.
- The renderer has no Node access, uses context isolation and sandboxing, and blocks external navigation, popups and permission requests. Remote origins require HTTPS.
- `npm start` and standalone browser access are unchanged. The existing `component.json` still describes the web service; the desktop package is app-owned and separate.

- **Web client** (`apps/web`): React + TypeScript/Vite, virtualized Timesheet grid and Task Tracking register.
- **API** (`apps/server`): Fastify service that owns all SQLite access, authentication, authorization, import/export and backups.
- **Shared catalog** (`shared/catalog.sqlite`): tasks, users, sessions, estimation rates, estimate lines and per-user annotations.
- **Per-engineer DBs** (`users/{id}/effort.sqlite`): dated effort entries, isolated per user.
- The canonical **Task ID** links shared Task Tracking records to dated effort entries and saved estimation lines.

See [Data Model](docs/DATA_MODEL.md) for ownership and value flow, and [Data contract](docs/DATA_CONTRACT.md) for the column and API shapes.

## UI workflows

- **Timesheet**: defaults to **All months** for the selected year, with month filter and year selector, Excel-style frozen identifiers, horizontal/vertical scrolling, inline edit/paste, and green intensity only for positive logged hours (0.25–2 / 2–4 / 4–6 / 6–8 / 8+). Cell edits save to the server immediately — there is no draft or Save button. `Delete`/`0` clears a cell, and deleting an entry removes that day's hours permanently after confirmation.
- **Task Tracking**: 32-column register, editable cells, adjustable column widths, freeze the first two identifiers, personal right-click marks for cells/rows/columns, and row/column pins. Only admins edit shared task fields.
- **Estimation & Lookup**: import private rate JSON, select activity/difficulty, set quantity and experience (Beginner 1.00 / Intermediate 0.90 / Expert 0.80), preview EX/QC hours, save estimate items to a task, then explicitly **Apply to Task Tracking**.
- **Overview and Team capacity**: selected-month summaries of actual work and project status.
- **Import / Export**: preview-first full/partial workbook imports; Task Tracking and monthly Timesheet exports.
- **Administration**: accounts, password resets and activation, optional custom supergraphic SVG; backup history, import journal, approved aliases and recent audit events.

## Load your private uploaded data

Use **Import / Export → Full workbook** and select your private Excel workbook containing `Task Tracking` + `Timesheet` sheets. The preview validates both and reconciles long legacy task labels using unique `Serial no.-Project ID` Task ID prefixes.

1. Sign in as an administrator, select **Full workbook**, and check **Provision missing engineers as inactive accounts** if needed.
2. Select the original workbook; click **Preview import**. Review errors/warnings and the task/effort counts.
3. Click **Confirm import**. The app writes task metadata to `shared/catalog.sqlite` and dated entries to `users/{id}/effort.sqlite`.
4. In **Administration → Engineer access**, reset passwords and activate provisioned accounts.
5. In **Estimation & Lookup**, upload your private `aventics-worktrack-private-effort-lookup.json` file, or add/edit rates manually.

The GitHub deployment cannot directly modify a SQLite database on your workstation or corporate server; this import runs on the server after your explicit confirmation.

Re-imports update matching daily records. Dates without positive effort are not converted into entries. Exact duplicate task IDs are rejected. Ambiguous task references or conflicting historical statuses are warned/blocked, never guessed.

## Documentation

- [Data model](docs/DATA_MODEL.md) — ownership, SQLite layout and how values flow.
- [Data contract](docs/DATA_CONTRACT.md) — Task Tracking columns, import/export shapes and API boundaries.
- [Deployment checklist](docs/DEPLOYMENT.md) — internal-server steps, hardening and backup rules.
- [Upgrade and rollback](docs/UPGRADE_V0.4.0.md) — v0.4.0 migration, smoke tests and rollback.
- [Changelog](CHANGELOG.md) — version history.

## Evaluation and validation

- GitHub Actions runs domain unit tests, TypeScript checks, the production build, a SQLite integration test and Playwright browser smoke tests using synthetic data.
- The committed template workbook uses synthetic engineers (`engineer-a`/`engineer-b`) and task IDs (`9001-ex0001`); no internal data is checked in.
- Acceptance with your real internal SQLite data, sustained concurrency testing and large-dataset browser performance remain outstanding.

## Version history

- **0.5.0** (2026-12-01): self-contained Windows desktop package, Product Scraper-style title bar and app icon, OS-owned DATA_ROOT writer lease.
- **0.4.0** (2026-11-17): virtualized full-year Timesheet, Task Workspace, performance analytics, saved layouts, audited writes, import reconciliation and SQLite-aware backups.
- **0.3.0**: estimation and effort lookup, workbook import.
- See [CHANGELOG.md](CHANGELOG.md) for the full history.

## Citation and contact

Internal Aventics tooling. For access, deployment or data questions, contact the repository owner (GitHub: `EdwardNguyen2854`). Do not share internal workbooks, rate tables or databases outside the internal server.

## License

No license file is currently provided. Licensing terms require owner confirmation; this maintenance pass does not grant or change licensing rights.

## Development commands

```
npm run dev
npm run typecheck
npm test
npm run test:integration
npm run build
npm start
npm run test:e2e
npm run desktop
npm run test:desktop
npm run package:desktop
```

## Source repository rename

Product name and manifest have been updated to **Aventics WorkTrack** (desired repository: `EdwardNguyen2854/aventics-worktrack`). The owner must rename the existing repository under GitHub **Settings → General → Repository name**. GitHub normally redirects existing clone URLs, but update your local `origin` after renaming:

```powershell
git remote set-url origin https://github.com/EdwardNguyen2854/aventics-worktrack.git
```

Do not create a second independent copy: rename the existing repository to preserve history, issues and Actions.

This app is a development build, not yet production-certified for company-wide use. Before broad rollout, complete corporate SSO, documented restore rehearsals, sustained concurrency testing, security review and large-dataset browser performance acceptance.
