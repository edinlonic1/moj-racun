# MojRačun – Security, data protection and legal risk

Internal brief for the founders. **Not legal advice.** Before handling real client data, have a BiH data-protection lawyer
review this, and ideally a lawyer who also knows GDPR. Facts marked *(verify)* come from secondary sources.

## 1. Why this matters more for us than for a typical SaaS

We hold an accounting office's entire client book: ledgers, bank transactions, invoices, salaries, national ID numbers
(JMBG), IBANs and sick leave. One leak hits many companies and their employees at once. Our customers (accounting offices)
are also bound by professional and tax secrecy, so a breach at our end becomes their regulatory problem and their client
relationships. The biggest risks are a **cross-tenant leak** and **account takeover**, not an exotic attack.

### Scope decision: helper, not decision-maker
The pilot edition leaves out the modules with the highest legal risk: payroll (binding calculations, JMBG, health data),
filing or submitting anything to authorities, fiscal invoicing, bank connections and payments, stored third-party
credentials, the AI chat assistant and grant eligibility advice. Calculations that remain (PDV worksheet, statements) are
labelled as working tools from the accountant's own entries; OCR results are suggestions the accountant confirms; deadlines
are reminders the office confirms. Details: `docs/plans/PRODUCTION_PLAN.md` section 0.

## 2. Legal landscape

| Area | What applies | What it means for us |
| --- | --- | --- |
| Personal data, BiH | New Law on Personal Data Protection, Sl. glasnik BiH 12/25. In force since March 2025, applicable since 4 Oct 2025, modelled on GDPR. Two years from entry into force to bring processing in line. Fines reported up to 40M KM or 4% of turnover *(verify the exact article)*. Supervisor: Agency for Personal Data Protection (AZLP). | Build to GDPR standard from day one; it satisfies the BiH law in practice. |
| Personal data, EU | GDPR, if we host or process in the EU, use EU sub-processors, or serve clients that process data of people in the EU. | EU hosting makes us an EU-facing processor; same controls, so no extra cost. |
| Roles | The **accounting office is the controller** for its clients' data. **MojRačun is the processor.** We are the controller only for our own customer and account data. | We need a **Data Processing Agreement (DPA)** with every office: instructions-only processing, confidentiality, sub-processor list, assistance with data-subject rights, breach notification, deletion or return at the end. |
| Special-category data | Sick leave or absence reasons are **health data**. Payroll includes JMBG. | Stronger protection (field-level encryption, minimal visibility). Store only "sick leave" plus dates, never diagnoses. |
| Retention | Accounting and tax laws require books and source documents to be kept for statutory periods, often 5–11 years depending on the document *(verify per law)*. | Retention rules per document type. "Delete my data" must respect legal holds. Export on termination. |
| E-invoicing / fiscalisation | Law on Fiscalisation of Transactions in FBiH, Sl. novine FBiH 9/26: in force Feb 2026, applies once by-laws are adopted, at the latest within 18 months. EN 16931 e-invoices, including for B2B. | Integration through certified intermediaries. Never claim certification until we have it. |
| Tax / accounting correctness | Our calculations support the accountant; they are not a legal service. | Terms of Service must say this clearly: the accountant remains responsible and every posting needs human approval (as the POC already does). |

## 3. Data inventory (production)

| Data | Sensitivity | Where | Protection |
| --- | --- | --- | --- |
| User accounts (staff, client users) | Personal | Auth provider + DB | MFA, hashed credentials (never ours to store if using an IdP) |
| Client company data (JIB, address, contracts) | Confidential business | DB | Tenant isolation, encryption at rest |
| Ledger, invoices, bank transactions | Confidential financial | DB | Tenant isolation, audit trail, backups |
| Employee payroll (JMBG, salary, IBAN) | Personal, high risk | DB | Field-level encryption, role-restricted, masked in UI and exports by default |
| Absences (sick leave) | Health (special category) | DB | As payroll, minimal detail |
| Uploaded documents | Mixed, may hold anything | Blob storage | Malware scan, private containers, short-lived signed URLs |
| Integration credentials (bank, ERP, e-invoice) | Secret | Key Vault only | Never in the DB or logs; OAuth where possible (the POC already never persists secrets) |
| Audit log | Personal (who did what) | Append-only store | Immutable, retained per policy |

## 4. Threats and controls

