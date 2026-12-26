import { newId, nowIso } from '../../../core/data/demo-store';
import { ConnectionStatus, IntegrationConnection, SyncLog } from '../../../core/data/models';
import { ConnectorDef, DEFAULT_TARGETS } from '../catalog';
import { Connector, Result, Settings, SyncResult } from './connector';

const MAX_LOGS = 60;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Simulated latency 600–1500 ms. */
const latency = () => sleep(600 + Math.floor(Math.random() * 900));

/** Deterministic hash so the same connector + run number always yields the same outcome. */
function hash(s: string): number {
  let h = 7;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/**
 * Deterministic demo failure: any secret value starting with "wrong" or "invalid" is rejected.
 * Everything else with all required fields present succeeds.
 */
export function validateCredentials(def: ConnectorDef, settings: Settings, secrets: Settings): Result {
  for (const f of def.fields) {
    const v = f.secret ? secrets[f.key] : settings[f.key];
    if (f.required && !(v ?? '').trim()) return { ok: false, messageKey: 'testFailed' };
  }
  const bad = Object.values(secrets).some((v) => /^(wrong|invalid)/i.test(v.trim()));
  return bad ? { ok: false, messageKey: 'authFailed' } : { ok: true, messageKey: 'testOk' };
}

/** In-memory simulated connector. State is a snapshot of IntegrationConnection; persisting is the registry's job. */
export class MockConnector implements Connector {
  readonly id: string;
  private status: ConnectionStatus;
  private enabled: boolean;
  private settings: Settings;
  private mappings: IntegrationConnection['mappings'];
  private logs: SyncLog[];
  private lastSyncAt: string | null;
  private lastSuccessAt: string | null;

  constructor(
    private readonly def: ConnectorDef,
    private readonly officeId: string,
    snapshot?: IntegrationConnection,
  ) {
    this.id = def.id;
    this.status = snapshot?.status ?? 'available';
    this.enabled = snapshot?.enabled ?? false;
    this.settings = { ...(snapshot?.settings ?? {}) };
    this.mappings = [...(snapshot?.mappings ?? [])];
    this.logs = [...(snapshot?.logs ?? [])];
    this.lastSyncAt = snapshot?.lastSyncAt ?? null;
    this.lastSuccessAt = snapshot?.lastSuccessAt ?? null;
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }
  getLogs(): SyncLog[] {
    return this.logs;
  }

  /** Non-secret state to persist. */
  snapshot(): IntegrationConnection {
    return {
      connectorId: this.id,
      officeId: this.officeId,
      status: this.status,
      enabled: this.enabled,
      lastSyncAt: this.lastSyncAt,
      lastSuccessAt: this.lastSuccessAt,
      settings: this.settings,
      mappings: this.mappings,
      logs: this.logs,
    };
  }

  /** Non-network state edits used by the details page. */
  configure(patch: { settings?: Settings; enabled?: boolean; mappings?: IntegrationConnection['mappings'] }): void {
    if (patch.settings) {
      this.settings = { ...patch.settings };
      this.log('info', 'settingsSaved');
    }
    if (patch.mappings) this.mappings = patch.mappings;
    if (patch.enabled !== undefined && patch.enabled !== this.enabled) {
      this.enabled = patch.enabled;
      this.log('info', patch.enabled ? 'enabled' : 'disabled');
    }
  }

  async testConnection(config?: { settings: Settings; secrets: Settings }): Promise<Result> {
    await latency();
    const r = config
      ? validateCredentials(this.def, config.settings, config.secrets)
      : this.status === 'connected'
        ? { ok: true, messageKey: 'testOk' }
        : { ok: false, messageKey: this.status === 'error' ? 'authExpired' : 'testFailed' };
    this.log(r.ok ? 'info' : 'error', r.messageKey);
    return r;
  }

  async connect(settings: Settings, secrets: Settings): Promise<Result> {
    await latency();
    const r = validateCredentials(this.def, settings, secrets);
    if (!r.ok) {
      this.status = 'error';
      this.log('error', r.messageKey);
      return r;
    }
    // Only non-secret fields are kept; `secrets` goes out of scope here and is never stored.
    this.settings = Object.fromEntries(this.def.fields.filter((f) => !f.secret).map((f) => [f.key, settings[f.key] ?? '']));
    this.status = 'connected';
    this.enabled = true;
    this.lastSyncAt = this.lastSuccessAt = nowIso();
    if (!this.mappings.length)
      this.mappings = this.def.dataTypes.map((t) => ({ source: `${this.id}.${t}`, target: DEFAULT_TARGETS[t] }));
    this.log('info', 'connected');
    return { ok: true, messageKey: 'connected' };
  }

  async disconnect(): Promise<Result> {
    await latency();
    this.status = 'not_connected';
    this.enabled = false;
    this.log('info', 'disconnected');
    return { ok: true, messageKey: 'disconnected' };
  }

  async synchronize(): Promise<SyncResult> {
    await latency();
    const at = nowIso();
    this.lastSyncAt = at;
    if (this.status !== 'connected' && this.status !== 'error') {
      this.log('error', 'testFailed');
      return { ok: false, messageKey: 'testFailed', count: 0, skipped: 0 };
    }
    // Expired credentials stay failing until the user reconnects (deterministic).
    if (this.status === 'error') {
      this.log('error', 'authExpired');
      return { ok: false, messageKey: 'authExpired', count: 0, skipped: 0 };
    }
    const run = this.logs.filter((l) => /^(syncOk|backupOk|ocrOk)$/.test(l.key)).length;
    const h = hash(`${this.id}:${run}`);
    const count = 3 + (h % 24);
    const skipped = h % 4 === 0 ? 1 + (h % 3) : 0;
    const key = this.def.category === 'ai' ? 'ocrOk' : this.def.dataTypes.includes('backup') && this.def.category === 'storage' ? 'backupOk' : 'syncOk';
    this.lastSuccessAt = at;
    this.log('info', key, { count: String(count) });
    if (skipped) this.log('warning', 'skipped', { count: String(skipped) });
    return { ok: true, messageKey: key, count, skipped };
  }

  private log(level: SyncLog['level'], key: string, params?: Record<string, string>): void {
    this.logs = [{ id: newId('lg'), at: nowIso(), level, key, params }, ...this.logs].slice(0, MAX_LOGS);
  }
}
