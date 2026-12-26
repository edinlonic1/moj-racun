import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '../../core/i18n/pipes';
import { Tone } from './primitives';

/**
 * One place that maps domain statuses to tone + translated label ('status.<domain>.<value>').
 * Status color always comes with a text label (never color alone).
 */
const TONES: Record<string, Record<string, Tone>> = {
  client: { active: 'success', onboarding: 'info', suspended: 'warning', archived: 'neutral' },
  invoice: {
    draft: 'neutral',
    issued: 'info',
    partially_paid: 'warning',
    paid: 'success',
    overdue: 'danger',
    cancelled: 'neutral',
  },
  journal: { draft: 'warning', posted: 'success', reversed: 'neutral' },
  task: {
    new: 'neutral',
    in_progress: 'info',
    waiting_client: 'warning',
    review: 'accent',
    done: 'success',
    overdue: 'danger',
  },
  priority: { low: 'neutral', medium: 'info', high: 'warning', urgent: 'danger' },
  document: {
    uploaded: 'neutral',
    processing: 'info',
    review: 'warning',
    approved: 'success',
    archived: 'neutral',
  },
  deadline: { pending: 'neutral', in_progress: 'info', submitted: 'success', overdue: 'danger' },
  payroll: { draft: 'neutral', calculated: 'info', approved: 'accent', paid: 'success' },
  transaction: { unmatched: 'warning', matched: 'success', ignored: 'neutral' },
  application: {
    interested: 'neutral',
    eligibility: 'info',
    preparing: 'accent',
    submitted: 'warning',
    approved: 'success',
    rejected: 'danger',
  },
  grant: { open: 'success', closing_soon: 'warning', closed: 'neutral', upcoming: 'info' },
  connection: {
    available: 'neutral',
    connected: 'success',
    not_connected: 'neutral',
    requires_configuration: 'warning',
    error: 'danger',
  },
  subscription: { trial: 'info', active: 'success', past_due: 'danger', cancelled: 'neutral' },
  request: { open: 'warning', fulfilled: 'success' },
  asset: { active: 'success', disposed: 'neutral' },
  absence: { requested: 'warning', approved: 'success', rejected: 'danger' },
  contract: { active: 'success', expired: 'neutral', draft: 'warning' },
};

@Component({
  selector: 'app-status',
  imports: [TranslatePipe],
  template: `<span class="badge" [class]="'badge-' + tone()"
    ><span class="size-1.5 rounded-full bg-current opacity-80"></span
    >{{ 'status.' + domain() + '.' + value() | t }}</span
  >`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusBadgeComponent {
  readonly domain = input.required<string>();
  readonly value = input.required<string>();
  protected readonly tone = computed(() => TONES[this.domain()]?.[this.value()] ?? 'neutral');
}
