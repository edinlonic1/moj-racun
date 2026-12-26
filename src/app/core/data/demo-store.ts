import { Injectable, Signal, computed, effect, signal } from '@angular/core';
import { DemoState } from './models';
import { DEMO_STATE_VERSION, createSeed } from './seed/seed';

const STORAGE_KEY = 'mojracun.demo.state';

/**
 * Single source of truth for the demo dataset, persisted to localStorage.
 * Feature code reads tenant-scoped data through ScopedData and mutates through `update`.
 * shortcut: whole-state JSON in localStorage (~1 MB); swap for HTTP-backed repositories when the .NET API exists.
 */
@Injectable({ providedIn: 'root' })
export class DemoStore {
  private readonly _state = signal<DemoState>(this.load());
  readonly state = this._state.asReadonly();

  constructor() {
    effect(() => {
      const s = this._state();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
      } catch (e) {
        console.error('Demo state could not be persisted', e);
      }
    });
  }

  select<K extends keyof DemoState>(key: K): Signal<DemoState[K]> {
    return computed(() => this._state()[key]);
  }

  /** Replace one collection immutably. */
  update<K extends keyof DemoState>(key: K, fn: (current: DemoState[K]) => DemoState[K]): void {
    this._state.update((s) => ({ ...s, [key]: fn(s[key]) }));
  }

  /** Update several collections in one change (one persist, one render). */
  patch(fn: (s: DemoState) => Partial<DemoState>): void {
    this._state.update((s) => ({ ...s, ...fn(s) }));
  }

  reset(): void {
    this._state.set(createSeed());
  }

  private load(): DemoState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DemoState;
        if (parsed.version === DEMO_STATE_VERSION) return parsed;
      }
    } catch {
      // corrupted storage -> reseed
    }
    return createSeed();
  }
}

let counter = 0;
/** Unique id for records created at runtime. */
export function newId(prefix: string): string {
  counter = (counter + 1) % 1000;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}
