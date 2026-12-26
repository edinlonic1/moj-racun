# MojRačun – Features

Everything listed runs locally in the browser on one shared demo dataset (persisted in `localStorage`, resettable).
All data is fictional. Calculations are **demonstrative, not legally validated**.

Legend: **Real** = works fully inside the POC · **Simulated** = realistic behaviour with no external system behind it ·
**Needs real API** = requires an external service or backend before production.

## Implemented modules

| Area | What you can do | Nature |
| --- | --- | --- |
| Shell | Grouped sidebar, breadcrumbs, global search (Ctrl+K), notifications, BS/EN switcher (Alt+L), light/dark (Alt+T), office switcher, demo role switcher, reset demo | Real |
| Dashboard | KPIs, revenue/expense trend, receivables ageing, deadlines, tasks, activity feed, grant opportunities; role-aware | Real |
| Clients / CRM | List with filters, client detail (overview, finances, documents, tasks, contracts, messages, employees, grants), create/edit client | Real |
| Documents | Upload (drag & drop), OCR extraction, review queue, approve → draft journal entry + purchase invoice, document requests to clients | OCR **simulated** |
| Accounting | Chart of accounts (simplified FBiH plan), journal with balanced-entry editor, general ledger, trial balance, P&L and balance sheet, CSV export | Real |
| Sales & invoicing | Invoices (create, edit, issue → posted JE, record payment, cancel/storno with reversing entry), live preview/print to PDF, partners, templates | Real; fiscalisation **needs real API** |
| Banking & cash | Bank accounts, transactions (manual entry, simulated statement import), reconciliation with match suggestions, cash register (blagajna) posting to GL | Bank feeds **simulated** |
| Tax / PDV | Monthly PDV calculation per client with GL cross-check, draft return, tax calendar, tax reports, CSV/XML (demo) export | Real calc; UIO e-filing **needs real API** |
| Payroll & HR | Employees, payroll runs with illustrative FBiH contributions, posting to GL, absences | Illustrative parameters |
| Fixed assets | Register, straight-line depreciation, monthly depreciation posting, disposal | Real |
| Tasks & workflow | Kanban / table / calendar views, task detail with history, automation rules (trigger → action) | Real (rules run in-app) |
| Calendar | Month/week views combining tax deadlines, tasks, payroll and grant deadlines | Real |
| MojPoticaj | 17 fictional grant calls, eligibility matching per client with reasons, applications pipeline | Real matching; grant feed **needs real API** |
| AI assistant | Chat with context (client, documents, ledger), suggested prompts, saved conversations, actions (create task, open record) | **Simulated** provider behind `ASSISTANT_PROVIDER` |
| Integrations | Hub of 38 connectors, connect/configure/test/sync flows, sync logs, error states | **Simulated** (`MockConnector`); no credentials stored |
| Reports | 10 office reports (revenue, expenses, outstanding receivables, client profitability, services, hours, team productivity, client growth, documents, grants) with CSV and print-to-PDF; financial statements live under Accounting | Real |
| Settings | Profile, office, users & roles, tax rules, subscription, audit log, security, demo data | Real (security settings illustrative) |
| Platform admin | Cross-tenant overview, firms, plans (Starter 99 KM, Professional 199 KM, Business 349 KM, Enterprise custom), usage | Billing **simulated** |
| Client portal | Mobile-friendly: home, documents & upload, requests, invoices, messages, deadlines, grants, profile | Real |
| Presentation mode | 6 guided scenarios with step panel and one-click reset | Real |

## Pilot edition (default) and roadmap
The app is positioned as a helper for the accountant: they enter, check and confirm; MojRačun organises and reminds.
Payroll, fixed assets, MojPoticaj grants, AI assistant and integrations are **roadmap modules**, hidden by default
(`ROADMAP_FEATURES` in `core/auth/permissions.ts`). A direct link shows a "coming in a later version" page; plan cards mark
them "coming later". Demo guide → "Show roadmap modules" turns them on (and their scenarios 4, 5 and 9). Calculation
screens say the accountant checks and files; sales invoices say they are records, not fiscal invoices.

## Subscription tiers (enforced in the app)
Modules are gated by the office's plan (`FEATURE_MIN_PLAN` in `core/auth/permissions.ts`), on top of role permissions.
Locked modules are hidden from the menu; a direct link opens an upgrade page; the sidebar shows the plan and how many modules
are locked. Changing the plan in Settings → Subscription updates the menu immediately.

| Plan | Modules |
| --- | --- |
| Starter (99 KM) | Dashboard, clients, accounting, invoicing, banking & cash, PDV, documents + OCR, tasks, calendar, basic client portal |
| Professional (199 KM) | + payroll & HR, fixed assets, MojPoticaj grants (office and portal) |
| Business (349 KM) | + reports & analytics (office and portal), AI assistant, integrations, workflow automation |
| Enterprise (custom) | everything + SSO, SLA, custom integrations |

Demo offices: Računovodstveni biro Una = Business, Sana Finance = Professional, Krajina Konto = Starter (trial). Amra
(office owner) can switch between Una and Krajina Konto to show the difference.

## Roles (simulated RBAC, tenant-scoped)
Platform administrator · office owner · senior accountant · accountant · assistant · client owner · client employee.
Navigation, routes (`canMatch` guard) and actions are restricted per role; data is scoped to the active office/client.
This is UI-level only – a backend must enforce it in production.

## Simulated integrations (no external calls)
38 connectors: ERPs (Pantheon, Synesis, e-Računi, Minimax, other local ERP), banks (UniCredit, Raiffeisen, NLB, ProCredit,
Sparkasse, generic PSD2), authorities (UIO BiH, Porezna uprava FBiH / RS, e-Faktura / fiscalisation), storage (Google Drive,
OneDrive, Dropbox, SharePoint), communication (Gmail, Outlook, SMTP, SMS, WhatsApp, Viber), AI/OCR (OpenAI, Claude, Gemini,
Azure Document Intelligence, generic OCR), e-signature (DocuSign, Adobe Sign, QES), payments (Stripe, Paddle), data export,
REST API, webhooks. All go through the connector abstraction (`connectors/connector.ts`) implemented by `MockConnector`;
secret fields live only in component memory during connect/test and are never persisted.

## Features that require real APIs / backend before production
- Authentication, authorization and tenant isolation enforced server-side (planned .NET API).
- Persistent database and document storage (uploads are in-memory blob URLs in the POC).
- Bank statement feeds / PSD2-style access; payment initiation.
- OCR / document AI (e.g. Azure Document Intelligence); LLM provider for the assistant.
- UIO e-filing of PDV returns, Porezna uprava filings, fiscalisation of invoices.
- Email delivery (invoices, requests, reminders) and inbound email capture.
- Billing / subscription payments.
- Legally validated payroll and tax parameters maintained per year and entity (FBiH / RS / BD).
