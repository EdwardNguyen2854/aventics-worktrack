# Aventics WorkTrack — Agent Notes

Suite agent baseline: 2 (2026-11)

- Component: `aventics.worktrack` · `app` · `incubating`
- Version source of truth: root `package.json`, app package versions, `aventics.manifest.json`, `component.json`. The API reads `apps/server/package.json` at runtime and serves it from `/api/health`; the UI footer renders that value, so do not hardcode version strings.

## Read first

- `README.md` for functionality, storage, and local development.
- `docs/` for import template and data contracts.
- `aventics.manifest.json` for identity and capabilities.
- Aventics Suite baseline and UI Skill in sister repository `aventics-suite`.

## Product invariants

- **Privacy:** Never commit employee effort entries, task tracking exports, or proprietary estimation rates to the public repository. Import user-supplied source workbooks and rate JSON into configured internal server storage only.
- **Estimation separation:** Reference EX/QC rate tables and task estimate lines are stored in shared SQLite; they do not change task estimates until an administrator explicitly applies them.
- **Data relationships:** Task IDs are the canonical join key; imported long task labels are normalized only with a unique serial/project prefix match. Engineer data belongs in separate user databases.
- **Annotations:** Tracking pin/highlight/text color preferences are scoped to the logged-in user, not team-wide changes.


- **Web and desktop:** React frontend served by the Node API; an Electron desktop shell is permitted. Preserve standalone browser access. Electron renderers must use the API, never access SQLite directly, and must run with Node integration disabled, context isolation enabled, and sandboxing enabled.
- Store all data on one configured internal server `DATA_ROOT`. The central catalog lives in `shared/`; engineer logs live in `users/{engineerId}/effort.sqlite`.
- Never open SQLite DBs over SMB from multiple host machines. Only one API process writes databases.
- Use stable `Task ID` as reference key; Task Tracking has 32 visible columns, with additive migrations for existing catalogs. Distinguish EX vs QC actual hours; never treat estimate as actual.
- No undated legacy totals may be fabricated into daily records.
- Import is preview-first; do not write until explicit confirm.
- Non-admin users can read/change only their own daily entries; admin All engineers view and grid changes must enforce ownership on server.
- Keep employee data, private estimation references, credentials, .env, logs, and workbook archives outside source control.
- Preserve Aventics UI Skill: light, square, compact, Bosch logo section and supergraphic, one Bosch blue accent. Admin SVG supergraphic overrides are stored under DATA_ROOT/shared/branding and must reject active content.

## Suite alignment

- App builds and runs without Aventics Suite clone or Suite Host.
- Its manifest and package descriptor are app-owned.
- Writes and destructive actions are explicit; read-only screens never imply writes.
- No automatic cross-repo writes.

## Commands

```text
npm install
npm run dev
npm test
npm run test:integration
npm run typecheck
npm run build
npm start
npm run desktop
npm run test:desktop
npm run package:desktop
```

## Release

- Kind: `web`; production entry point `node apps/server/dist/index.js` behind reverse proxy.
- An Electron desktop distribution ships as a separate app-owned package via `npm run package:desktop`: a self-contained portable `.exe` with the Electron shell, web UI, API and a bundled Node runtime. The packaging script verifies the staged server and SQLite with that runtime and records the artifact SHA-256. The desktop package connects to a configurable API endpoint and preserves the single-server DATA_ROOT and single-writer rules.
- The portable package is unsigned and not suite-certified; do not claim code signing or certification. The `component.json`/manifest descriptors still describe the web service; the browser deployment remains fully supported.
- A release must keep the artifact hash, replace the previous package only after verifying the new one, preserve an external DATA_ROOT, retain the previous version for rollback, and pass suite certification.
- Always keep internal server paths and update destinations configurable.

## Definition of done

- Browser UI compiles; API boots and authorizes correctly; test import preview/commit and round-trip export.
- One engineer cannot read/write another's entries; multi-engineer DBs remain isolated.
- Brand and version metadata consistent; backup/restore verified before production deployment.
