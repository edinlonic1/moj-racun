import { Injectable, computed, inject, signal } from '@angular/core';
import { ConnectionStatus, IntegrationConnection } from '../../core/data/models';
import { ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { BY_ID, CATALOG, ConnectorDef } from './catalog';
import { Result, Settings, SyncResult } from './connectors/connector';
import { ConnectorRegistry } from './connectors/registry';

export interface HubRow {
  def: ConnectorDef;
  status: ConnectionStatus;
  connection: IntegrationConnection | undefined;
}

/** The only entry point the UI uses for integrations. */
@Injectable({ providedIn: 'root' })
export class IntegrationService {
  private readonly registry = inject(ConnectorRegistry);
  private readonly toast = inject(ToastService);
  private readonly wf = inject(WorkflowService);

  /** Connector ids with an operation in flight. */
  readonly busy = signal<ReadonlySet<string>>(new Set());

  readonly rows = computed<HubRow[]>(() => {
    const conns = this.registry.connections();
    return CATALOG.map((def) => {
      const connection = conns.get(def.id);
      return { def, connection, status: connection?.status ?? 'available' };
    });
  });

  connection(id: string): IntegrationConnection | undefined {
    return this.registry.connections().get(id);
  }
  def(id: string): ConnectorDef | undefined {
    return BY_ID.get(id);
  }

  private async run<T>(id: string, op: (c: NonNullable<ReturnType<ConnectorRegistry['get']>>) => Promise<T>, persist = true): Promise<T | null> {
    const connector = this.registry.get(id);
    if (!connector || this.busy().has(id)) return null;
    this.busy.update((s) => new Set(s).add(id));
    try {
      const result = await op(connector);
      if (persist) this.registry.persist(connector);
      return result;
    } finally {
      this.busy.update((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
    }
  }

  /** Pre-connect check from the connect form. Nothing is persisted. */
  async testWithConfig(id: string, settings: Settings, secrets: Settings): Promise<Result> {
    return (await this.run(id, (c) => c.testConnection({ settings, secrets }), false)) ?? { ok: false, messageKey: 'testFailed' };
  }

  async connect(id: string, settings: Settings, secrets: Settings): Promise<Result> {
    const r = (await this.run(id, (c) => c.connect(settings, secrets))) ?? { ok: false, messageKey: 'testFailed' };
    const name = this.def(id)?.name ?? id;
    if (r.ok) {
      this.toast.success('integrations.toast.connected', { name });
      this.wf.audit('integration.connect', name);
    } else {
      this.toast.error('integrations.log.' + r.messageKey);
    }
    return r;
  }

  async test(id: string): Promise<Result | null> {
    const r = await this.run(id, (c) => c.testConnection());
    if (r) this.toast.show(r.ok ? 'success' : 'error', 'integrations.log.' + r.messageKey);
    return r;
  }

  async sync(id: string): Promise<SyncResult | null> {
    const r = await this.run(id, (c) => c.synchronize());
    const name = this.def(id)?.name ?? id;
    if (!r) return null;
    if (r.ok) {
      this.toast.success('integrations.toast.synced', { name, count: r.count });
      this.wf.logActivity('integration_synced', null, { name, count: String(r.count) });
    } else {
      this.toast.error('integrations.toast.syncFailed', { name });
    }
    return r;
  }

  async disconnect(id: string): Promise<void> {
    const r = await this.run(id, (c) => c.disconnect());
    if (r) {
      const name = this.def(id)?.name ?? id;
      this.toast.info('integrations.toast.disconnected', { name });
      this.wf.audit('integration.disconnect', name);
    }
  }

  /** Non-secret settings, enable flag and mappings are edited in memory and persisted; secrets are not accepted here. */
  async configure(id: string, patch: { settings?: Settings; enabled?: boolean; mappings?: IntegrationConnection['mappings'] }): Promise<void> {
    await this.run(id, async (c) => c.configure(patch));
    this.toast.success('common.saved');
  }

}
