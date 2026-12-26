# Brief for feature agents (read fully before coding)

Project: **MojRačun** – interactive, bilingual (Bosnian default / English) SaaS POC for accounting offices in BiH.
It must look and behave like a premium commercial product (think Linear/Stripe-grade polish applied to an ERP).
Repo: `C:\Development\moj-racun` (Angular 22, zoneless, Tailwind 4). **Read `ARCHITECTURE.md` first – it is the contract.**

## Read before you start (skim, don't rewrite)
- `src/app/core/data/models.ts` – all domain types. `seed/seed.ts` – what demo data exists (27 clients, invoices, entries…).
- `core/data/scoped-data.ts`, `demo-store.ts`, `money.ts`, `dates.ts`, `ledger.ts`, `grant-matching.ts`, `payroll.ts`
- `core/workflows/workflow.service.ts` – cross-module commands you must reuse.
- `core/auth/session.service.ts`, `permissions.ts`; `core/i18n/pipes.ts`; `core/ui/ui.services.ts`
- `shared/ui/*` and `shared/charts/charts.ts` – reuse these components; `src/styles.css` – CSS primitives and tokens.
- `layout/shell.html` – look & feel reference. `i18n/bs-BA/common.json`, `status.json`, `enums.json` – existing keys to reuse.

## Hard rules
1. Only create/modify files you own (listed in your task). Do **not** edit `core/`, `shared/`, `layout/`, `app.*`, other features,
   or other namespaces' i18n files. If you truly need a shared change, describe it in your final report instead.
   Exception: you may add NEW icons by calling `registerIcons({...})` from 'lucide' inside your own feature files.
2. Every user-visible string goes into YOUR i18n namespace files `i18n/bs-BA/<ns>.json` and `i18n/en-US/<ns>.json`
   (identical key sets; correct Bosnian Latin with č ć ž š đ; professional BiH accounting terminology). Reuse `common.*`, `status.*`,
   `enums.*`, `nav.*` keys where they fit. After editing run `node scripts/build-i18n.mjs` (it fails on key mismatch – fix yours;
   ignore mismatches in namespaces you don't own, another agent may be mid-edit).
3. Standalone components, `ChangeDetectionStrategy.OnPush`, signals/computed, `input()/output()/model()`, new control flow (`@if/@for`),
   Reactive Forms with validation messages for forms. Strict TS, no `any`. Prefer separate `.html` templates for big components.
4. Read data via `ScopedData` (tenant-scoped); write via `DemoStore.update/patch` immutably; money = integer cents with `money.ts`;
   dates via `dates.ts` and `| date`. Derive every number from data – no hard-coded KPIs.
5. No dead buttons: every button does something visible (toast, modal, navigation, state change). Things not implementable get an
   honest "simulated"/"demo" label (`<app-notice>`), never a fake claim. Destructive actions use `ConfirmService.ask`.
6. Every list: search + filters + sortable headers + pagination (`createTable`) + empty state. Loading skeletons where data is "fetched"
   by a simulated delay. Respect RBAC: hide/disable actions via `session.allowed('…')`.
7. Desktop-first, responsive (no horizontal overflow at 1280px; usable at 390px for portal-facing screens). Light AND dark theme must look right
   (use tokens like `bg-surface`, `text-muted`, never raw slate/white colors except on the navy brand surfaces).
8. Replace your features' stub `routes.ts` (keep `export const routes: Routes`). Lazy-load page components with `loadComponent`.
   Route URLs listed in `layout/nav.ts` must exist. Support `?open=<id>` query param where global search links to it (see `layout/global-search.ts`).
9. Verify before reporting: `node scripts/build-i18n.mjs` and `npx ng build --configuration development --output-path=dist-<yourname>`
   (use your own output path – other agents build in parallel). Zero errors. Add a small Vitest spec (`*.spec.ts`) for any
   non-trivial pure logic you write. Run `npx ng test --watch=false` if you added specs. Delete your dist-<yourname> folder afterwards.
10. Do not run git commands (no commit/branch/stash). Do not start dev servers on port 4300 (orchestrator uses it).
11. Final report (concise): files created, features done, anything simulated, shared changes you'd need, known gaps.

Demo identity: default user is Amra Kovačević (office owner, office o1 "Računovodstveni biro Una", Bihać). Portal user Emir Delić = client c01 Una Trade.
