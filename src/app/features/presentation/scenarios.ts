import { DemoState } from '../../core/data/models';

/** State captured when a scenario starts, so progress ("a client was created") can be derived from data. */
export interface Snapshot {
  startedAt: string;
  clientIds: string[];
  docIds: string[];
  approvedDocs: number;
  postedEntries: number;
  requestIds: string[];
  fulfilledRequests: number;
  appIds: string[];
  connectedIds: string[];
  messageIds: string[];
}

export function takeSnapshot(s: DemoState, now: string): Snapshot {
  return {
    startedAt: now,
    clientIds: s.clients.map((c) => c.id),
    docIds: s.documents.map((d) => d.id),
    approvedDocs: s.documents.filter((d) => d.status === 'approved').length,
    postedEntries: s.journalEntries.filter((j) => j.status === 'posted').length,
    requestIds: s.documentRequests.map((r) => r.id),
    fulfilledRequests: s.documentRequests.filter((r) => r.status === 'fulfilled').length,
    appIds: s.grantApplications.map((a) => a.id),
    connectedIds: s.integrations.filter((i) => i.status === 'connected').map((i) => i.connectorId),
    messageIds: s.messages.map((m) => m.id),
  };
}

export interface ScenarioStep {
  /** Demo user to act as for this step; staff steps default to the office owner when a client/admin is active. */
  role?: 'u-owner' | 'u-acc' | 'u-client';
  route: (s: DemoState, snap: Snapshot | null) => string;
  /** Derived completion; undefined = purely informational step. */
  done?: (s: DemoState, snap: Snapshot) => boolean;
}
/** Who presents the scenario: office staff (may hop into the portal for a step) or a client (portal only). */
export type Audience = 'staff' | 'client';

export interface Scenario {
  id: number;
  audience: Audience;
  icon: string;
  /** Uses modules planned for later versions; listed only while the demo shows the roadmap. */
  roadmap?: boolean;
  steps: ScenarioStep[];
}

const at =
  (url: string) =>
  () =>
    url;
const isNew = (ids: string[], id: string) => !ids.includes(id);

export const SCENARIOS: Scenario[] = [
  {
    id: 1,
    audience: 'staff',
    icon: 'user-plus',
    steps: [
      { route: at('/clients') },
      { route: at('/clients'), done: (s, n) => s.clients.some((c) => isNew(n.clientIds, c.id)) },
      {
        route: (s, n) => {
          const created = n && s.clients.find((c) => isNew(n.clientIds, c.id));
          return created ? `/clients/${created.id}` : '/clients';
        },
      },
      { route: at('/dashboard') },
    ],
  },
  {
    id: 2,
    audience: 'staff',
    icon: 'scan-text',
    steps: [
      { route: at('/documents'), done: (s, n) => s.documents.some((d) => isNew(n.docIds, d.id)) },
      {
        route: at('/documents'),
        done: (s, n) =>
          s.documents.some((d) => isNew(n.docIds, d.id) && !!d.ocr && d.status !== 'processing'),
      },
      {
        route: at('/documents'),
        done: (s, n) => s.documents.filter((d) => d.status === 'approved').length > n.approvedDocs,
      },
      {
        route: at('/accounting/journal'),
        done: (s, n) => s.journalEntries.filter((j) => j.status === 'posted').length > n.postedEntries,
      },
    ],
  },
  {
    id: 3,
    audience: 'staff',
    icon: 'inbox',
    steps: [
      {
        role: 'u-acc',
        route: at('/clients/c01'),
        done: (s, n) => s.documentRequests.some((r) => isNew(n.requestIds, r.id)),
      },
      { role: 'u-client', route: at('/portal/requests') },
      {
        role: 'u-client',
        route: at('/portal/requests'),
        done: (s, n) => s.documentRequests.filter((r) => r.status === 'fulfilled').length > n.fulfilledRequests,
      },
      { role: 'u-acc', route: at('/tasks') },
    ],
  },
  {
    id: 4,
    audience: 'staff',
    icon: 'gift',
    roadmap: true,
    steps: [
      { route: at('/grants') },
      { route: at('/grants') },
      {
        route: at('/grants'),
        done: (s, n) => s.grantApplications.some((a) => isNew(n.appIds, a.id)),
      },
      { role: 'u-client', route: at('/portal/grants') },
    ],
  },
  {
    id: 5,
    audience: 'staff',
    icon: 'plug',
    roadmap: true,
    steps: [
      {
        role: 'u-owner',
        route: at('/integrations'),
        done: (s, n) => s.integrations.some((i) => i.status === 'connected' && isNew(n.connectedIds, i.connectorId)),
      },
      {
        role: 'u-owner',
        route: (s, n) => {
          const c = n && s.integrations.find((i) => i.status === 'connected' && isNew(n.connectedIds, i.connectorId));
          return c ? `/integrations/${c.connectorId}` : '/integrations';
        },
      },
      {
        role: 'u-owner',
        route: (s, n) => {
          const c = n && s.integrations.find((i) => i.status === 'connected' && isNew(n.connectedIds, i.connectorId));
          return c ? `/integrations/${c.connectorId}` : '/integrations';
        },
        done: (s, n) => s.integrations.some((i) => !!i.lastSyncAt && i.lastSyncAt > n.startedAt),
      },
    ],
  },
  {
    id: 6,
    audience: 'staff',
    icon: 'bar-chart-3',
    steps: [{ route: at('/clients/c01') }, { route: at('/reports') }],
  },
  // ---- client journeys (portal only, acting as the client owner) ----
  {
    id: 7,
    audience: 'client',
    icon: 'upload',
    steps: [
      { role: 'u-client', route: at('/portal') },
      {
        role: 'u-client',
        route: at('/portal/documents'),
        done: (s, n) => s.documents.some((d) => isNew(n.docIds, d.id) && d.source === 'portal'),
      },
      {
        role: 'u-client',
        route: at('/portal/messages'),
        done: (s, n) => s.messages.some((m) => isNew(n.messageIds, m.id) && m.from === 'client'),
      },
    ],
  },
  {
    id: 8,
    audience: 'client',
    icon: 'bar-chart-3',
    steps: [
      { role: 'u-client', route: at('/portal') },
      { role: 'u-client', route: at('/portal/reports') },
      { role: 'u-client', route: at('/portal/invoices') },
    ],
  },
  {
    id: 9,
    audience: 'client',
    icon: 'gift',
    roadmap: true,
    steps: [
      { role: 'u-client', route: at('/portal/grants') },
      {
        role: 'u-client',
        route: at('/portal/grants'),
        done: (s, n) => s.grantApplications.some((a) => isNew(n.appIds, a.id)),
      },
    ],
  },
];
