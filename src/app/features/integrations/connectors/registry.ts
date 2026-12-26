import { Injectable, computed, inject } from '@angular/core';
import { SessionService } from '../../../core/auth/session.service';
import { DemoStore } from '../../../core/data/demo-store';
import { ScopedData } from '../../../core/data/scoped-data';
import { BY_ID } from '../catalog';
import { MockConnector } from './mock-connector';

/**
 * Creates connectors from persisted state and writes their (non-secret) state back through DemoStore.
 * Production: resolves a real connector implementation per id on the server.
 */
@Injectable({ providedIn: 'root' })
export class ConnectorRegistry {
  private readonly store = inject(DemoStore);
  private readonly data = inject(ScopedData);
  private readonly session = inject(SessionService);

  readonly connections = computed(() => new Map(this.data.integrations().map((c) => [c.connectorId, c])));

  get(id: string): MockConnector | null {
    const def = BY_ID.get(id);
    if (!def) return null;
    return new MockConnector(def, this.session.officeId(), this.connections().get(id));
  }

  persist(connector: MockConnector): void {
    const snap = connector.snapshot();
    this.store.update('integrations', (list) =>
      list.some((c) => c.connectorId === snap.connectorId && c.officeId === snap.officeId)
        ? list.map((c) => (c.connectorId === snap.connectorId && c.officeId === snap.officeId ? snap : c))
        : [...list, snap],
    );
  }
}
