# MojRačun – From demo to production

Scope: everything the demo shows, built on a real backend, database and security baseline. Also covers how users and
organisations are set up, the data-import service, and documents (upload, view, edit, print).
Security requirements: `docs/compliance/SECURITY_AND_DATA_PROTECTION.md`.

## 0. Product principle and pilot edition (decided 26.12.2026)

**MojRačun is a helper for the accountant, not a replacement.** We make uploading, organising and finding things faster;
the accountant enters, checks and confirms. Where we calculate (PDV worksheet, trial balance, statements), it is a working
tool built from the accountant's own entries, and the accountant decides what is filed. We do not file returns, issue
fiscal invoices, move money or give tax, payroll or grant advice. This keeps our legal exposure low while the
time savings (documents, client chasing, reconciliation, reminders) stay.

| In the pilot edition | Later versions (roadmap) | Why later |
| --- | --- | --- |
| Clients, client portal, invitations | Payroll & HR | Binding calculations, JMBG and sick-leave (health) data |
| Documents: upload, phone scan, OCR as a suggestion the accountant confirms | Fixed assets | Another calculation we would own; not needed on day one |
| Bookkeeping the accountant enters and posts; ledger, trial balance, working statements | MojPoticaj grants | Eligibility advice → liability if wrong |
| Sales/purchase invoices as **records** (not fiscal invoices) | AI assistant (chat) | Answers read as advice; data sent to an AI provider |
| Bank statement import (file upload), reconciliation suggestions | Integrations hub | Stores third-party credentials |
| PDV working calculation, deadline reminders (office confirms dates) | E-filing, fiscal e-invoicing, live bank APIs | Official submissions and payments |
| Tasks, calendar, reports, assisted import approved by the office | | |

In the demo this is the default: roadmap modules are hidden (`ROADMAP_FEATURES` in `core/auth/permissions.ts`), a direct
link explains they come later, and the Demo guide has a "Show roadmap modules" switch for pitching the vision.

Open question for a lawyer before the pilot: whether recording sales invoices in our software falls under the FBiH
fiscalisation law (Sl. novine FBiH 9/26) requirements for software. If yes, sales invoices move to the roadmap too.

## 1. Target architecture (short)

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | The existing Angular 22 app; `DemoStore`/services swapped for HTTP API services | ~70% of the UI is reusable as is |
| Backend | .NET 10 modular monolith (one deployable, one module per demo feature folder), REST + OpenAPI | One team, clear module boundaries, split later if needed |
| Database | PostgreSQL, `tenant_id` on every row + row-level security; EF Core migrations | Strong isolation, money as integer cents (as in demo), mature |
| Files | Object storage (Azure Blob / S3-compatible), private, signed URLs, AV scan | Documents never sit in the DB |
| Identity | OIDC provider (Entra External ID, Auth0 or Keycloak) with MFA / passkeys | We never store passwords |
| Jobs | Background worker (Hangfire or queue): OCR, imports, e-mails, reminders, automation rules | Long tasks out of requests |
| AI / OCR | Azure Document Intelligence, LLM in EU region, zero data retention | Behind the existing `Connector` / `ASSISTANT_PROVIDER` seams |
| Hosting | EU region, infrastructure as code, staging + production, backups in a separate account | GDPR / BiH law, disaster recovery |

## 2. How users and organisations are set up

### Hierarchy
```
Platform (MojRačun)            ── super admin (you), onboarding specialists, support
└── Accounting office (tenant)  ── owner, senior accountant, accountant, assistant
    └── Client company          ── client owner, client employees (portal users)
        └── Client's workers     ── payroll records only, NOT users
```

### Model
- **User**: one global identity per e-mail (from the OIDC provider).
- **Membership**: (user, office, role), plus for client users the client company. One person can belong to several
  offices (Amra in the demo) or to several client companies.
- **Assignment**: which staff member handles which client (accountant per client), which drives visibility for the
  restricted roles.
- **Plan and seats**: on the office. Limits (clients, staff, AI credits, storage) are enforced on invite and create.

### Who invites whom
| Step | Who | How |
| --- | --- | --- |
| 1 | Super admin creates the office (name, JIB, plan, trial end) and enters the owner's e-mail | Platform admin → Firms → New office |
| 2 | Office owner gets an invitation e-mail | Signed, single-use link, expires in 72 h; on accept: set up login + MFA, accept ToS + DPA |
| 3 | Owner invites staff with a role (and optionally assigns clients) | Settings → Users → Invite; seat limit of the plan checked |
| 4 | Office creates client companies | Manually, by import (section 3), or later by JIB lookup |
| 5 | Office invites the client owner to the portal | Client profile → Portal access → Invite |
| 6 | Client owner invites their own employees (e.g. bookkeeper, assistant) | Portal → Users; office sees and can revoke; employees get no financials by default |

