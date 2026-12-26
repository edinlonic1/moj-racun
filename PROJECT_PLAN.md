# MojRačun – Project plan (POC)

**Goal:** a convincing, interactive, bilingual (bs-BA / en-US) proof of concept of an "Accounting OS" for accounting offices in
Bosnia and Herzegovina (initially FBiH / Una-Sana Canton), runnable locally with one command and no API keys.
Working product name: **MojRačun** (until a final brand is chosen). Grants module sub-brand: **MojPoticaj**.

## Principles
- One coherent product, one shared dataset: every module reads and writes the same demo state, so actions ripple
  (an uploaded invoice becomes a task, a draft entry, a dashboard number, a portal notification).
- Honest demo: simulated integrations, OCR and AI are labelled as such; calculations are "demo, not legally validated".
- Production-shaped seams: typed domain model, tenant-scoped read model, command services that map 1:1 to future API endpoints.
- Simple stack: Angular 22 + Tailwind only; no backend, no chart library; state persisted in localStorage.

## Phases
| Phase | Scope | Status |
| --- | --- | --- |
| 1 Inspect & plan | workspace, tooling, docs (this file, ARCHITECTURE, FEATURES, DEMO_SCENARIOS, IMPLEMENTATION_STATUS) | done |
| 2 Foundation | scaffold, routing, design system, i18n pipeline, shell, RBAC, demo data + persistence, workflows | done |
| 3a Modules wave 1 | Dashboard, Clients/CRM, Documents+OCR · Accounting, Invoicing, Banking · MojPoticaj, Integrations, AI | done |
| 3b Modules wave 2 | Tasks+Automation, Calendar, Client Portal · Tax/PDV, Payroll, Fixed assets, Reports · Settings, Platform admin/subscriptions, Presentation mode | done |
| 4 Polish & validate | navigation/workflow/i18n/responsive/dark checks with Playwright, tests, production build, independent review, docs | done (see IMPLEMENTATION_STATUS.md) |

## Team / execution
Orchestrator (architecture, foundation, integration, verification) + up to 3 parallel frontend engineers with disjoint file
ownership (feature folders + their own i18n namespaces), followed by an independent code review. See `docs/plans/agent-brief.md`.

## Risks
- Breadth vs polish → shared design system + shared primitives; scenario flows prioritized over edge screens.
- Consistency across modules → single store, ScopedData, WorkflowService, shared ledger/matching logic with unit tests.
- Translation completeness → build fails when bs-BA and en-US key sets differ.
