import { Injectable, signal } from '@angular/core';
import { Snapshot } from './scenarios';

/** Survives shell switches (office shell <-> portal shell recreate the panel component). */
@Injectable({ providedIn: 'root' })
export class PresentationProgress {
  readonly snapshot = signal<Snapshot | null>(null);
}