Rules:
- An invitation always carries the role and scope. Nobody can grant a role higher than their own.
- An office cannot remove its last owner. Ownership transfer needs confirmation from both sides.
- Leaving or deactivating a member removes access immediately (session revocation) but keeps their audit history.
- Client changes accounting office: the data belongs to the old office (it is the controller). They export it for the
  client; the new office imports it.
- Support access: time-boxed, approved by the office owner, fully audited, never standing access.
- Later: self-service sign-up for offices with a trial (sales-led first, as you described).

## 3. Data entry and import (product feature + paid service)

Build **one import engine** in the backend, used by both the office UI and our onboarding team. Avoid one-off scripts,
so every import is validated, reviewable, audited and reversible.

**Pipeline**:
1. **Upload**: the office uploads CSV/XLSX in the app ("Import request"), never by e-mail (GDPR).
2. **Mapping**: columns are mapped to our fields. Mappings are saved as templates per source (Excel, Pantheon export,
   other local ERP).
3. **Validation**: JIB/JMBG checksums, required fields, duplicates, dates and amounts, account codes exist. Opening
   balances must balance (debit = credit), and open items must agree with the opening balances.
4. **Staging preview**: rows with errors and warnings. The operator fixes the data or the mapping. Nothing is live yet.
5. **Approval**: the office owner (or the operator, with office consent) approves.
6. **Commit**: all data goes in as one batch with a batch id, and a batch can be rolled back.
7. **Report**: rows imported, skipped and fixed. This doubles as the deliverable of the paid service.

**What can be imported**: clients, partners (customers and suppliers), chart of accounts mapping, opening balances,
open invoices, staff, client workers for payroll, fixed assets register, historical invoices and journal entries.

**Paid service ("We migrate you")**:
- The office grants our onboarding specialist time-limited access to an import request.
- We run mapping, validation and fixes, and the office approves.
- Pricing (placeholders): per client company migrated [__ KM], or per 1,000 rows [__ KM], plus an optional full
  migration package.
- A continuous document-capture service (we process their OCR queue) is possible later, but it is bookkeeping work with
  liability: price and contract it separately.

## 4. Documents

### Current demo
| Capability | Office | Portal | Note |
| --- | --- | --- | --- |
| Upload (drag & drop, multiple; phone upload in portal) | yes | yes | Kept only in browser memory: gone after reload |
| View | PDF + images | no | Seeded demo documents show a simulated preview |
| Download | yes | yes | Seeded documents download as a text summary |
| New version, tags, archive | yes | no | |
| OCR review → posting | yes | – | Simulated OCR |
| Print | **no** | **no** | |
| Rename, change category/client, delete | **no** | **no** | |
| Edit content / annotate | **no** | **no** | |

### Production design
- **Storage**: the original file in object storage, hash recorded, AV scan before anyone can open it, thumbnails
  generated.
- **View**: PDF.js viewer for PDFs and images, in the office and the portal. Word/Excel converted to PDF server-side for
  preview (e.g. Gotenberg/LibreOffice). Files served from a separate domain.
- **Print**: a print button in the viewer (browser print of the PDF). "Print package": selected documents merged into
  one PDF, e.g. for an audit.
- **Edit**: originals are **immutable**, because a source document for bookkeeping must not change. "Edit" therefore
  means:
  - Metadata: name, category, client, period, tags.
  - Annotations and stamps ("Proknjiženo NK-2026-0017", notes) on an overlay layer.
  - Page operations (rotate, split a multi-invoice scan, merge pages), which create a new version.
  - Editing Word/Excel content via Microsoft 365 / Google integration (WOPI) later, as an Enterprise feature.
- **Delete**: soft delete with legal hold. Hard deletion only after the retention period, logged.
- Later: e-signature (connector already in the hub) and retention policies per document type.

## 5. Mobile (selling point)

### Demo today
- The client portal is built for phones first: bottom navigation, a bottom-sheet upload, and a camera button that opens the
  back camera.
- Every office page was checked at iPhone width (390 px) with no cut-off content. Wide tables scroll inside their card.
- The office upload now also has a "Photograph a document" button on phones.

### Production
- **Installable app (PWA)**: home-screen icon, full screen, push notifications for deadlines and requests. No app-store
  release needed at first. Native apps only if push or camera limits demand it.
- **Scan flow**:
  - Photograph several pages; automatic edge detection, crop and perspective fix; contrast boost ("scanner look").
  - Reorder or delete pages, then save as **one PDF**. Processing on the phone keeps it fast and private.
  - Upload goes in the background with retry, so a weak signal doesn't lose the photo.
  - The OCR queue picks the PDF up exactly like a desktop upload.
- **Edit later on any device**: rename, category, annotations and stamps, rotate/split (section 4). Printing on desktop,
  or from the phone via the system print dialog.
