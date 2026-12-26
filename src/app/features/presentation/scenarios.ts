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
  };
}

export interface ScenarioStep {
  /** Demo user to act as for this step; staff steps default to the office owner when a client/admin is active. */
  role?: 'u-owner' | 'u-acc' | 'u-client';
  route: (s: DemoState, snap: Snapshot | null) => string;
  /** Derived completion; undefined = purely informational step. */
  done?: (s: DemoState, snap: Snapshot) => boolean;
}
export interface Scenario {
  id: number;
  icon: string;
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
    icon: 'gift',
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
    icon: 'plug',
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
    icon: 'bar-chart-3',
    steps: [{ route: at('/clients/c01') }, { route: at('/reports') }],
  },
];
