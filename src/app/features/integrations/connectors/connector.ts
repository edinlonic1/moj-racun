import { ConnectionStatus, SyncLog } from '../../../core/data/models';

export interface Result {
  ok: boolean;
  /** i18n key under 'integrations.log.*' describing the outcome (without the namespace prefix). */
  messageKey: string;
}

export interface SyncResult extends Result {
  /** Items processed in this run. */
  count: number;
  skipped: number;
}

export type Settings = Record<string, string>;

/**
 * Integration connector contract. The UI never talks to a connector directly, only through IntegrationService.
 * Production: one implementation per external system, running on the backend; secrets live in a vault and
 * are never sent to the browser after initial entry.
 */
export interface Connector {
  readonly id: string;
  /** Validates credentials, then stores NON-secret settings. Secrets are used once and discarded. */
  connect(settings: Settings, secrets: Settings): Promise<Result>;
  disconnect(): Promise<Result>;
  /** With config: pre-connect check from the connect form. Without: health check of the saved connection. */
  testConnection(config?: { settings: Settings; secrets: Settings }): Promise<Result>;
  synchronize(): Promise<SyncResult>;
  getStatus(): ConnectionStatus;
  getLogs(): SyncLog[];
}
