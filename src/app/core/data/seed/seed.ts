// Deterministic generator for the fictional demo dataset. Every record is fictional demo data.
// Dates are relative to the seeding day so deadlines and "this month" always look current.
import { addDays, addMonths, lastMonths, today } from '../dates';
import {
  Activity,
  AppNotification,
  AutomationRule,
  BankAccount,
  BankTransaction,
  CashEntry,
  Client,
  ClientEmployee,
  Contract,
  DemoState,
  DocumentFile,
  DocumentRequest,
  Employee,
  FixedAsset,
  GrantApplication,
  IntegrationConnection,
  Invoice,
  InvoiceLine,
  JournalEntry,
  Message,
  Office,
  Partner,
  PayrollRun,
  Absence,
  Task,
  TaskStatus,
  TaxDeadline,
  TimeEntry,
  User,
  Industry,
  AccountingService,
  ObligationType,
} from '../models';
import { invoiceTotals, splitGross, toCents } from '../money';
import { calculatePayroll } from '../payroll';
import { ACCOUNTS, GRANT_DEFS, TAX_RULES } from './reference';

export const DEMO_STATE_VERSION = 3;

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSeed(now: Date = new Date()): DemoState {
  const rand = mulberry32(20260101);
  const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
  const digits = (n: number) => Array.from({ length: n }, () => int(0, 9)).join('');
  const T = today();
  const ts = (date: string, h = 9, m = 0) =>
    `${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+01:00`;
  let seq = 0;
  const nid = (p: string) => `${p}${(++seq).toString(36).padStart(4, '0')}`;

  // ---------- Offices ----------
  const offices: Office[] = [
    {
      id: 'o1',
      name: 'Računovodstveni biro Una d.o.o.',
      city: 'Bihać',
      address: 'Bosanska 12, 77000 Bihać',
      jib: '4263001230009',
      email: 'ured@biro-una.demo',
      phone: '+387 37 220 110',
      plan: 'business',
      subscriptionStatus: 'active',
      createdAt: addMonths(T, -26),
      storageUsedMb: 3860,
      aiCreditsUsed: 1240,
      aiCreditsLimit: 5000,
      brandColor: '#1e3a8a',
    },
    {
      id: 'o2',
      name: 'Krajina Konto d.o.o.',
      city: 'Cazin',
      address: 'Trg ZAVNOBiH-a 4, 77220 Cazin',
      jib: '4263114560003',
      email: 'info@krajinakonto.demo',
      phone: '+387 37 514 300',
      plan: 'starter',
      subscriptionStatus: 'trial',
      trialEndsAt: addDays(T, 9),
      createdAt: addDays(T, -21),
      storageUsedMb: 420,
      aiCreditsUsed: 88,
      aiCreditsLimit: 300,
      brandColor: '#0f766e',
    },
    {
      id: 'o3',
      name: 'Sana Finance d.o.o.',
      city: 'Sanski Most',
      address: 'Banjalučka 31, 79260 Sanski Most',
      jib: '4263227890001',
      email: 'kontakt@sanafinance.demo',
      phone: '+387 37 686 222',
      plan: 'professional',
      subscriptionStatus: 'past_due',
      createdAt: addMonths(T, -14),
      storageUsedMb: 2210,
      aiCreditsUsed: 1150,
      aiCreditsLimit: 2000,
      brandColor: '#7c2d12',
    },
  ];

  // ---------- Staff ----------
  const E = (
    id: string,
    officeId: string,
    name: string,
    title: string,
    role: Employee['role'],
    rate: number,
    color: string,
  ): Employee => ({
    id,
    officeId,
    name,
    title,
    role,
    color,
    email:
      name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace('đ', 'dj')
        .split(' ')
        .join('.') + '@demo.ba',
    phone: `+387 61 ${digits(3)} ${digits(3)}`,
    hourlyRate: toCents(rate),
  });
  const employees: Employee[] = [
    E('e1', 'o1', 'Amra Kovačević', 'Direktorica', 'office_owner', 60, '#1d4ed8'),
    E('e2', 'o1', 'Senad Mujić', 'Viši računovođa', 'senior_accountant', 45, '#0891b2'),
    E('e3', 'o1', 'Lejla Hadžić', 'Računovođa', 'accountant', 35, '#7c3aed'),
    E('e4', 'o1', 'Haris Ramić', 'Računovođa', 'accountant', 35, '#059669'),
    E('e5', 'o1', 'Medina Kurtović', 'Računovođa – plate', 'accountant', 35, '#db2777'),
    E('e6', 'o1', 'Ena Bajrić', 'Administrativna asistentica', 'assistant', 20, '#ea580c'),
    E('e7', 'o1', 'Adnan Pašić', 'Viši računovođa', 'senior_accountant', 45, '#4f46e5'),
    E('e8', 'o1', 'Dženana Avdić', 'Računovođa', 'accountant', 35, '#65a30d'),
    E('e9', 'o2', 'Alma Mehić', 'Viša računovotkinja', 'senior_accountant', 40, '#0f766e'),
    E('e10', 'o2', 'Kenan Šabić', 'Računovođa', 'accountant', 30, '#b45309'),
    E('e11', 'o3', 'Jasmin Dizdarević', 'Direktor', 'office_owner', 55, '#7c2d12'),
    E('e12', 'o3', 'Aida Selimović', 'Računovođa', 'accountant', 32, '#9333ea'),
  ];
  const accountantsByOffice: Record<string, string[]> = {
    o1: ['e2', 'e3', 'e4', 'e5', 'e7', 'e8'],
    o2: ['e9', 'e10'],
    o3: ['e11', 'e12'],
  };

  // ---------- Clients ----------
  type CDef = [
    id: string,
    office: string,
    name: string,
    industry: Industry,
    legal: Client['legalForm'],
    size: Client['size'],
    city: string,
    founded: number,
    emps: number,
    ownerF: boolean,
    ownerAge: number,
    vat: boolean,
    feeKm: number,
    contact: string,
    status?: Client['status'],
  ];
  const cdefs: CDef[] = [
    [
      'c01',
      'o1',
      'Una Trade d.o.o.',
      'trade',
      'doo',
      'small',
      'Bihać',
      2012,
      14,
      false,
      46,
      true,
      650,
      'Emir Delić',
    ],
    [
      'c02',
      'o1',
      'Bihać Construction d.o.o.',
      'construction',
      'doo',
      'medium',
      'Bihać',
      2008,
      52,
      false,
      55,
      true,
      1200,
      'Nedim Halilović',
    ],
    [
      'c03',
      'o1',
      'Krajina Foods d.o.o.',
      'food',
      'doo',
      'small',
      'Bihać',
      2015,
      23,
      true,
      41,
      true,
      850,
      'Azra Mušić',
    ],
    [
      'c04',
      'o1',
      'Green Energy Solutions d.o.o.',
      'energy',
      'doo',
      'small',
      'Bosanska Krupa',
      2019,
      9,
      false,
      34,
      true,
      550,
      'Tarik Hodžić',
    ],
    [
      'c05',
      'o1',
      'Una Consulting d.o.o.',
      'consulting',
      'doo',
      'micro',
      'Bihać',
      2021,
      4,
      true,
      32,
      true,
      350,
      'Merima Begić',
    ],
    [
      'c06',
      'o1',
      'Digital Krajina d.o.o.',
      'it',
      'doo',
      'small',
      'Bihać',
      2018,
      17,
      false,
      31,
      true,
      700,
      'Dino Ćehić',
    ],
    [
      'c07',
      'o1',
      'Pounje Agro d.o.o.',
      'agriculture',
      'doo',
      'small',
      'Bosanska Krupa',
      2010,
      11,
      false,
      58,
      true,
      500,
      'Ramiz Osmanović',
    ],
    [
      'c08',
      'o1',
      'Ripač Wood d.o.o.',
      'wood',
      'doo',
      'small',
      'Bihać',
      2006,
      28,
      false,
      49,
      true,
      800,
      'Safet Kadić',
    ],
    [
      'c09',
      'o1',
      'Kostela Transport d.o.o.',
      'transport',
      'doo',
      'small',
      'Bihać',
      2014,
      16,
      false,
      44,
      true,
      600,
      'Elvir Mehmedović',
    ],
    [
      'c10',
      'o1',
      'Poliklinika Sedra d.o.o.',
      'healthcare',
      'doo',
      'small',
      'Bihać',
      2017,
      21,
      true,
      47,
      false,
      750,
      'dr. Belma Zulić',
    ],
    [
      'c11',
      'o1',
      'Pekara Sedra – obrt',
      'food',
      'obrt',
      'micro',
      'Bihać',
      2023,
      3,
      false,
      29,
      false,
      180,
      'Armin Alagić',
    ],
    [
      'c12',
      'o1',
      'Japodi Craft d.o.o.',
      'manufacturing',
      'doo',
      'micro',
      'Bihać',
      2020,
      6,
      true,
      36,
      true,
      400,
      'Lamija Šehić',
    ],
    [
      'c13',
      'o1',
      'Hotel Unski Biser d.o.o.',
      'tourism',
      'doo',
      'small',
      'Bihać',
      2011,
      19,
      false,
      52,
      true,
      900,
      'Muhamed Ibrahimpašić',
    ],
    [
      'c14',
      'o1',
      'Metalprofil Izačić d.o.o.',
      'manufacturing',
      'doo',
      'small',
      'Bihać',
      2009,
      34,
      false,
      51,
      true,
      950,
      'Fikret Dervišević',
    ],
    [
      'c15',
      'o1',
      'Zlatna Kapija Agro d.o.o.',
      'agriculture',
      'doo',
      'micro',
      'Bužim',
      2016,
      5,
      false,
      39,
      false,
      300,
      'Hasan Ćoralić',
    ],
    [
      'c16',
      'o1',
      'Krupa Energo d.o.o.',
      'energy',
      'doo',
      'micro',
      'Bosanska Krupa',
      2022,
      3,
      false,
      33,
      true,
      380,
      'Mirsad Bašić',
      'onboarding',
    ],
    [
      'c17',
      'o1',
      'Amila Design s.p.',
      'consulting',
      'sp',
      'micro',
      'Bihać',
      2024,
      1,
      true,
      27,
      false,
      150,
      'Amila Husić',
    ],
    [
      'c18',
      'o1',
      'Una River Rafting d.o.o.',
      'tourism',
      'doo',
      'micro',
      'Bihać',
      2013,
      7,
      false,
      42,
      true,
      450,
      'Jasmin Pehlivanović',
      'suspended',
    ],
    [
      'c19',
      'o2',
      'Cazin Plast d.o.o.',
      'manufacturing',
      'doo',
      'small',
      'Cazin',
      2013,
      26,
      false,
      48,
      true,
      700,
      'Admir Topić',
    ],
    [
      'c20',
      'o2',
      'Mljekara Cazinka d.o.o.',
      'food',
      'doo',
      'small',
      'Cazin',
      2007,
      31,
      false,
      57,
      true,
      850,
      'Suad Mujkić',
    ],
    [
      'c21',
      'o2',
      'Kladuša Logistika d.o.o.',
      'transport',
      'doo',
      'small',
      'Velika Kladuša',
      2016,
      18,
      false,
      45,
      true,
      600,
      'Esad Kekić',
    ],
    [
      'c22',
      'o2',
      'Bužim Kamen d.o.o.',
      'construction',
      'doo',
      'micro',
      'Bužim',
      2019,
      8,
      false,
      38,
      true,
      420,
      'Hamdija Ćehić',
    ],
    [
      'c23',
      'o2',
      'Studio Ljepote Sanela s.p.',
      'healthcare',
      'sp',
      'micro',
      'Cazin',
      2022,
      2,
      true,
      30,
      false,
      150,
      'Sanela Bajramović',
    ],
    [
      'c24',
      'o3',
      'Sana Wood d.o.o.',
      'wood',
      'doo',
      'medium',
      'Sanski Most',
      2005,
      64,
      false,
      60,
      true,
      1300,
      'Senad Kurbegović',
    ],
    [
      'c25',
      'o3',
      'Sanski Agrar d.o.o.',
      'agriculture',
      'doo',
      'small',
      'Sanski Most',
      2012,
      12,
      true,
      50,
      true,
      550,
      'Mersiha Dedić',
    ],
    [
      'c26',
      'o3',
      'Mesoprerada Ključ d.o.o.',
      'food',
      'doo',
      'small',
      'Ključ',
      2010,
      22,
      false,
      53,
      true,
      750,
      'Nihad Avdagić',
    ],
    [
      'c27',
      'o3',
      'Sanska Digital d.o.o.',
      'it',
      'doo',
      'micro',
      'Sanski Most',
      2023,
      4,
      false,
      26,
      true,
      300,
      'Kenan Hasić',
    ],
  ];
  const streets = [
    'Bosanska',
    'Bihaćkih branilaca',
    'Pape Ivana Pavla II',
    'Ive Andrića',
    'Krupska',
    'Hamdije Kreševljakovića',
    'Safvet-bega Bašagića',
    'Prve bihaćke brigade',
    'Džemala Bijedića',
  ];
  const zip: Record<string, string> = {
    Bihać: '77000',
    'Bosanska Krupa': '77240',
    Bužim: '77245',
    Cazin: '77220',
    'Velika Kladuša': '77230',
    'Sanski Most': '79260',
    Ključ: '79280',
  };
  const servicesFor = (vat: boolean, emps: number): AccountingService[] => {
    const s: AccountingService[] = ['bookkeeping', 'annual_statements'];
    if (vat) s.push('vat');
    if (emps > 1) s.push('payroll');
    if (rand() > 0.6) s.push('consulting');
    if (rand() > 0.7) s.push('grants');
    return s;
  };
  const sizeRevenue: Record<Client['size'], [number, number]> = {
    micro: [60, 400],
    small: [400, 3500],
    medium: [3500, 12000],
    large: [12000, 40000],
  };
  const clients: Client[] = cdefs.map(
    ([
      id,
      officeId,
      name,
      industry,
      legalForm,
      size,
      city,
      foundedYear,
      employeesCount,
      ownerF,
      ownerAge,
      vat,
      feeKm,
      contactPerson,
      status,
    ]) => {
      const slug = name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z]+/g, '')
        .slice(0, 14);
      const [rmin, rmax] = sizeRevenue[size];
      return {
        id,
        officeId,
        name,
        industry,
        legalForm,
        size,
        city,
        municipality: city,
        canton: 'USK',
        entity: 'FBiH',
        jib: '42' + digits(11),
        vatNumber: vat ? '2' + digits(11) : null,
        address: `${pick(streets)} ${int(1, 120)}, ${zip[city]} ${city}`,
        contactPerson,
        phone: `+387 ${pick(['61', '62', '63'])} ${digits(3)} ${digits(3)}`,
        email: `info@${slug}.demo`,
        monthlyFee: toCents(feeKm),
        accountantId: pick(accountantsByOffice[officeId]),
        status: status ?? 'active',
        foundedYear,
        employeesCount,
        ownerGender: ownerF ? 'f' : 'm',
        ownerAge,
        annualRevenue: toCents(int(rmin, rmax) * 1000),
        services: servicesFor(vat, employeesCount),
        tags: [],
        createdAt: addMonths(T, -int(2, 30)),
        notes: '',
      };
    },
  );
  const c16 = clients.find((c) => c.id === 'c16')!;
  c16.createdAt = addDays(T, -6);
  const activeClients = clients.filter((c) => c.status !== 'archived');

  // ---------- Users (demo login identities) ----------
  const users: User[] = [
    {
      id: 'u-admin',
      name: 'Mirza Hodžić',
      email: 'admin@mojracun.demo',
      role: 'platform_admin',
      officeIds: [],
    },
    {
      id: 'u-owner',
      name: 'Amra Kovačević',
      email: 'amra.kovacevic@demo.ba',
      role: 'office_owner',
      officeIds: ['o1', 'o2'],
      employeeId: 'e1',
    },
    {
      id: 'u-senior',
      name: 'Senad Mujić',
      email: 'senad.mujic@demo.ba',
      role: 'senior_accountant',
      officeIds: ['o1'],
      employeeId: 'e2',
    },
    {
      id: 'u-acc',
      name: 'Lejla Hadžić',
      email: 'lejla.hadzic@demo.ba',
      role: 'accountant',
      officeIds: ['o1'],
      employeeId: 'e3',
    },
    {
      id: 'u-assist',
      name: 'Ena Bajrić',
      email: 'ena.bajric@demo.ba',
      role: 'assistant',
      officeIds: ['o1'],
      employeeId: 'e6',
    },
    {
      id: 'u-client',
      name: 'Emir Delić',
      email: 'emir@unatrade.demo',
      role: 'client_owner',
      officeIds: [],
      clientId: 'c01',
    },
    {
      id: 'u-client-emp',
      name: 'Selma Delić',
      email: 'selma@unatrade.demo',
      role: 'client_employee',
      officeIds: [],
      clientId: 'c01',
    },
  ];
  // Una Trade's assigned accountant is Lejla so the portal workflow lands on a demo user.
  clients[0].accountantId = 'e3';

  // ---------- Partners ----------
  const customerPool = [
    'Konzum BiH d.o.o.',
    'Bingo d.o.o.',
    'Robot Centar d.o.o.',
    'Općina Bihać',
    'JU Kantonalna bolnica Bihać',
    'Hifa Oil d.o.o.',
    'Mercator BH d.o.o.',
    'Amko Komerc d.o.o.',
    'BH Telecom d.d.',
    'Elektroprivreda BiH d.d.',
    'Comtrade BH d.o.o.',
    'Alpen Holz GmbH',
    'Krajinaputevi d.d.',
    'Hotel Park Bihać',
    'Ćevabdžinica Zeljo 2',
  ];
  const supplierPool = [
    'Hifa Petrol d.o.o.',
    'Elektroprivreda BiH d.d.',
    'BH Telecom d.d.',
    'Bosnalijek d.d.',
    'Interšped d.o.o.',
    'Tehnoplast d.o.o.',
    'Unis Tok d.o.o.',
    'Euro-Benz d.o.o.',
    'Grafotisak d.o.o.',
    'Kemis d.o.o.',
    'Uniqa osiguranje d.d.',
    'Domod d.o.o.',
    'Lukavac Cement d.o.o.',
    'Agrocentar Bihać',
  ];
  const partners: Partner[] = [];
  for (const c of activeClients) {
    const custs = new Set<string>();
    while (custs.size < 3) custs.add(pick(customerPool));
    const sups = new Set<string>();
    while (sups.size < 3) sups.add(pick(supplierPool));
    for (const name of custs)
      partners.push({
        id: nid('p'),
        clientId: c.id,
        name,
        kind: 'customer',
        jib: '42' + digits(11),
        city: pick(['Bihać', 'Sarajevo', 'Cazin', 'Tuzla', 'Mostar', 'Zenica']),
        email: 'racuni@partner.demo',
      });
    for (const name of sups)
      partners.push({
        id: nid('p'),
        clientId: c.id,
        name,
        kind: 'supplier',
        jib: '42' + digits(11),
        city: pick(['Sarajevo', 'Bihać', 'Zenica', 'Tuzla', 'Mostar']),
        email: 'fakture@partner.demo',
      });
  }

  // ---------- Invoices + journal entries + bank ----------
  const catalog: Record<Industry, [string, number, number][]> = {
    trade: [
      ['Prehrambeni proizvodi – paleta', 800, 2400],
      ['Kućna hemija – asortiman', 300, 1200],
      ['Pića – veleprodaja', 500, 1800],
    ],
    construction: [
      ['Građevinski radovi – situacija', 8000, 45000],
      ['Zemljani radovi', 2500, 9000],
      ['Najam mehanizacije', 900, 3500],
    ],
    food: [
      ['Pekarski proizvodi', 200, 900],
      ['Mliječni proizvodi', 400, 2200],
      ['Suhomesnati proizvodi', 600, 2600],
    ],
    energy: [
      ['Ugradnja solarne elektrane', 6000, 28000],
      ['Projektovanje FN sistema', 1200, 4000],
      ['Servis invertera', 250, 900],
    ],
    consulting: [
      ['Konsultantske usluge', 600, 3000],
      ['Izrada biznis plana', 800, 2500],
      ['Grafički dizajn', 300, 1500],
    ],
    it: [
      ['Razvoj softvera – sprint', 4000, 16000],
      ['Održavanje web aplikacije', 600, 2400],
      ['Licenca SaaS', 150, 900],
    ],
    agriculture: [
      ['Jabuke – kl. I', 700, 4200],
      ['Sjemenski krompir', 500, 2800],
      ['Usluga oranja', 200, 900],
    ],
    wood: [
      ['Rezana građa – bukva', 2500, 12000],
      ['Peleti – tona', 900, 4800],
      ['Namještaj po mjeri', 1200, 6000],
    ],
    transport: [
      ['Prevoz robe – tura', 400, 1900],
      ['Međunarodni transport', 1500, 4800],
      ['Skladištenje', 300, 1200],
    ],
    healthcare: [
      ['Specijalistički pregledi', 300, 1600],
      ['Laboratorijske usluge', 200, 1100],
      ['Kozmetički tretmani', 80, 400],
    ],
    tourism: [
      ['Smještaj – noćenja', 600, 3800],
      ['Organizacija raftinga', 300, 1800],
      ['Konferencijska sala', 400, 1600],
    ],
    manufacturing: [
      ['Aluminijski profili', 1500, 9000],
      ['PVC stolarija', 1200, 7000],
      ['Rukotvorine – serija', 200, 1200],
    ],
  };
  const purchaseItems: [string, string, number, number][] = [
    ['Gorivo – dizel', '5120', 150, 900],
    ['Električna energija', '5120', 120, 800],
    ['Telekom i internet', '5530', 60, 220],
    ['Zakup poslovnog prostora', '5330', 400, 1500],
    ['Servis vozila', '5350', 150, 1100],
    ['Kancelarijski materijal', '5110', 50, 300],
    ['Transportne usluge', '5310', 200, 1200],
    ['Roba za dalju prodaju', '5010', 800, 5000],
  ];

  const invoices: Invoice[] = [];
  const journalEntries: JournalEntry[] = [];
  const bankAccounts: BankAccount[] = [];
  const bankTransactions: BankTransaction[] = [];
  const documents: DocumentFile[] = [];
  const banks = [
    'UniCredit Bank d.d.',
    'Raiffeisen Bank d.d. BiH',
    'NLB Banka d.d.',
    'ProCredit Bank d.d.',
    'Sparkasse Bank d.d.',
    'Intesa Sanpaolo Banka d.d.',
    'ASA Banka d.d.',
    'BBI Banka d.d.',
  ];
  const bankConnector: Record<string, string> = {
    'UniCredit Bank d.d.': 'unicredit',
    'Raiffeisen Bank d.d. BiH': 'raiffeisen',
    'NLB Banka d.d.': 'nlb',
    'ProCredit Bank d.d.': 'procredit',
    'Sparkasse Bank d.d.': 'sparkasse',
  };
  const jeCounter: Record<string, number> = {};
  const jeNumber = (clientId: string, date: string) => {
    jeCounter[clientId] = (jeCounter[clientId] ?? 0) + 1;
    return `NK-${date.slice(0, 4)}-${String(jeCounter[clientId]).padStart(4, '0')}`;
  };
  const postedJE = (
    clientId: string,
    date: string,
    description: string,
    source: JournalEntry['source'],
    lines: JournalEntry['lines'],
    by = 'e2',
  ): JournalEntry => {
    const je: JournalEntry = {
      id: nid('je'),
      clientId,
      number: jeNumber(clientId, date),
      date,
      description,
      source,
      status: 'posted',
      lines,
      createdBy: by,
      createdAt: ts(date, 10),
      postedAt: ts(date, 11),
    };
    journalEntries.push(je);
    return je;
  };

  const months = lastMonths(6, T);
  let docN = 0;

  for (const c of activeClients) {
    const acc = c.accountantId;
    // Bank accounts
    const bank = pick(banks);
    const ba: BankAccount = {
      id: nid('ba'),
      clientId: c.id,
      bank,
      iban: `BA39 ${digits(4)} ${digits(4)} ${digits(4)} ${digits(4)}`,
      currency: 'BAM',
      openingBalance: toCents(int(8, 140) * 1000),
      connectorId: bankConnector[bank],
    };
    bankAccounts.push(ba);
    if (c.size !== 'micro' && rand() > 0.5) {
      bankAccounts.push({
        id: nid('ba'),
        clientId: c.id,
        bank: pick(banks),
        iban: `BA39 ${digits(4)} ${digits(4)} ${digits(4)} ${digits(4)}`,
        currency: 'EUR',
        openingBalance: toCents(int(2, 30) * 1000),
      });
    }
    // Opening entry
    postedJE(c.id, months[0] + '-01', 'Početno stanje', { type: 'opening' }, [
      {
        accountCode: '2410',
        debit: ba.openingBalance,
        credit: 0,
        description: 'Početno stanje banke',
      },
      { accountCode: '3000', debit: 0, credit: ba.openingBalance, description: 'Osnovni kapital' },
    ]);

    const custs = partners.filter((p) => p.clientId === c.id && p.kind === 'customer');
    const sups = partners.filter((p) => p.clientId === c.id && p.kind === 'supplier');
    const vatRate = c.vatNumber ? 17 : 0;
    // sales volume grows with headcount so payroll-heavy clients still look profitable
    const scale = (c.size === 'medium' ? 2.2 : c.size === 'micro' ? 0.4 : 1) * Math.min(3, Math.max(1, c.employeesCount / 4));
    const salesCount = c.officeId === 'o1' ? 4 : 2;
    const purchaseCount = c.officeId === 'o1' ? 2 : 1;
    let sn = 0;
    let pn = 0;

    const makeInvoice = (kind: 'sales' | 'purchase', issueDate: string) => {
      const lines: InvoiceLine[] = [];
      let expenseAccount = '5390';
      const nLines = int(1, 3);
      for (let i = 0; i < nLines; i++) {
        if (kind === 'sales') {
          const [desc, min, max] = pick(catalog[c.industry]);
          lines.push({
            description: desc,
            quantity: int(1, 4),
            unitPrice: toCents(Math.round(int(min, max) * scale)),
            vatRate,
            discountPct: rand() > 0.8 ? 5 : 0,
          });
        } else {
          const [desc, account, min, max] = pick(purchaseItems);
          expenseAccount = account;
          lines.push({
            description: desc,
            quantity: 1,
            unitPrice: toCents(Math.round(int(min, max) * Math.min(scale, 1) * 0.6)),
            vatRate: 17,
            discountPct: 0,
          });
        }
      }
      const dueDate = addDays(issueDate, kind === 'sales' ? 30 : 15);
      const year = issueDate.slice(0, 4);
      const number =
        kind === 'sales'
          ? `${String(++sn).padStart(3, '0')}-${c.id.toUpperCase()}/${year}`
          : `UF-${String(++pn).padStart(4, '0')}/${year}`;
      const totals = invoiceTotals(lines);
      const age = Date.parse(T) - Date.parse(issueDate);
      const daysOld = age / 86_400_000;
      let status: Invoice['status'];
      let paidAmount = 0;
      const r = rand();
      if (daysOld > 45) {
        status = r > 0.12 ? 'paid' : 'overdue';
      } else if (daysOld > 30) {
        status = r > 0.5 ? 'paid' : r > 0.25 ? 'partially_paid' : 'overdue';
      } else {
        status = r > 0.75 ? 'paid' : 'issued';
      }
      if (status === 'paid') paidAmount = totals.gross;
      if (status === 'partially_paid') paidAmount = Math.round(totals.gross / 2);
      const partner = kind === 'sales' ? pick(custs) : pick(sups);
      const inv: Invoice = {
        id: nid('inv'),
        clientId: c.id,
        kind,
        number,
        partnerId: partner.id,
        issueDate,
        dueDate,
        currency: 'BAM',
        lines,
        status,
        paidAmount,
        note: '',
      };

      // Journal entry for the invoice
      const vatLines = totals.vat
        ? [
            {
              accountCode: kind === 'sales' ? '4700' : '2700',
              debit: kind === 'sales' ? 0 : totals.vat,
              credit: kind === 'sales' ? totals.vat : 0,
              description: 'PDV',
            },
          ]
        : [];
      const je =
        kind === 'sales'
          ? postedJE(
              c.id,
              issueDate,
              `Izlazna faktura ${number} – ${partner.name}`,
              { type: 'invoice', id: inv.id },
              [
                { accountCode: '2010', debit: totals.gross, credit: 0, description: partner.name },
                {
                  accountCode: c.industry === 'trade' ? '6010' : '6110',
                  debit: 0,
                  credit: totals.net,
                  description: 'Prihod',
                },
                ...vatLines,
              ],
              acc,
            )
          : postedJE(
              c.id,
              issueDate,
              `Ulazna faktura ${number} – ${partner.name}`,
              { type: 'invoice', id: inv.id },
              [
                {
                  accountCode: expenseAccount,
                  debit: totals.net,
                  credit: 0,
                  description: lines[0].description,
                },
                ...vatLines,
                { accountCode: '4320', debit: 0, credit: totals.gross, description: partner.name },
              ],
              acc,
            );
      inv.journalEntryId = je.id;

      // Source document for purchase invoices (with OCR already approved)
      if (kind === 'purchase') {
        docN++;
        const doc: DocumentFile = {
          id: nid('doc'),
          officeId: c.officeId,
          clientId: c.id,
          name: `${partner.name.split(' ')[0]}_${number.replace('/', '-')}.pdf`,
          category: 'purchase_invoice',
          mime: 'application/pdf',
          sizeKb: int(80, 480),
          uploadedAt: ts(addDays(issueDate, 1), 10, int(0, 59)),
          uploadedBy: c.contactPerson,
          source: pick(['portal', 'email', 'office'] as const),
          status: 'approved',
          tags: [expenseAccount],
          access: 'shared_with_client',
          versions: [
            {
              version: 1,
              at: ts(addDays(issueDate, 1), 10),
              by: c.contactPerson,
              note: 'Original',
              sizeKb: 200,
            },
          ],
          ocr: {
            supplier: partner.name,
            supplierJib: partner.jib,
            invoiceNumber: number,
            issueDate,
            dueDate,
            taxBase: totals.net,
            vat: totals.vat,
            total: totals.gross,
            currency: 'BAM',
            suggestedAccountCode: expenseAccount,
            confidence: 0.9 + rand() * 0.09,
            fieldConfidence: {},
          },
          journalEntryId: je.id,
        };
        documents.push(doc);
        inv.documentId = doc.id;
      }

      // Payments
      if (paidAmount > 0) {
        const payDate = addDays(issueDate, int(5, 28)) > T ? T : addDays(issueDate, int(5, 28));
        const amount = kind === 'sales' ? paidAmount : -paidAmount;
        const pje = postedJE(
          c.id,
          payDate,
          `${kind === 'sales' ? 'Naplata' : 'Plaćanje'} ${number}`,
          { type: 'bank' },
          kind === 'sales'
            ? [
                { accountCode: '2410', debit: paidAmount, credit: 0, description: partner.name },
                { accountCode: '2010', debit: 0, credit: paidAmount, description: number },
              ]
            : [
                { accountCode: '4320', debit: paidAmount, credit: 0, description: number },
                { accountCode: '2410', debit: 0, credit: paidAmount, description: partner.name },
              ],
          acc,
        );
        bankTransactions.push({
          id: nid('bt'),
          bankAccountId: ba.id,
          clientId: c.id,
          date: payDate,
          description: `${kind === 'sales' ? 'Uplata po fakturi' : 'Plaćanje fakture'} ${number}`,
          counterparty: partner.name,
          reference: number,
          amount,
          status: 'matched',
          matchedInvoiceId: inv.id,
          journalEntryId: pje.id,
          statementId: `IZ-${payDate.slice(0, 7)}`,
        });
      }
      invoices.push(inv);
      return inv;
    };

    for (let i = 0; i < salesCount; i++) makeInvoice('sales', addDays(T, -int(2, 170)));
    for (let i = 0; i < purchaseCount; i++) makeInvoice('purchase', addDays(T, -int(3, 150)));

    // Unmatched inflow equal to an open sales invoice (reconciliation suggestion), and a bank fee.
    const open = invoices.find(
      (i) =>
        i.clientId === c.id &&
        i.kind === 'sales' &&
        (i.status === 'issued' || i.status === 'overdue'),
    );
    if (open && rand() > 0.3) {
      const gross = invoiceTotals(open.lines).gross;
      bankTransactions.push({
        id: nid('bt'),
        bankAccountId: ba.id,
        clientId: c.id,
        date: addDays(T, -int(0, 4)),
        description: `Uplata ${open.number}`,
        counterparty: partners.find((p) => p.id === open.partnerId)!.name,
        reference: open.number,
        amount: gross,
        status: 'unmatched',
        statementId: `IZ-${T.slice(0, 7)}`,
      });
    }
    bankTransactions.push({
      id: nid('bt'),
      bankAccountId: ba.id,
      clientId: c.id,
      date: addDays(T, -int(1, 9)),
      description: 'Naknada za vođenje računa',
      counterparty: bank,
      reference: 'NAKNADA',
      amount: -toCents(int(8, 25)),
      status: 'unmatched',
      statementId: `IZ-${T.slice(0, 7)}`,
    });
  }

  // ---------- Client employees + payroll ----------
  const firstNames = [
    'Adis',
    'Amel',
    'Belma',
    'Dženan',
    'Edina',
    'Elma',
    'Emina',
    'Faruk',
    'Hana',
    'Irfan',
    'Jasna',
    'Kemal',
    'Lana',
    'Mirza',
    'Nejra',
    'Omer',
    'Selma',
    'Tarik',
    'Vedad',
    'Zerina',
    'Almir',
    'Mubera',
  ];
  const lastNames = [
    'Hasanović',
    'Begić',
    'Delić',
    'Mešić',
    'Halilović',
    'Ibrić',
    'Kadić',
    'Mujagić',
    'Omerović',
    'Rekić',
    'Šabić',
    'Velić',
    'Zukić',
    'Jusić',
    'Čaušević',
  ];
  const positions = [
    'Komercijalista',
    'Skladištar',
    'Vozač',
    'Administrator',
    'Tehničar',
    'Prodavač',
    'Šef smjene',
    'Knjigovođa',
    'Programer',
    'Konobar',
  ];
  const clientEmployees: ClientEmployee[] = [];
  const payrollRuns: PayrollRun[] = [];
  const absences: Absence[] = [];
  const payrollClients = activeClients
    .filter((c) => c.officeId === 'o1' && c.services.includes('payroll'))
    .slice(0, 8);
  if (!payrollClients.some((c) => c.id === 'c01')) payrollClients.unshift(clients[0]);
  for (const c of payrollClients) {
    const n = Math.min(c.employeesCount, int(3, 6));
    for (let i = 0; i < n; i++) {
      clientEmployees.push({
        id: nid('ce'),
        clientId: c.id,
        name: `${pick(firstNames)} ${pick(lastNames)}`,
        position: pick(positions),
        grossSalary: toCents(int(1400, 3600)),
        startDate: addMonths(T, -int(3, 80)),
        active: true,
      });
    }
    const emps = clientEmployees.filter((e) => e.clientId === c.id);
    lastMonths(4, addMonths(T, -1)).forEach((period, idx, arr) => {
      const lines = emps.map((e) => calculatePayroll(e.id, e.grossSalary));
      const last = idx === arr.length - 1;
      const run: PayrollRun = {
        id: nid('pr'),
        clientId: c.id,
        period,
        status: last ? 'calculated' : 'paid',
        lines,
        createdAt: ts(addMonths(period + '-05', 1)),
      };
      payrollRuns.push(run);
      if (!last) {
        const gross = lines.reduce((s, l) => s + l.gross, 0);
        const net = lines.reduce((s, l) => s + l.net, 0);
        const tax = lines.reduce((s, l) => s + l.incomeTax, 0);
        const contrib = gross - net - tax;
        const employer = lines.reduce((s, l) => s + l.employerContributions, 0);
        postedJE(
          c.id,
          addMonths(period + '-28', 0),
          `Obračun plata ${period}`,
          { type: 'payroll', id: run.id },
          [
            { accountCode: '5200', debit: gross, credit: 0, description: 'Bruto plate' },
            {
              accountCode: '5210',
              debit: employer,
              credit: 0,
              description: 'Doprinosi poslodavca',
            },
            { accountCode: '4500', debit: 0, credit: net, description: 'Neto plate' },
            { accountCode: '4510', debit: 0, credit: tax, description: 'Porez na dohodak' },
            { accountCode: '4520', debit: 0, credit: contrib + employer, description: 'Doprinosi' },
          ],
          'e5',
        );
      }
    });
    const e0 = emps[0];
    if (e0)
      absences.push({
        id: nid('ab'),
        employeeId: e0.id,
        clientId: c.id,
        type: pick(['vacation', 'sick'] as const),
        from: addDays(T, int(-10, 10)),
        to: addDays(T, int(11, 20)),
        status: pick(['approved', 'requested'] as const),
      });
  }

  // ---------- Cash register (every entry is booked against 2430) ----------
  const cashEntries: CashEntry[] = [];
  for (const cid of ['c11', 'c13', 'c10']) {
    const client = clients.find((c) => c.id === cid)!;
    const rows = Array.from({ length: 6 }, () => {
      const isIn = rand() > 0.35;
      return {
        date: addDays(T, -int(0, 40)),
        isIn,
        description: isIn ? 'Dnevni pazar' : pick(['Kupovina sitnog inventara', 'Uplata pazara na račun', 'Akontacija putnih troškova']),
        // payouts stay smaller than takings so the register never goes negative
        amount: isIn ? toCents(int(400, 1600)) : -toCents(int(80, 350)),
      };
    }).sort((a, b) => a.date.localeCompare(b.date));
    rows.forEach((r, i) => {
      const number = `BL-${String(i + 1).padStart(3, '0')}`;
      cashEntries.push({ id: nid('ca'), clientId: cid, date: r.date, number, description: r.description, amount: r.amount });
      const abs = Math.abs(r.amount);
      let lines: JournalEntry['lines'];
      if (r.isIn) {
        const { net, vat } = client.vatNumber ? splitGross(abs, 17) : { net: abs, vat: 0 };
        lines = [
          { accountCode: '2430', debit: abs, credit: 0, description: number },
          { accountCode: client.industry === 'trade' ? '6010' : '6110', debit: 0, credit: net, description: r.description },
          ...(vat ? [{ accountCode: '4700', debit: 0, credit: vat, description: 'PDV' }] : []),
        ];
      } else {
        const counter = r.description.startsWith('Uplata pazara') ? '2410' : '5390';
        lines = [
          { accountCode: counter, debit: abs, credit: 0, description: r.description },
          { accountCode: '2430', debit: 0, credit: abs, description: number },
        ];
      }
      const je = postedJE(cid, r.date, `Blagajna ${number} – ${r.description}`, { type: 'manual' }, lines, client.accountantId);
      if (!r.isIn && r.description.startsWith('Uplata pazara')) {
        // the deposit also appears on the bank statement, already booked by this entry
        const ba = bankAccounts.find((b) => b.clientId === cid && b.currency === 'BAM')!;
        bankTransactions.push({ id: nid('bt'), bankAccountId: ba.id, clientId: cid, date: r.date, description: 'Polog pazara', counterparty: client.name, reference: number, amount: abs, status: 'matched', journalEntryId: je.id, statementId: `IZ-${r.date.slice(0, 7)}` });
      }
    });
  }
  // ---------- Other documents ----------
  const docFor = (
    c: Client,
    name: string,
    category: DocumentFile['category'],
    status: DocumentFile['status'],
    daysAgo: number,
    source: DocumentFile['source'] = 'office',
  ): DocumentFile => {
    const at = ts(addDays(T, -daysAgo), int(8, 16), int(0, 59));
    return {
      id: nid('doc'),
      officeId: c.officeId,
      clientId: c.id,
      name,
      category,
      mime: name.endsWith('.xlsx')
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : name.endsWith('.jpg')
          ? 'image/jpeg'
          : 'application/pdf',
      sizeKb: int(60, 900),
      uploadedAt: at,
      uploadedBy: source === 'portal' ? c.contactPerson : 'Ena Bajrić',
      source,
      status,
      tags: [],
      versions: [{ version: 1, at, by: 'Ena Bajrić', note: 'Original', sizeKb: 300 }],
      access: category === 'payroll' ? 'restricted' : 'shared_with_client',
    };
  };
  const o1Clients = activeClients.filter((c) => c.officeId === 'o1');
  for (const c of o1Clients.slice(0, 12)) {
    documents.push(
      docFor(
        c,
        `Izvod_${months[4]}_${c.name.split(' ')[0]}.pdf`,
        'bank_statement',
        'approved',
        int(20, 40),
      ),
    );
    if (rand() > 0.5)
      documents.push(
        docFor(
          c,
          `Ugovor_o_racunovodstvenim_uslugama_${c.id}.pdf`,
          'contract',
          'approved',
          int(60, 400),
        ),
      );
  }
  documents.push(
    docFor(clients[0], 'Rjesenje_o_registraciji_Una_Trade.pdf', 'registration', 'approved', 700),
  );
  documents.push(docFor(clients[2], 'Platna_lista_Krajina_Foods.xlsx', 'payroll', 'approved', 12));
  documents.push(
    docFor(
      clients[3],
      'Prijava_energetska_efikasnost_draft.pdf',
      'grant_application',
      'uploaded',
      3,
    ),
  );
  documents.push(docFor(clients[5], 'PDV_prijava_potvrda.pdf', 'tax', 'approved', 15));
  // Pending OCR review queue (scenario fodder)
  const pending: [Client, string, string, number, string][] = [
    [clients[0], 'Hifa_Petrol_racun_8841.jpg', 'Hifa Petrol d.o.o.', 41260, '5120'],
    [clients[1], 'Lukavac_Cement_UF-2291.pdf', 'Lukavac Cement d.o.o.', 1284700, '5110'],
    [clients[2], 'Kemis_faktura_0442.pdf', 'Kemis d.o.o.', 93600, '5390'],
    [clients[5], 'BH_Telecom_racun.pdf', 'BH Telecom d.d.', 18720, '5530'],
  ];
  pending.forEach(([c, name, supplier, gross, account], i) => {
    const d = docFor(c, name, 'purchase_invoice', 'review', i, i % 2 ? 'portal' : 'email');
    const net = Math.round((gross * 100) / 117);
    d.ocr = {
      supplier,
      supplierJib: '42' + digits(11),
      invoiceNumber: `${int(1000, 9999)}/${T.slice(0, 4)}`,
      issueDate: addDays(T, -i - 2),
      dueDate: addDays(T, 15 - i),
      taxBase: net,
      vat: gross - net,
      total: gross,
      currency: 'BAM',
      suggestedAccountCode: account,
      confidence: [0.94, 0.88, 0.71, 0.97][i],
      fieldConfidence: {
        supplier: 0.98,
        invoiceNumber: 0.9,
        issueDate: 0.95,
        total: 0.97,
        vat: [0.9, 0.86, 0.62, 0.96][i],
      },
    };
    documents.push(d);
  });
  documents.push(
    docFor(clients[4], 'Ponuda_konsultantske_usluge.pdf', 'other', 'uploaded', 1, 'portal'),
  );
  documents.push(
    docFor(
      clients[6],
      'Izvod_UniCredit_sedmicni.pdf',
      'bank_statement',
      'uploaded',
      0,
      'integration',
    ),
  );

  // ---------- Tasks ----------
  const tasks: Task[] = [];
  const taskTemplates: [string, string, Task['priority']][] = [
    ['Knjiženje ulaznih faktura', 'Proknjižiti sve ulazne fakture za tekući mjesec.', 'medium'],
    ['Priprema PDV prijave', 'Pripremiti i provjeriti PDV prijavu za prethodni mjesec.', 'high'],
    ['Obračun plata', 'Obračunati plate i pripremiti MIP-1023.', 'high'],
    ['Usaglašavanje IOS-a sa kupcima', 'Poslati izvode otvorenih stavki ključnim kupcima.', 'low'],
    ['Bankovno usaglašavanje', 'Upariti izvode sa otvorenim fakturama.', 'medium'],
    ['Godišnji popis imovine', 'Koordinirati popis stalnih sredstava sa klijentom.', 'medium'],
    ['Priprema za porez na dobit', 'Prikupiti podatke za poreski bilans.', 'high'],
    ['Provjera blagajničkog dnevnika', 'Provjeriti blagajničke izvještaje i priloge.', 'low'],
    ['Prijava novog radnika', 'Prijaviti novog radnika u JS3100 i ugovor.', 'urgent'],
    ['Analiza troškova za klijenta', 'Pripremiti kratku analizu troškova za sastanak.', 'low'],
    ['Priprema dokumentacije za poticaj', 'Prikupiti dokumente za javni poziv.', 'medium'],
  ];
  const statuses: TaskStatus[] = ['new', 'in_progress', 'waiting_client', 'review', 'done'];
  for (let i = 0; i < 28; i++) {
    const c =
      i < 22
        ? o1Clients[i % o1Clients.length]
        : pick(activeClients.filter((x) => x.officeId !== 'o1'));
    const [title, description, priority] = taskTemplates[i % taskTemplates.length];
    const status = statuses[i % 5];
    const due = status === 'done' ? addDays(T, -int(1, 20)) : addDays(T, int(-6, 18));
    const created = addDays(due, -int(5, 15));
    const assignee = c.officeId === 'o1' ? (i % 4 === 0 ? 'e3' : c.accountantId) : c.accountantId;
    const assigneeName = employees.find((e) => e.id === assignee)!.name;
    tasks.push({
      id: nid('t'),
      officeId: c.officeId,
      clientId: c.id,
      title,
      description,
      assigneeId: assignee,
      priority,
      dueDate: due,
      status,
      checklist: [
        { id: nid('ck'), label: 'Prikupiti dokumentaciju', done: status !== 'new' },
        {
          id: nid('ck'),
          label: 'Obraditi i proknjižiti',
          done: status === 'review' || status === 'done',
        },
        { id: nid('ck'), label: 'Kontrola i potvrda', done: status === 'done' },
      ],
      comments:
        i % 3 === 0
          ? [
              {
                id: nid('cm'),
                author: 'Senad Mujić',
                body: 'Molim provjeriti iznos PDV-a prije slanja.',
                at: ts(addDays(created, 2), 11),
              },
            ]
          : [],
      documentIds: [],
      history: [
        { at: ts(created, 9), actor: 'Amra Kovačević', key: 'created' },
        ...(status !== 'new'
          ? [
              {
                at: ts(addDays(created, 1), 10),
                actor: assigneeName,
                key: 'statusChanged',
                params: { status },
              },
            ]
          : []),
      ],
      createdAt: ts(created, 9),
      source: i % 6 === 0 ? 'automation' : 'manual',
    });
  }

  // Open document request for Krajina Foods
  const reqTask: Task = {
    id: nid('t'),
    officeId: 'o1',
    clientId: 'c03',
    title: 'Nedostaje izvod banke za prethodni mjesec',
    description: 'Klijent treba dostaviti izvod iz banke.',
    assigneeId: clients[2].accountantId,
    priority: 'high',
    dueDate: addDays(T, 3),
    status: 'waiting_client',
    checklist: [],
    comments: [],
    documentIds: [],
    history: [{ at: ts(addDays(T, -2), 9), actor: 'Ena Bajrić', key: 'requestSent' }],
    createdAt: ts(addDays(T, -2), 9),
    source: 'request',
  };
  tasks.push(reqTask);
  const documentRequests: DocumentRequest[] = [
    {
      id: nid('rq'),
      clientId: 'c03',
      taskId: reqTask.id,
      title: 'Izvod banke – prethodni mjesec',
      category: 'bank_statement',
      requestedAt: reqTask.createdAt,
      dueDate: reqTask.dueDate,
      requestedById: 'e6',
      status: 'open',
    },
  ];

  const automations: AutomationRule[] = [
    {
      id: 'au1',
      officeId: 'o1',
      name: 'Nova ulazna faktura → zadatak računovođi',
      enabled: true,
      trigger: 'document_uploaded',
      conditions: [{ field: 'category', op: 'eq', value: 'purchase_invoice' }],
      actions: [
        { type: 'categorize', value: 'purchase_invoice' },
        { type: 'create_task', value: 'Pregled i knjiženje fakture' },
        { type: 'notify', value: 'assigned_accountant' },
      ],
      runs: 148,
    },
    {
      id: 'au2',
      officeId: 'o1',
      name: 'Rok za PDV za 5 dana → podsjetnik',
      enabled: true,
      trigger: 'deadline_approaching',
      conditions: [{ field: 'daysLeft', op: 'lt', value: '5' }],
      actions: [
        { type: 'notify', value: 'responsible' },
        { type: 'email_client', value: 'reminder_documents' },
      ],
      runs: 36,
    },
    {
      id: 'au3',
      officeId: 'o1',
      name: 'Faktura kasni 15 dana → obavijest klijentu',
      enabled: false,
      trigger: 'invoice_overdue',
      conditions: [{ field: 'daysOverdue', op: 'gt', value: '15' }],
      actions: [{ type: 'email_client', value: 'overdue_notice' }],
      runs: 9,
    },
    {
      id: 'au4',
      officeId: 'o1',
      name: 'Novi poticaj > 80% podudaranja → zadatak',
      enabled: true,
      trigger: 'grant_matched',
      conditions: [{ field: 'match', op: 'gt', value: '80' }],
      actions: [{ type: 'create_task', value: 'Kontaktirati klijenta o poticaju' }],
      runs: 12,
    },
  ];

  // ---------- Time entries ----------
  const timeEntries: TimeEntry[] = [];
  for (const c of activeClients) {
    for (const m of months) {
      const k = c.size === 'medium' ? 3 : c.size === 'micro' ? 1 : 2;
      for (let i = 0; i < k; i++) {
        timeEntries.push({
          id: nid('te'),
          employeeId: c.accountantId,
          clientId: c.id,
          date: `${m}-${String(int(1, 27)).padStart(2, '0')}`,
          hours: int(2, 9) + (c.size === 'medium' ? 4 : 0),
          service: pick(c.services),
        });
      }
    }
  }

  // ---------- Tax deadlines ----------
  const taxDeadlines: TaxDeadline[] = [];
  const thisMonth = T.slice(0, 7);
  for (const c of activeClients.filter((x) => x.status === 'active')) {
    for (const offset of [-1, 0, 1]) {
      const dueMonth = addMonths(thisMonth + '-01', offset);
      const period = addMonths(dueMonth, -1).slice(0, 7);
      const due = dueMonth.slice(0, 8) + '10';
      const status: TaxDeadline['status'] =
        due < T ? 'submitted' : offset === 0 && rand() > 0.5 ? 'in_progress' : 'pending';
      if (c.vatNumber)
        taxDeadlines.push({
          id: nid('td'),
          clientId: c.id,
          type: 'pdv_return',
          period,
          dueDate: due,
          responsibleId: c.accountantId,
          status,
        });
      if (c.services.includes('payroll'))
        taxDeadlines.push({
          id: nid('td'),
          clientId: c.id,
          type: 'mip_1023',
          period,
          dueDate: addDays(due, 5),
          responsibleId: c.accountantId,
          status: addDays(due, 5) < T ? 'submitted' : 'pending',
        });
    }
    const yearEnd: [ObligationType, string][] = [
      ['gip_1022', `${Number(T.slice(0, 4)) + (T.slice(5, 7) === '01' ? 0 : 1)}-01-31`],
      [
        'annual_statements',
        `${Number(T.slice(0, 4)) + (Number(T.slice(5, 7)) <= 2 ? 0 : 1)}-02-28`,
      ],
      ['cit_return', `${Number(T.slice(0, 4)) + (Number(T.slice(5, 7)) <= 3 ? 0 : 1)}-03-31`],
    ];
    for (const [type, due] of yearEnd) {
      if (type === 'gip_1022' && !c.services.includes('payroll')) continue;
      taxDeadlines.push({
        id: nid('td'),
        clientId: c.id,
        type,
        period: String(Number(due.slice(0, 4)) - 1),
        dueDate: due,
        responsibleId: c.accountantId,
        status: 'pending',
      });
    }
  }

  // ---------- Fixed assets ----------
  const assetDefs: [string, string, FixedAsset['category'], number, number, number][] = [
    ['c02', 'Bager Caterpillar 320', 'equipment', 185000, 20, 30],
    ['c02', 'Kamion MAN TGS', 'vehicles', 142000, 20, 18],
    ['c01', 'Viljuškar Linde H25', 'equipment', 38000, 20, 26],
    ['c01', 'Dostavno vozilo VW Crafter', 'vehicles', 64000, 20, 14],
    ['c06', 'Serverska oprema Dell', 'it', 21500, 33.33, 20],
    ['c06', 'Laptopi (12 kom)', 'it', 26400, 33.33, 8],
    ['c08', 'CNC mašina za drvo', 'equipment', 96000, 14.3, 40],
    ['c13', 'Hotelski namještaj', 'furniture', 54000, 12.5, 50],
    ['c13', 'Poslovni objekat – hotel', 'buildings', 1250000, 2.5, 120],
    ['c14', 'Linija za savijanje profila', 'equipment', 210000, 14.3, 36],
    ['c03', 'Rashladna komora', 'equipment', 47000, 14.3, 22],
    ['c04', 'Softverska licenca PVsyst', 'intangible', 8600, 20, 10],
  ];
  const fixedAssets: FixedAsset[] = assetDefs.map(
    ([clientId, name, category, cost, rate, monthsAgo], i) => ({
      id: nid('fa'),
      clientId,
      inventoryNo: `OS-${String(i + 1).padStart(4, '0')}`,
      name,
      category,
      acquisitionDate: addMonths(T, -monthsAgo),
      cost: toCents(cost),
      depreciationRatePct: rate,
      status: 'active',
    }),
  );

  // ---------- Contracts & messages ----------
  const contracts: Contract[] = activeClients.map((c, i) => ({
    id: nid('ct'),
    clientId: c.id,
    number: `UG-${String(i + 1).padStart(3, '0')}/${c.createdAt.slice(0, 4)}`,
    title: 'Ugovor o pružanju računovodstvenih usluga',
    startDate: c.createdAt,
    endDate: null,
    monthlyFee: c.monthlyFee,
    services: c.services,
    status: c.status === 'onboarding' ? 'draft' : 'active',
  }));
  const messages: Message[] = [
    {
      id: nid('m'),
      clientId: 'c01',
      from: 'office',
      authorName: 'Lejla Hadžić',
      body: 'Poštovani, molimo dostavite ulazne fakture za ovaj mjesec do 5. u mjesecu.',
      at: ts(addDays(T, -6), 9, 12),
      read: true,
    },
    {
      id: nid('m'),
      clientId: 'c01',
      from: 'client',
      authorName: 'Emir Delić',
      body: 'Uredu, poslat ćemo ih kroz portal do petka.',
      at: ts(addDays(T, -6), 10, 3),
      read: true,
    },
    {
      id: nid('m'),
      clientId: 'c01',
      from: 'office',
      authorName: 'Lejla Hadžić',
      body: 'Pronašli smo poticaj USK za mala preduzeća koji vam odgovara – pogledajte MojPoticaj.',
      at: ts(addDays(T, -1), 14, 30),
      read: false,
    },
    {
      id: nid('m'),
      clientId: 'c03',
      from: 'client',
      authorName: 'Azra Mušić',
      body: 'Da li možete provjeriti obračun plata za novu radnicu?',
      at: ts(addDays(T, -2), 8, 45),
      read: false,
    },
    {
      id: nid('m'),
      clientId: 'c06',
      from: 'client',
      authorName: 'Dino Ćehić',
      body: 'Treba nam izvještaj o prihodima po kvartalima za banku.',
      at: ts(addDays(T, -3), 15, 20),
      read: true,
    },
  ];

  // ---------- Grants & applications ----------
  const grants = GRANT_DEFS.map(({ publishedOffset, deadlineOffset, ...g }) => ({
    ...g,
    publishedAt: addDays(T, publishedOffset),
    deadline: addDays(T, deadlineOffset),
  }));
  const appDefs: [string, string, GrantApplication['status'], string, number][] = [
    ['g03', 'c01', 'preparing', 'e3', 1500000],
    ['g06', 'c04', 'eligibility', 'e2', 4500000],
    ['g09', 'c08', 'submitted', 'e7', 7000000],
    ['g04', 'c03', 'interested', 'e3', 1000000],
    ['g02', 'c14', 'approved', 'e2', 2400000],
    ['g11', 'c13', 'rejected', 'e4', 1800000],
  ];
  const grantApplications: GrantApplication[] = appDefs.map(
    ([grantId, clientId, status, assigneeId, amount], i) => ({
      id: nid('ga'),
      officeId: 'o1',
      grantId,
      clientId,
      status,
      assigneeId,
      amountRequested: amount,
      notes: '',
      updatedAt: ts(addDays(T, -i * 3 - 1), 12),
      clientNotified: i % 2 === 0,
      history: [
        { at: ts(addDays(T, -i * 3 - 10), 9), status: 'interested', actor: 'Amra Kovačević' },
        ...(status !== 'interested'
          ? [
              {
                at: ts(addDays(T, -i * 3 - 1), 12),
                status,
                actor: employees.find((e) => e.id === assigneeId)!.name,
              },
            ]
          : []),
      ],
    }),
  );

  // ---------- Integration connections (office o1) ----------
  const log = (
    daysAgo: number,
    level: 'info' | 'warning' | 'error',
    key: string,
    params?: Record<string, string>,
  ) => ({
    id: nid('lg'),
    at: ts(addDays(T, -daysAgo), int(6, 22), int(0, 59)),
    level,
    key,
    params,
  });
  const integrations: IntegrationConnection[] = [
    {
      connectorId: 'gmail',
      officeId: 'o1',
      status: 'connected',
      enabled: true,
      lastSyncAt: ts(T, 8, 15),
      lastSuccessAt: ts(T, 8, 15),
      settings: { account: 'ured@biro-una.demo', label: 'Fakture' },
      mappings: [{ source: 'attachment.pdf', target: 'documents.purchase_invoice' }],
      logs: [
        log(0, 'info', 'syncOk', { count: '6' }),
        log(1, 'info', 'syncOk', { count: '11' }),
        log(2, 'warning', 'skipped', { count: '2' }),
      ],
    },
    {
      connectorId: 'unicredit',
      officeId: 'o1',
      status: 'connected',
      enabled: true,
      lastSyncAt: ts(T, 6, 0),
      lastSuccessAt: ts(T, 6, 0),
      settings: { accounts: '4' },
      mappings: [{ source: 'transaction', target: 'banking.transactions' }],
      logs: [log(0, 'info', 'syncOk', { count: '23' }), log(1, 'info', 'syncOk', { count: '17' })],
    },
    {
      connectorId: 'google_drive',
      officeId: 'o1',
      status: 'connected',
      enabled: true,
      lastSyncAt: ts(addDays(T, -1), 22, 0),
      lastSuccessAt: ts(addDays(T, -1), 22, 0),
      settings: { folder: '/Arhiva klijenata' },
      mappings: [{ source: 'documents.*', target: 'drive:/Arhiva klijenata/{client}' }],
      logs: [log(1, 'info', 'backupOk', { count: '142' })],
    },
    {
      connectorId: 'raiffeisen',
      officeId: 'o1',
      status: 'error',
      enabled: true,
      lastSyncAt: ts(T, 6, 0),
      lastSuccessAt: ts(addDays(T, -3), 6, 0),
      settings: { accounts: '2' },
      mappings: [],
      logs: [
        log(0, 'error', 'authExpired'),
        log(1, 'error', 'authExpired'),
        log(3, 'info', 'syncOk', { count: '9' }),
      ],
    },
    {
      connectorId: 'pantheon',
      officeId: 'o1',
      status: 'requires_configuration',
      enabled: false,
      lastSyncAt: null,
      lastSuccessAt: null,
      settings: {},
      mappings: [],
      logs: [],
    },
    {
      connectorId: 'uino',
      officeId: 'o1',
      status: 'not_connected',
      enabled: false,
      lastSyncAt: null,
      lastSuccessAt: null,
      settings: {},
      mappings: [],
      logs: [],
    },
    {
      connectorId: 'azure_di',
      officeId: 'o1',
      status: 'connected',
      enabled: true,
      lastSyncAt: ts(T, 9, 40),
      lastSuccessAt: ts(T, 9, 40),
      settings: { region: 'westeurope', model: 'prebuilt-invoice' },
      mappings: [],
      logs: [log(0, 'info', 'ocrOk', { count: '14' })],
    },
  ];

  // ---------- Activity & notifications ----------
  const nameOf = (id: string) => clients.find((c) => c.id === id)!.name;
  const activities: Activity[] = [
    {
      id: nid('a'),
      officeId: 'o1',
      clientId: 'c01',
      type: 'document_uploaded',
      params: { client: nameOf('c01'), name: 'Hifa_Petrol_racun_8841.jpg' },
      at: ts(T, 9, 5),
      actor: 'Emir Delić',
    },
    {
      id: nid('a'),
      officeId: 'o1',
      clientId: 'c06',
      type: 'invoice_received',
      params: { client: nameOf('c06'), partner: 'BH Telecom d.d.' },
      at: ts(T, 8, 40),
      actor: 'Gmail',
    },
    {
      id: nid('a'),
      officeId: 'o1',
      clientId: 'c13',
      type: 'payment_received',
      params: { client: nameOf('c13'), amount: '4.680,00 KM' },
      at: ts(T, 8, 2),
      actor: 'UniCredit',
    },
    {
      id: nid('a'),
      officeId: 'o1',
      clientId: 'c01',
      type: 'grant_discovered',
      params: { client: nameOf('c01'), grant: 'Grant za mala preduzeća USK' },
      at: ts(addDays(T, -1), 16, 20),
      actor: 'MojPoticaj',
    },
    {
      id: nid('a'),
      officeId: 'o1',
      clientId: 'c02',
      type: 'task_completed',
      params: { client: nameOf('c02'), task: 'Obračun plata' },
      at: ts(addDays(T, -1), 14, 0),
      actor: 'Medina Kurtović',
    },
    {
      id: nid('a'),
      officeId: 'o1',
      clientId: 'c16',
      type: 'client_added',
      params: { client: nameOf('c16') },
      at: ts(addDays(T, -6), 11, 0),
      actor: 'Amra Kovačević',
    },
    {
      id: nid('a'),
      officeId: 'o1',
      clientId: 'c08',
      type: 'deadline_approaching',
      params: { client: nameOf('c08'), obligation: 'PDV' },
      at: ts(addDays(T, -1), 7, 0),
      actor: 'Sistem',
    },
    {
      id: nid('a'),
      officeId: 'o1',
      clientId: 'c14',
      type: 'invoice_issued',
      params: { client: nameOf('c14'), number: '004-C14' },
      at: ts(addDays(T, -2), 13, 10),
      actor: 'Haris Ramić',
    },
    {
      id: nid('a'),
      officeId: 'o1',
      clientId: 'c03',
      type: 'entry_posted',
      params: { client: nameOf('c03'), count: '12' },
      at: ts(addDays(T, -2), 10, 30),
      actor: 'Lejla Hadžić',
    },
    {
      id: nid('a'),
      officeId: 'o1',
      clientId: null,
      type: 'integration_synced',
      params: { name: 'UniCredit Bank', count: '23' },
      at: ts(T, 6, 0),
      actor: 'Sistem',
    },
    {
      id: nid('a'),
      officeId: 'o2',
      clientId: 'c20',
      type: 'document_uploaded',
      params: { client: nameOf('c20'), name: 'Izvod_ProCredit.pdf' },
      at: ts(T, 10, 0),
      actor: 'Suad Mujkić',
    },
    {
      id: nid('a'),
      officeId: 'o3',
      clientId: 'c24',
      type: 'invoice_received',
      params: { client: nameOf('c24'), partner: 'Hifa Petrol d.o.o.' },
      at: ts(T, 9, 0),
      actor: 'Gmail',
    },
  ];
  const notifications: AppNotification[] = [
    {
      id: nid('n'),
      officeId: 'o1',
      clientId: null,
      key: 'documentsAwaiting',
      params: { count: '4' },
      link: '/documents',
      at: ts(T, 9, 6),
      read: false,
    },
    {
      id: nid('n'),
      officeId: 'o1',
      clientId: null,
      key: 'integrationError',
      params: { name: 'Raiffeisen Bank' },
      link: '/integrations/raiffeisen',
      at: ts(T, 6, 1),
      read: false,
    },
    {
      id: nid('n'),
      officeId: 'o1',
      clientId: null,
      key: 'deadlineSoon',
      params: { obligation: 'PDV', days: '5' },
      link: '/tax/calendar',
      at: ts(addDays(T, -1), 7, 0),
      read: false,
    },
    {
      id: nid('n'),
      officeId: 'o1',
      clientId: null,
      key: 'grantMatched',
      params: { client: nameOf('c01'), match: '92' },
      link: '/grants',
      at: ts(addDays(T, -1), 16, 21),
      read: true,
    },
    {
      id: nid('n'),
      officeId: 'o1',
      clientId: null,
      key: 'taskAssigned',
      params: { task: 'Priprema PDV prijave' },
      link: '/tasks',
      at: ts(addDays(T, -2), 9, 0),
      read: true,
    },
    {
      id: nid('n'),
      officeId: 'o1',
      clientId: 'c01',
      key: 'portal.grantSuggested',
      params: { grant: 'Grant za mala preduzeća USK' },
      link: '/portal/grants',
      at: ts(addDays(T, -1), 14, 31),
      read: false,
    },
    {
      id: nid('n'),
      officeId: 'o1',
      clientId: 'c01',
      key: 'portal.reportShared',
      params: { report: 'Bruto bilans' },
      link: '/portal/reports',
      at: ts(addDays(T, -4), 12, 0),
      read: true,
    },
    {
      id: nid('n'),
      officeId: 'o1',
      clientId: 'c03',
      key: 'portal.documentRequested',
      params: { title: 'Izvod banke – prethodni mjesec' },
      link: '/portal/requests',
      at: ts(addDays(T, -2), 9, 0),
      read: false,
    },
    {
      id: nid('n'),
      officeId: 'o2',
      clientId: null,
      key: 'trialEnding',
      params: { days: '9' },
      link: '/settings/subscription',
      at: ts(T, 8, 0),
      read: false,
    },
  ];

  return {
    version: DEMO_STATE_VERSION,
    seededAt: now.toISOString(),
    offices,
    users,
    employees,
    clients,
    contracts,
    messages,
    partners,
    clientEmployees,
    invoices,
    taxRules: TAX_RULES,
    accounts: ACCOUNTS,
    journalEntries,
    bankAccounts,
    bankTransactions,
    cashEntries,
    documents,
    documentRequests,
    tasks,
    automations,
    timeEntries,
    taxDeadlines,
    payrollRuns,
    absences,
    fixedAssets,
    grants,
    grantApplications,
    integrations,
    activities,
    notifications,
    audit: [],
  };
}

/** Used by tests: every journal entry must balance. */
export function unbalancedEntries(state: DemoState): JournalEntry[] {
  return state.journalEntries.filter(
    (je) => je.lines.reduce((s, l) => s + l.debit - l.credit, 0) !== 0,
  );
}

