# MojRačun – Implementation status

Status date: 26.12.2026. POC, frontend only (Angular 22, localStorage persistence). See FEATURES.md for scope.

## Modules
| Module | Status | Notes |
| --- | --- | --- |
| Shell, navigation, search, notifications, BS/EN, theme | Done | Global search covers clients, invoices, documents, tasks, grants, pages |
| Demo data & persistence | Done | Deterministic seed (3 offices, 27 clients, 12 employees, 7 users, invoices, ledger, docs, tasks, grants, connectors); `DEMO_STATE_VERSION` 2 |
| RBAC / role switcher | Done (simulated) | 7 roles, route `canMatch` guard, action checks, tenant-scoped read model |
| Dashboard | Done | Role-aware |
| Clients / CRM | Done | |
| Documents + OCR | Done | OCR simulated (1.8 s delay, deterministic results) |
| Accounting | Done | CoA, journal, GL, trial balance, statements; balanced-entry enforcement |
| Invoicing | Done | Issue posts JE; payments; storno with reversing JE; print to PDF |
| Banking & cash | Done | Reconciliation suggestions; cash register posts to GL; statement import simulated |
| Tax / PDV | Done (demo) | GL cross-check; XML export labelled demo |
| Payroll & HR | Done (illustrative) | FBiH parameters illustrative, not legally validated |
| Fixed assets | Done | Straight-line depreciation and posting |
| Tasks & automation | Done | Kanban/table/calendar; 4 automation rules |
| Calendar | Done | |
| MojPoticaj | Done | Matching rules unit-tested |
| AI assistant | Done (simulated) | Provider abstraction `ASSISTANT_PROVIDER` |
| Integrations hub | Done (simulated) | 38 connectors via `MockConnector`; no secrets persisted |
| Reports | Done | 10 reports, CSV + print-to-PDF |
| Settings | Done | |
| Platform admin & subscriptions | Done (simulated billing) | Plan tiers gate modules (menu, routes, portal, widgets) |
| Client portal | Done | Mobile-first, checked at 390 px |
| Presentation mode | Done | 6 staff + 3 client scenarios, reset; roadmap switch |
| Pilot edition | Done | Roadmap modules hidden by default; "accountant in charge" notices |

## Verification (run in this session)
| Check | Command | Result |
| --- | --- | --- |
| Unit tests | `npm test` | 20 files, 85 tests passed |
| Production build | `npm run build` | Success (initial bundle ≈ 507 kB; warning budget raised to 650 kB) |
| i18n key parity | `npm run i18n` | bs-BA and en-US key sets identical (build fails otherwise) |
| Route sweep | `node e2e/sweep.cjs` (every nav route + portal; bs/en × light/dark; 1280 px, portal also 390 px) | No console errors, no untranslated keys, no horizontal overflow; RBAC redirects correct |
| Scenario E2E | `node e2e/scenarios.cjs` (needs dev server on :4300 and `NODE_PATH` pointing at global Playwright; runs with roadmap on) | All 6 demo scenarios pass |

## Independent review (fixed)
- Double approval of a document created duplicate invoices/entries → guarded in `WorkflowService` and review modal no longer resets after approval (regression test added).
- Journal could reverse/delete entries owned by invoices, bank, payroll, depreciation, leaving the source inconsistent → only manual/opening entries are reversible there; others point to the source module.
- Storno of invoices created from documents failed (draft entry) → draft is discarded on cancel.
- Duplicate entry numbers from document approval → shared `nextEntryNumber`.
- OCR invoice vs journal entry 1-cent mismatch → entry built from invoice totals.
- Depreciation/payroll could not be re-posted after a storno → reversal entries excluded from duplicate check.
- New fixed assets went negative on the balance sheet → acquisition entry posted on add.
- Generated entries are validated (zero lines dropped, unbalanced throws).
- Deactivated employees kept their demo login; upload timer kept running after closing the modal; tasks' "today" was frozen.
- Header and table `sr-only` content caused horizontal overflow at 1280 px.

## Known limitations
- No backend: all data lives in one browser's `localStorage`; uploaded files are in-memory blob URLs and vanish on reload.
- RBAC, plan gating and tenant isolation are UI-level only.
- Tax, PDV and payroll rules are simplified and illustrative – **not legally compliant**; FBiH only (no RS / Brčko variants).
- Chart-of-accounts edits are global (shared by all clients of all offices).
- EUR bank accounts are only indicative in reconciliation (no FX revaluation).
- Some accounting CSV exports have Bosnian column headers in both languages.
- Invoice templates are stored separately in `localStorage` (not part of the demo-state reset).
- Tasks have no completion date; disposed assets have no disposal date or derecognition posting.
- Reconciliation compares one bank account to all of GL 2410 for the client, so multi-account clients show a residual difference; invoice payments recorded without a bank transaction add to it.
- EUR partial payments and the VAT recap can differ by ±0,01 KM due to per-payment / per-line conversion.
- Some service commands (record payment, banking matches, depreciation posting) rely on UI-level role checks only.
- Assistant replies already sent are not re-translated when the language changes.
- Initial bundle ≈ 507 kB because seed and reference data ship in the main bundle.

## Next steps
1. .NET API (modular monolith) + PostgreSQL; map `WorkflowService` / feature services 1:1 to endpoints; server-side tenancy.
2. Real authentication (OIDC), roles enforced on the API, audit log persisted.
3. Document storage (blob) + real OCR (Azure Document Intelligence) behind the existing connector interface.
4. Bank feeds (PSD2 / bank-specific), UIO e-filing, fiscalisation, email delivery.
5. Legally reviewed tax/payroll parameters per year and entity; accountant sign-off workflow.
6. Move seed data out of the main bundle; proper i18n of all exports; E2E suite in CI.