| Threat | Realistic scenario | Controls |
| --- | --- | --- |
| Cross-tenant data leak | A query forgets the office filter; office A sees office B's clients. | `tenant_id` on every row. PostgreSQL row-level security as a second wall. Tenant resolved server-side from the token, never from the request. Automated tests that try to read another tenant's data on every endpoint. |
| Account takeover | Accountant phished; attacker exports all clients. | Mandatory MFA (passkeys preferred) for staff. New-device alerts. Rate limiting. Session timeout. Export and bulk-download events alerted and logged. |
| Broken authorization | A client user calls an office API; an assistant approves payroll. | Enforce `ROLE_SECTIONS` / `ROLE_ACTIONS` and plan gating **on the API** (the POC only does it in the UI). Deny by default. Authorization tests per role. |
| Invoice / IBAN fraud (business email compromise) | A forged supplier invoice with a changed IBAN goes through OCR. | Flag IBAN changes against the partner's history and require confirmation. This is also a selling point. |
| Malicious uploads | A PDF with malware, or an HTML/SVG with script. | File-type validation and AV scanning. Serve user files from a separate domain with `Content-Disposition: attachment`; never render untrusted HTML inline. |
| AI / LLM risks | Prompt injection in an uploaded document ("ignore instructions…"); data sent to an LLM vendor is retained or used for training. | EU-region providers with zero-retention / no-training contracts listed as sub-processors. Treat document text as untrusted data. The AI never posts, pays or sends on its own; a human approves (as in the POC). Per-tenant context only. |
| Ransomware / data loss | Cloud account compromised; database deleted. | Immutable, versioned backups in a separate account. Point-in-time recovery. Quarterly restore tests. Defined RPO ≤ 15 min and RTO ≤ 4 h. Least-privilege cloud IAM with break-glass accounts. |
| Supply chain | A compromised npm or NuGet package. | Lockfiles, Dependabot/Renovate, SCA scanning, pinned CI actions, SBOM, review before upgrades. |
| Web vulnerabilities | XSS, CSRF, injection. | Angular's escaping (no `bypassSecurityTrust` except reviewed cases, as today). Strict CSP. Parameterised queries / EF Core. OWASP ASVS L2 as the checklist. Pen test before launch and yearly. |
| Insider / support access | A support engineer browses client data. | No standing access. Time-boxed, customer-approved support access, fully audited. |
| DDoS / availability | Outage on the 10th (PDV deadline day). | CDN/WAF, autoscaling, status page, SLA with credits instead of open-ended liability. |

## 5. Legal and contractual protection for the company

1. **Company structure**: operate through a d.o.o., so liability sits with the company.
2. **Terms of Service**:
   - Limit liability to fees paid in the last 12 months.
   - Exclude indirect damages.
   - State that the software assists and does not give accounting, tax or legal advice, and that users approve every posting and filing.
   - Set acceptable use.
3. **DPA** (as in section 2), with a published **sub-processor list** (cloud, OCR, LLM, e-mail) and 30 days' notice of changes.
4. **SLA**: uptime target and service credits as the sole remedy for downtime.
5. **Insurance**: cyber liability (breach response, notification costs, extortion) plus professional indemnity / tech E&O.
6. **Privacy documentation**:
   - Privacy policy.
   - Record of processing activities.
   - DPIA for payroll and AI processing.
   - Cookie consent only if non-essential cookies are used.
   - Check whether a DPO is required (large-scale processing of special-category data may trigger it).
7. **Incident response plan**:
   - Severity levels, on-call, and a forensics retainer.
   - Notify the affected offices (our controllers) without undue delay so they can meet their own obligations. GDPR's benchmark is 72 h to the authority; confirm the BiH law's deadline.
   - Prepared templates.
8. **Trademark**: clear "MojRačun" / "MojPoticaj" before launch (name conflicts are a common early lawsuit).
9. **Honest marketing**:
   - No "100% secure", "certified" or "legally compliant" claims until true.
   - Pitch security as commitments of the production version. The current demo uses fictional data locally.

## 6. Roadmap

**Before a pilot with any real client data**
- [ ] Real auth (OIDC) with mandatory MFA; API-side RBAC, plan gating and tenant isolation with tests.
- [ ] EU hosting, TLS, encryption at rest, secrets in Key Vault, backups with one restore test.
- [ ] DPA, ToS, privacy policy, sub-processor list; pilot agreement that limits scope and liability.
- [ ] Audit log persisted; export and delete per tenant.
- [ ] Upload scanning and a separate file domain.

**Before general launch**
- [ ] External penetration test; fix highs and criticals.
- [ ] DPIA (payroll, AI); record of processing; incident response plan exercised once.
- [ ] Field-level encryption for JMBG, IBAN and health-related fields; masking in UI and exports.
- [ ] Cyber and professional insurance in place.
- [ ] Status page, SLA, monitoring and alerting (including bulk-export alerts).

**Within 12 months**
- [ ] ISO/IEC 27001 (or SOC 2) readiness: a sales asset for larger offices.
- [ ] IBAN-change fraud detection; anomaly alerts on logins and exports.
- [ ] Yearly pen test; responsible-disclosure policy and later a bug bounty.

## 7. Where the POC stands today

What it already does right:
- No secrets are persisted.
- Postings need human approval.
- The AI and OCR are clearly labelled as simulated.
- Strict tenant scoping in the read model.
- No unsafe HTML rendering.

What it does not have yet:
- Data lives in the browser's `localStorage`.
- No real authentication.
- RBAC and plan checks run only in the UI.

This is acceptable for a demo with fictional data and **must not be used with real data**.
