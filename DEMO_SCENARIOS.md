# Demo scenarios

Start: `npm start` → http://localhost:4200. Default identity: **Amra Kovačević**, owner of *Računovodstveni biro Una* (Bihać).
Toggle **Prezentacija / Presentation** in the header for the guided panel (scenario steps, language switch, role switch, reset data).
Language: BS/EN switch in the header (or Alt+L). Reset: user menu → *Resetuj demo podatke*.

| # | Scenario | Steps |
| --- | --- | --- |
| 1 | Managing a new client | Clients → *Novi klijent* → fill the form (JIB 13 digits) → assign accountant → save. Profile opens with contract draft, onboarding task, activity entry; dashboard client count updates. |
| 2 | Processing a purchase invoice | Documents → drag a file (e.g. `racun-hifa.jpg`) → client → OCR runs (≈2 s, simulated) → *Pregledaj* → adjust fields, check confidence → *Odobri* → draft journal entry created → Accounting → Journal entries → post it. An automation task was created for the accountant. |
| 3 | Missing documentation | Client profile (Una Trade) → *Zatraži dokument* → "Izvod banke" → switch role to **Emir Delić** (client) → portal shows notification + open request → upload → switch back to Lejla/Amra → task moved to *Na pregledu*, notification received. |
| 4 | Discovering a grant | MojPoticaj → Smart matching → client Una Trade → ranked matches with reasons / missing requirements → *Pokreni prijavu* → application appears in the pipeline; client sees it in the portal. |
| 5 | Connecting an external system | Integrations → Gmail/Pantheon → *Poveži* → demo credentials → *Testiraj vezu* → *Poveži* → details page → *Sinhronizuj* → logs. All simulated; secrets never stored. |
| 6 | Financial reporting | Client profile → *Finansijski pregled* → demo P&L, ratios, charts → export CSV / print to PDF. Reports & Analytics for office-wide reports. |

All companies, people, amounts and public calls are fictional demo data.
