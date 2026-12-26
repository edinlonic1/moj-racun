# MojRačun – Architecture (POC)

> Working name **MojRačun** (product vision: "Accounting OS"). Interactive proof of concept. All data is fictional demo data.
> Nothing here is a legally validated accounting or tax system.

## Stack
- Angular 22 (standalone components, Signals, zoneless, OnPush everywhere), TypeScript strict, Reactive Forms.
- Tailwind CSS 4 with a token-based design system (`src/styles.css`); light + dark themes via CSS variables.
- Icons: vanilla `lucide` rendered by `<app-icon name="kebab-name">` (`shared/ui/icon.ts`).
- Charts: own lightweight SVG components (`shared/charts/charts.ts`) – no chart dependency.
- Tests: Vitest via `ng test`. No backend: a modular in-browser demo data layer persisted to `localStorage`.

## Folder layout
```
i18n/<lang>/<namespace>.json   translation sources (one namespace per file)
scripts/build-i18n.mjs         merges them into public/assets/i18n/<lang>.json, fails if bs-BA/en-US keys differ
src/app/
  core/
    data/        models.ts (domain types), money.ts, dates.ts, payroll.ts, seed/ (deterministic demo dataset)
                 demo-store.ts (single persisted state), scoped-data.ts (tenant-scoped read model)
    auth/        session.service.ts (simulated login/role/office), permissions.ts (RBAC matrix), guards.ts
    i18n/        i18n.service.ts, pipes.ts (t, lt, money, num, date, datetime, ago)
    ui/          toast, confirm, theme, presentation mode, layout state
    workflows/   workflow.service.ts (cross-module commands), mock-ocr.ts
  shared/ui/     primitives (page header, KPI, modal, drawer, empty state, avatar, notice), status badge,
                 table helpers (createTable, sort header, pagination, search), dropdown, icon, coming-soon
  shared/charts/ line, bar (grouped/stacked), donut, rank bars
  layout/        shell (sidebar + header), portal shell, global search (Ctrl+K), nav config, toasts/confirm host
  features/<feature>/routes.ts   lazy-loaded feature routes (one folder per module)
```

## Data and tenancy rules
- **Money is integer cents** (`Cents`). Use `money.ts` helpers (`invoiceTotals`, `percentOf`, `splitGross`, `parseMoney`). Never sum floats.
- **Dates**: ISO `YYYY-MM-DD`; display with `| date` (DD.MM.YYYY), timestamps with `| datetime` (Europe/Sarajevo).
- **Read** tenant data only through `ScopedData` (already filtered to the active office, and to the client for portal users).
  Do not read `DemoStore.state()` in features except for shared reference data.
- **Write** with `DemoStore.update(key, fn)` / `patch(fn)` immutably. Use `newId(prefix)` and `nowIso()`.
- Cross-module actions go through `WorkflowService` (document upload + OCR + automation task, approve → draft journal entry,
  document requests ↔ portal, task status, notifications, activity log, audit). Reuse them – don't re-implement.
- Dashboard and report numbers are **derived** from the dataset, never hard-coded.
- Posted journal entries are immutable: corrections are reversal entries (`reversalOfId` / `reversedById`).

## Security model (simulated) – production must re-implement on the server
- Simulated login = demo role switcher (`SessionService.switchUser`). RBAC matrix in `permissions.ts`;
  `canAccess(section)` guards routes; `session.allowed(action)` hides/disables actions.
- Tenant boundary in UI = `ScopedData`. Integration secrets are **never persisted** (only non-secret settings).

## UI conventions
- Every component: `standalone`, `ChangeDetectionStrategy.OnPush`, signals/computed for state, `input()`/`output()`/`model()`.
- No hard-coded UI text: `{{ 'ns.key' | t }}` / `i18n.t('ns.key', params)`. Content data with two languages uses
  `LocalizedText` + `| lt`. Status labels: `<app-status domain="invoice" [value]="inv.status" />`.
- Use CSS primitives from `styles.css`: `.page`, `.card`, `.card-header`, `.card-title`, `.card-body`, `.btn .btn-primary|secondary|ghost|danger`,
  `.btn-sm`, `.btn-icon`, `.input`, `.select`, `.textarea`, `.label`, `.field-error`, `.badge .badge-*`, `.table` (`td.num` for amounts),
  `.tabs/.tab.active`, `.chip/.chip.active`, `.kbd`, `.tabular`. Tokens: `bg-surface`, `bg-surface-2/3`, `border-line`, `text-fg`, `text-muted`,
  `text-subtle`, `text-accent`, `bg-accent-soft`, `text-success|warning|danger|info` (+ `-soft`).
- Visible feedback for every action (`ToastService`), confirm destructive ones (`ConfirmService.ask`).
- Simulated features say so (`<app-notice tone="warning">{{ 'common.simulatedNotice' | t }}</app-notice>`); demo calculations say so.
- Lists: `createTable(rowsSignal, { search, sort, pageSize })` + `<app-sort-header>` + `<app-pagination>` + empty state.
- Charts: `<app-line-chart>`, `<app-bar-chart>`, `<app-donut-chart>`, `<app-rank-bars>`; series colors are the fixed categorical slots.

## Replacing mocks with the real backend
`DemoStore` + `WorkflowService` + feature services form the seam. Each becomes an HTTP repository/command client against
ASP.NET Core (.NET 10) endpoints with the same names and DTOs as `models.ts`. Components do not change.