- **Mobile-first screens**: approvals (OCR review, payroll approval), task inbox, messages, deadlines, the client's
  key figures. Heavy screens (journal editor, reconciliation) stay usable on phones but are desktop-optimised.
- **Security on phones**: passkeys / biometric login, short sessions, no documents cached unencrypted offline.

## 6. Estimate

The table below is the **full v1.0** (every demo module). The pilot edition from section 0 is at the end of this section.

### Assumptions
- **Team**: 2 backend (.NET), 1.5 frontend (Angular), 0.5 QA/DevOps, you as product owner, plus external lawyer and pen
  tester.
- **Scope**: everything in the demo plus sections 2–4 and the security baseline.
- **Real external integrations**: one bank statement format per major bank, e-mail ingest, Google Drive/OneDrive.
  Live bank APIs, UIO e-filing and e-invoice intermediaries depend on third parties and are estimated separately.
- **Unit**: person-weeks (pw), including tests.

| Work package | pw |
| --- | --- |
| Foundations: solution, CI/CD, infrastructure as code, environments, logging/monitoring | 3 |
| Identity, memberships, invitations, roles, plan limits, RLS tenancy, audit log | 6 |
| Core data model, migrations, demo tenant seed | 3 |
| Clients / CRM, contracts, messages | 3 |
| Documents: storage, scanning, viewer, versions, annotations, print, OCR integration, review queue | 6 |
| Accounting engine: CoA, journal, numbering, reversal, period locking, GL, trial balance, statements | 6 |
| Invoicing: invoices, payments, storno, PDF generation, templates, e-mail sending | 4 |
| Banking: accounts, statement parsers (MT940/CSV per bank), reconciliation, cash register | 5 |
| Tax / PDV: calculation, GL check, official export formats, tax calendar | 4 |
| Payroll FBiH: legally reviewed parameters, MIP-1023 export, encrypted JMBG, absences | 5 |
| Fixed assets: register, depreciation, acquisition/disposal postings | 2 |
| Tasks, automation rules engine, calendar, notifications (e-mail + in-app realtime) | 4 |
| Client portal API and permissions | 2 |
| MojPoticaj: grant catalogue management, matching, applications | 2 |
| AI assistant: tenant-scoped retrieval, guardrails, provider integration | 3 |
| Integrations hub + first real connectors | 5 |
| Reports and exports (server-side) | 3 |
| Subscriptions and billing (start with invoices + bank transfer, card later), usage limits | 3 |
| Platform admin | 2 |
| Import engine, mapping templates, operator workflow | 4 |
| Frontend: API services instead of DemoStore, auth and invitation flows, import UI, document viewer, error/loading states | 10 |
| Mobile: PWA, multi-page scan → PDF (edge detection, crop, enhance), background upload, mobile-first screens and testing on real devices | 5 |
| Security hardening, GDPR features (export, deletion, retention), backups/DR, pen-test fixes | 4 |
| QA automation (API + E2E), UAT with pilot offices | 6 |
| **Total** | **≈ 100** |
| Contingency 25% | ≈ 25 |
| **Total with contingency** | **≈ 125 pw** |

### Timeline with the team above (≈ 4 people)
| Milestone | Content | Calendar |
| --- | --- | --- |
| **Pilot release** | Identity and invitations, tenancy, clients, documents + OCR + mobile scan, accounting, invoicing, banking (statement import), PDV, portal (PWA), tasks, import engine, security baseline, legal documents | **≈ 4–4.5 months** |
| **v1.0** | + payroll, fixed assets, reports, AI assistant, integrations, billing, platform admin, pen test passed | **≈ 7–8 months** |

Smaller team: 2 developers using AI-assisted development → pilot in about 6 months, v1.0 in about 11–12 months.
Legal review, pen test and bank partnerships take calendar time regardless of team size, so start them early.

### Pilot edition only (section 0 scope)
Drops payroll (5), fixed assets (2), MojPoticaj (2), AI assistant (3), integrations hub (5) and most of billing/platform
admin (3), and shrinks invoicing and tax to records and working calculations (−3): ≈ 77 pw, **≈ 95 pw with
contingency** at the full-team process above. A **lean first release** cuts further: phone photo upload instead of
multi-page scan → PDF, one bank statement format, no automation engine or realtime notifications, manual billing, and
smaller frontend/QA packages: **≈ 25–35 pw**. These are judgement-based estimates, not a task-level breakdown.

### Outside the estimate (third parties)
- Live bank APIs (PSD2-style): depends on each bank's offer and contracts.
- UIO e-filing of PDV and Porezna uprava e-services: until a public API exists, we produce the official files for upload.
- E-invoicing / fiscalisation (FBiH law 9/26): integration via a certified intermediary once by-laws are published
  (expected by 2027). Plan about 4–6 pw at that point.
- Republika Srpska / Brčko rules (payroll, tax) if we expand beyond FBiH.
