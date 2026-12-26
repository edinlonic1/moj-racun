import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// Sandboxed hosts (e.g. an embedded viewer) may block localStorage: fall back to memory so the demo still runs.
try {
  localStorage.getItem('mojracun.probe');
} catch {
  const mem = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return mem.size;
    },
    clear: () => mem.clear(),
    getItem: (k) => mem.get(k) ?? null,
    key: (i) => [...mem.keys()][i] ?? null,
    removeItem: (k) => void mem.delete(k),
    setItem: (k, v) => void mem.set(k, String(v)),
  };
  Object.defineProperty(window, 'localStorage', { value: storage, configurable: true });
}

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
