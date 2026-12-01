# Changelog

## 0.5.0 — 2026-12-01

- Added `npm run package:desktop`, which builds a self-contained Windows portable executable containing the Electron shell, web UI, API and a Node.js runtime. The script verifies the staged server and SQLite with the bundled runtime, then records the artifact SHA-256 and a build manifest. Packages read `worktrack.env` beside the executable or in the per-user data folder.
- Added `npm run test:package` to verify a packaged build through its bundled API, login and window (plus the full UI for the unpacked build).
- The desktop shell now supervises its own bundled API on packaged installs: it starts it, waits for health, and closes the window if that API exits. Development launchers are unchanged.
- Replaced the hashed loopback-port writer lease with an OS-owned lease (Windows named pipe, Linux abstract socket, socket file elsewhere). Windows permanently excludes large parts of the ephemeral port range, so the old scheme could randomly refuse to start.
- Added an original WorkTrack calendar-and-clock application icon, Windows desktop shortcut script, and Product Scraper-style 32 px desktop menu with native caption buttons, sidebar toggle and page history. The browser shell remains unchanged.

- Added a sandboxed Electron desktop shell and one-click Windows launcher, with configurable HTTPS API connection, local API reuse/startup, and API-only database access. Browser deployment remains supported.
- API processes now acquire an OS-owned DATA_ROOT writer lease (Windows named pipe, Linux abstract socket, socket file elsewhere) before opening SQLite, rejecting a second writer. Desktop startup monitors its owned API throughout the session and closes the shell if that API fails.

- Sanitized the bundled template workbook and integration fixtures: example rows now use synthetic engineers (`engineer-a`/`engineer-b`) and task IDs (`9001-ex0001`) instead of internal identifiers.
- Single-sourced the reported version from `apps/server/package.json`; `/api/health` and the UI footer no longer carry hardcoded version literals.
- Corrected deployment guidance: production starts with `npm start`, `DATA_ROOT` must be absolute and server-local, and the deployment checklist now carries the SMB and repository-storage warnings.
- Fixed the stale "outstanding safeguards" note in the data model (audit trails, concurrency checks and online backups ship in 0.4.0).
- Added missing manifest capabilities (`audit.read`, `backup.manage`, `views.manage`, `tasks.alias`, `import.history`) and a descriptor `readyPath`; the descriptor URL now opens the UI.
- Renamed exported workbooks and the template to `aventics-worktrack-*`; the template now reports the WorkTrack brand.
- Expanded `.gitignore` to cover workbooks, private lookup JSON, backups, archives and Playwright output.
- UI: corrected status semantics (`Completed` is neutral, `On hold` is a warning), restored light table headers, added empty states to the Timesheet grid and variance table, and tightened the logo-slot divider and supergraphic.
- Added `test:integration` and CI now installs with `npm ci` from the committed lockfile; release packaging works for any `release/**` branch.

## 0.4.0 — 2026-11-17

- Rebranded the application as **Aventics WorkTrack**. The GitHub repository rename remains a separate owner-admin action.
- Introduced the two-axis virtualized full-year Timesheet with cell selection, keyboard navigation, multi-cell TSV editing and undo/redo.
- Added the Task Workspace drawer, task history and planned-vs-actual analytics.
- Added personal saved Task Tracking layouts and filters.
- Added migration metadata, audited task/effort edits, optimistic task and effort concurrency checks, import job history, approved Task ID aliases and reconciliation previews.
- Added SQLite-aware online backups with streamed SHA-256 validation; each file is backed up individually, **not atomically as a set**.
- Added SQLite integration and Playwright browser smoke tests to CI.

**Before deploying:** Back up DATA_ROOT, test migrations on a copy of your real data, verify restore procedures, and review company authentication requirements. No actual internal data is committed to GitHub.

## 0.3.0 — 2026-11-16

- Renamed the product to **Aventics Work Desk** to reflect tasks, timesheets, estimation and team capacity.
- Added an annual, all-months-default Timesheet view with a year/month filter and positive-effort-only green intensity scale.
- Added personal Task Tracking row/column/cell highlights, text color, and pins stored per user.
- Added a separate shared Effort Lookup rate catalog, task-linked estimate items, experience factors and explicit apply-to-task action.
- Added admin import of private JSON estimation rates, full-workbook import preview/commit with canonical Task ID matching, and inactive engineer provisioning.
- Added administration controls to activate provisioned accounts and reset passwords.
- Added data-model documentation, privacy rules and Suite manifest capability updates.

**Data privacy:** User-supplied internal workbook and reference-rate data are not committed to the public source repository.

## 0.2.1 — 2026-11-16

- Fixed the 32-column Task Tracking table shrinking to the viewport instead of scrolling horizontally.
- Added drag-resizable and keyboard-resizable Task Tracking columns, double-click auto-fit, Reset widths, and persisted browser-local column preferences.
- Kept Serial no. and Project ID sticky during horizontal scrolling, with the Project ID sticky offset following Serial no. resize.
- Added horizontal scroll buttons and a more visible scrollbar.
- Added persistent collapse/expand of the sidebar, including icon tooltips and accessible controls.
- CI validation: tests, TypeScript typecheck, and build are checked by GitHub Actions.


## 0.2.0 — 2026-11-16

- Admin-owned persistent custom supergraphic SVG override with upload, reset and sandboxed image response.
- Spreadsheet-like edit modes for Timesheet and Task Tracking: inline edits, keyboard navigation and TSV paste.
- Admin All engineers timesheet grid with Engineer / Status / Task ID / Role / day columns.
- Exact 32-column Task Tracking table, migration of existing catalog databases and historical actual baselines.
- Wide month-specific Timesheet Excel import/export, 32-column Task Tracking import/export and detailed notes export; legacy import compatibility.
- New overview charts for effort composition, weekly EX/QC/support mix, projects and task statuses.
- Preview checks for note-bearing cell collisions and preservation of existing tracking columns on legacy imports.

**Validation:** pure-domain tests pass and TS/TSX syntax checked. Full npm build and browser/API integration tests still need a network-enabled environment.

## 0.1.0 — 2026-11-16

- New Aventics Suite-branded web-only team timesheet scaffold.
- Shared task register and per-engineer SQLite effort databases.
- Authentication, administrator account setup, task editing, daily time entry and deletion.
- Overview, monthly grid, team capacity and task variance screens.
- Excel template, preview validation, task and effort import, monthly workbook exports.
- Documentation of deployment, storage isolation, and current limitations.

**Validation:** four domain tests pass offline. npm installation/browser integration/release verification not executed.
