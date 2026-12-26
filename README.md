# MojRačun – Accounting OS (interactive POC)

**Vaše poslovanje. Pod kontrolom. · Your Business. Under Control.**

A bilingual (Bosnian / English) proof of concept of an operating system for accounting offices and their business
clients in Bosnia and Herzegovina: accounting ERP, CRM, documents with OCR, tasks and automation, client portal,
**MojPoticaj** grant matching, AI assistant, integration hub, reporting and SaaS administration – all sharing one dataset.

> **Demo only.** Every company, person, amount and public call is fictional. Integrations, OCR and AI are simulated.
> Tax, payroll and accounting calculations are illustrative and **not legally validated**. This is not a production system.

## Run it
Requirements: Node.js 20+ (tested with Node 25 / npm 11).

```bash
npm install
npm start          # http://localhost:4200 – keeps translations in sync and opens the browser
```

Other commands:
| Command | What it does |
| --- | --- |
| `npm run build` | production build to `dist/moj-racun` (runs the translation build first) |
| `npm test` | unit tests (Vitest) |
| `npm run i18n` | merge `i18n/<lang>/*.json` → `public/assets/i18n/<lang>.json`; fails if bs-BA and en-US keys differ |
| `node e2e/scenarios.cjs` | end-to-end demo scenarios against a running dev server on port 4300 (`npx ng serve --port 4300`; needs Playwright) |

## Demo identities (no password – use the role switcher)
Open the avatar menu (top right) → **Demo uloga / Demo role**, or the role chips in **Presentation mode**.

| User | Role | Lands on |
| --- | --- | --- |
| Amra Kovačević | Accounting firm owner (offices: Računovodstveni biro Una, Krajina Konto) | Dashboard |
| Senad Mujić | Senior accountant | Dashboard |
| Lejla Hadžić | Accountant (assigned to Una Trade) | Dashboard |
| Ena Bajrić | Office assistant | Dashboard (limited menu) |
| Emir Delić | Business client owner – Una Trade d.o.o. | Client portal |
| Selma Delić | Business client employee – Una Trade d.o.o. | Client portal (no financials) |
| Mirza Hodžić | Platform administrator | Platform admin |

Useful shortcuts: **Ctrl+K** global search, **Alt+L** switch language, **Alt+T** light/dark theme.
**Prezentacija / Presentation** button in the header opens the guided demo (6 scenarios, see `DEMO_SCENARIOS.md`).
Reset everything: avatar menu → *Resetuj demo podatke* (or Settings → Demo data).

## Documentation
- `ARCHITECTURE.md` – structure, data/tenancy rules, conventions, how mocks are replaced by a real API
- `FEATURES.md` – what is implemented, simulated, or requires real APIs
- `DEMO_SCENARIOS.md` – the guided demo flows
- `IMPLEMENTATION_STATUS.md` – status per module, verification results, known limitations, next steps
- `docs/compliance/SECURITY_AND_DATA_PROTECTION.md` – data protection (BiH law 12/25, GDPR), threat model, legal safeguards, security roadmap
- `docs/plans/PRODUCTION_PLAN.md` – production architecture, users/invitations, data import service, documents, mobile, effort estimate
- `PROJECT_PLAN.md` – goals, phases, risks
