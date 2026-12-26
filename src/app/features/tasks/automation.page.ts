import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ArrowDown } from 'lucide';
import { RouterLink } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';
import { DemoStore, newId } from '../../core/data/demo-store';
import { AutomationRule } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent, registerIcons } from '../../shared/ui/icon';
import { EmptyStateComponent, NoticeComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { TasksService } from './tasks.service';

registerIcons({ ArrowDown });

type Trigger = AutomationRule['trigger'];
type Cond = AutomationRule['conditions'][number];
type Act = AutomationRule['actions'][number];

const TRIGGERS: Trigger[] = ['document_uploaded', 'invoice_overdue', 'deadline_approaching', 'grant_matched'];
const FIELDS: Record<Trigger, string[]> = {
  document_uploaded: ['category', 'source'],
  invoice_overdue: ['daysOverdue', 'amount'],
  deadline_approaching: ['daysLeft'],
  grant_matched: ['score'],
};
const OPS: Cond['op'][] = ['eq', 'neq', 'gt', 'lt'];
const ACTIONS: Act['type'][] = ['create_task', 'notify', 'categorize', 'email_client'];
const OP_SYMBOL: Record<Cond['op'], string> = { eq: '=', neq: '≠', gt: '>', lt: '<' };

@Component({
  selector: 'app-automation-page',
  imports: [...I18N_PIPES, RouterLink, IconComponent, NoticeComponent, PageHeaderComponent, EmptyStateComponent],
  template: `
    <div class="page space-y-4">
      <app-page-header [title]="'tasks.automation.title' | t" [subtitle]="'tasks.automation.subtitle' | t">
        <a class="btn btn-secondary" routerLink="/tasks"><app-icon name="arrow-left" /> {{ 'tasks.title' | t }}</a>
      </app-page-header>

      <section class="card">
        <div class="card-header"><h2 class="card-title">{{ 'tasks.automation.rules' | t }}</h2></div>
        <ul>
          @for (r of data.automations(); track r.id) {
            <li class="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-line last:border-0">
              <button type="button" role="switch" class="relative h-5 w-9 rounded-full shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                [class]="r.enabled ? 'bg-accent' : 'bg-line-strong'" [attr.aria-checked]="r.enabled" [attr.aria-label]="'tasks.automation.enable' | t"
                [disabled]="!canManage()" (click)="toggle(r)">
                <span class="absolute top-0.5 size-4 rounded-full bg-white transition-all" [class]="r.enabled ? 'left-[18px]' : 'left-0.5'"></span>
              </button>
              <div class="flex-1 min-w-[200px]">
                <div class="text-[13px] font-medium">{{ r.name }}</div>
                <div class="text-xs text-muted mt-0.5">
                  {{ 'tasks.automation.trigger.' + r.trigger | t }}
                  @for (c of r.conditions; track $index) { → {{ 'tasks.automation.field.' + c.field | t }} {{ sym[c.op] }} {{ c.value }} }
                  @for (a of r.actions; track $index) { → {{ 'tasks.automation.action.' + a.type | t }} }
                </div>
              </div>
              <span class="text-xs text-muted tabular"><strong class="text-fg">{{ r.runs }}</strong> {{ 'tasks.automation.runs' | t }}</span>
            </li>
          } @empty { <app-empty icon="workflow" [title]="'tasks.automation.none' | t" /> }
        </ul>
      </section>

      <section class="card">
        <div class="card-header"><h2 class="card-title">{{ 'tasks.automation.builder' | t }}</h2></div>
        <div class="card-body space-y-4">
          @if (!canManage()) { <app-notice tone="warning">{{ 'tasks.automation.noPermission' | t }}</app-notice> }
          <div>
            <label class="label" for="ab-name">{{ 'tasks.automation.ruleName' | t }}</label>
            <input id="ab-name" class="input max-w-xl" [value]="name()" (input)="name.set(val($event))" [disabled]="!canManage()" [class.invalid]="tried() && !name().trim()" />
            @if (tried() && !name().trim()) { <div class="field-error">{{ 'common.required' | t }}</div> }
          </div>

          <div class="flex flex-col items-stretch lg:items-center gap-2 max-w-2xl">
            <div class="rounded-xl border-2 border-accent/40 bg-accent-soft p-3">
              <div class="text-[11px] font-semibold uppercase tracking-wide text-accent mb-1.5"><app-icon name="zap" [size]="12" /> {{ 'tasks.automation.triggerBlock' | t }}</div>
              <select class="select" [value]="trigger()" (change)="setTrigger($event)" [disabled]="!canManage()" [attr.aria-label]="'tasks.automation.triggerBlock' | t">
                @for (tr of triggers; track tr) { <option [value]="tr">{{ 'tasks.automation.trigger.' + tr | t }}</option> }
              </select>
            </div>
            <app-icon name="arrow-down" class="self-center text-subtle" />
            @for (c of conditions(); track $index; let i = $index) {
              <div class="rounded-xl border border-line bg-surface p-3">
                <div class="flex items-center justify-between mb-1.5">
                  <span class="text-[11px] font-semibold uppercase tracking-wide text-info"><app-icon name="filter" [size]="12" /> {{ 'tasks.automation.conditionBlock' | t }}</span>
                  <button type="button" class="btn-icon size-7" [attr.aria-label]="'common.delete' | t" [disabled]="!canManage()" (click)="removeCond(i)"><app-icon name="x" [size]="13" /></button>
                </div>
                <div class="grid grid-cols-[1fr_72px_1fr] gap-2">
                  <select class="select" [attr.aria-label]="'tasks.automation.fieldLabel' | t" (change)="setCond(i, 'field', val($event))" [disabled]="!canManage()">
                    @for (f of fields(); track f) { <option [value]="f" [selected]="f === c.field">{{ 'tasks.automation.field.' + f | t }}</option> }
                  </select>
                  <select class="select" [attr.aria-label]="'tasks.automation.opLabel' | t" (change)="setCond(i, 'op', val($event))" [disabled]="!canManage()">
                    @for (o of ops; track o) { <option [value]="o" [selected]="o === c.op">{{ sym[o] }}</option> }
                  </select>
                  <input class="input" [value]="c.value" [attr.aria-label]="'tasks.automation.valueLabel' | t" (input)="setCond(i, 'value', val($event))" [disabled]="!canManage()" />
                </div>
              </div>
              <app-icon name="arrow-down" class="self-center text-subtle" />
            }
            @for (a of actions(); track $index; let i = $index) {
              <div class="rounded-xl border border-success/40 bg-success-soft p-3">
                <div class="flex items-center justify-between mb-1.5">
                  <span class="text-[11px] font-semibold uppercase tracking-wide text-success"><app-icon name="play" [size]="12" /> {{ 'tasks.automation.actionBlock' | t }}</span>
                  <button type="button" class="btn-icon size-7" [attr.aria-label]="'common.delete' | t" [disabled]="!canManage()" (click)="removeAct(i)"><app-icon name="x" [size]="13" /></button>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <select class="select" [attr.aria-label]="'tasks.automation.actionBlock' | t" (change)="setAct(i, 'type', val($event))" [disabled]="!canManage()">
                    @for (t of actionTypes; track t) { <option [value]="t" [selected]="t === a.type">{{ 'tasks.automation.action.' + t | t }}</option> }
                  </select>
                  <input class="input" [value]="a.value" [attr.aria-label]="'tasks.automation.valueLabel' | t" (input)="setAct(i, 'value', val($event))" [disabled]="!canManage()" />
                </div>
              </div>
              @if (i < actions().length - 1) { <app-icon name="arrow-down" class="self-center text-subtle" /> }
            }
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn btn-secondary" [disabled]="!canManage()" (click)="addCond()"><app-icon name="plus" /> {{ 'tasks.automation.addCondition' | t }}</button>
            <button type="button" class="btn btn-secondary" [disabled]="!canManage()" (click)="addAct()"><app-icon name="plus" /> {{ 'tasks.automation.addAction' | t }}</button>
            <div class="flex-1"></div>
            <button type="button" class="btn btn-primary" [disabled]="!canManage()" (click)="save()"><app-icon name="save" /> {{ 'tasks.automation.saveRule' | t }}</button>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-header"><h2 class="card-title">{{ 'tasks.automation.demoTitle' | t }}</h2></div>
        <div class="card-body space-y-4">
          <app-notice tone="warning">{{ 'tasks.automation.demoNotice' | t }}</app-notice>
          <div class="flex flex-wrap items-end gap-2">
            <div class="min-w-[220px]">
              <label class="label" for="ad-client">{{ 'common.client' | t }}</label>
              <select id="ad-client" class="select" [value]="demoClient()" (change)="demoClient.set(val($event))" [disabled]="running()">
                @for (c of data.activeClients(); track c.id) { <option [value]="c.id" [selected]="c.id === demoClient()">{{ c.name }}</option> }
              </select>
            </div>
            <button type="button" class="btn btn-primary" [disabled]="running() || !demoClient()" (click)="runDemo()"><app-icon name="play" /> {{ 'tasks.automation.runDemo' | t }}</button>
          </div>
          <ol class="grid grid-cols-1 md:grid-cols-6 gap-2">
            @for (s of steps; track s.key; let i = $index) {
              <li class="rounded-xl border p-3 text-[12.5px] transition-colors"
                [class]="step() > i ? 'border-success/40 bg-success-soft' : step() === i && running() ? 'border-accent bg-accent-soft' : 'border-line bg-surface-2 opacity-70'">
                <div class="flex items-center gap-1.5 font-semibold mb-1">
                  <app-icon [name]="step() > i ? 'check-circle-2' : s.icon" [size]="14" />{{ i + 1 }}.
                  @if (s.simulated) { <span class="badge badge-demo ml-auto">{{ 'common.simulated' | t }}</span> }
                </div>
                {{ 'tasks.automation.step.' + s.key | t }}
              </li>
            }
          </ol>
          @if (result(); as r) {
            <div class="rounded-lg border border-line px-4 py-3 text-[13px]">
              @if (r.taskId) {
                {{ 'tasks.automation.resultTask' | t: { doc: r.docName } }}
                <a class="text-accent font-medium ml-1" routerLink="/tasks" [queryParams]="{ open: r.taskId }">{{ 'tasks.automation.openTask' | t }}</a>
              } @else { {{ 'tasks.automation.resultNoTask' | t: { doc: r.docName } }} }
            </div>
          }
        </div>
      </section>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AutomationPage {
  protected readonly data = inject(ScopedData);
  private readonly store = inject(DemoStore);
  private readonly session = inject(SessionService);
  private readonly wf = inject(WorkflowService);
  private readonly ts = inject(TasksService);
  private readonly toast = inject(ToastService);

  protected readonly triggers = TRIGGERS;
  protected readonly ops = OPS;
  protected readonly actionTypes = ACTIONS;
  protected readonly sym = OP_SYMBOL;
  protected readonly canManage = computed(() => this.session.allowed('automation.manage'));

  protected readonly name = signal('');
  protected readonly trigger = signal<Trigger>('document_uploaded');
  protected readonly conditions = signal<Cond[]>([{ field: 'category', op: 'eq', value: 'purchase_invoice' }]);
  protected readonly actions = signal<Act[]>([{ type: 'create_task', value: '' }]);
  protected readonly tried = signal(false);
  protected readonly fields = computed(() => FIELDS[this.trigger()]);

  protected readonly steps = [
    { key: 'upload', icon: 'upload', simulated: false },
    { key: 'categorize', icon: 'tag', simulated: false },
    { key: 'task', icon: 'list-checks', simulated: false },
    { key: 'notify', icon: 'bell', simulated: false },
    { key: 'review', icon: 'eye', simulated: true },
    { key: 'complete', icon: 'check', simulated: true },
  ];
  protected readonly demoClient = signal(this.data.activeClients()[0]?.id ?? '');
  protected readonly step = signal(0);
  protected readonly running = signal(false);
  protected readonly result = signal<{ docName: string; taskId: string | null } | null>(null);
  private demoCounter = 0;
  private readonly timers: ReturnType<typeof setTimeout>[] = [];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.timers.forEach(clearTimeout));
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected toggle(r: AutomationRule): void {
    this.store.update('automations', (l) => l.map((a) => (a.id === r.id ? { ...a, enabled: !a.enabled } : a)));
    this.toast.success(r.enabled ? 'tasks.automation.toast.disabled' : 'tasks.automation.toast.enabled');
  }

  protected setTrigger(e: Event): void {
    const tr = this.val(e) as Trigger;
    this.trigger.set(tr);
    this.conditions.set([{ field: FIELDS[tr][0], op: 'eq', value: '' }]);
  }
  protected addCond(): void {
    this.conditions.update((l) => [...l, { field: this.fields()[0], op: 'eq', value: '' }]);
  }
  protected removeCond(i: number): void {
    this.conditions.update((l) => l.filter((_, x) => x !== i));
  }
  protected setCond(i: number, k: keyof Cond, v: string): void {
    this.conditions.update((l) => l.map((c, x) => (x === i ? ({ ...c, [k]: v } as Cond) : c)));
  }
  protected addAct(): void {
    this.actions.update((l) => [...l, { type: 'notify', value: '' }]);
  }
  protected removeAct(i: number): void {
    this.actions.update((l) => l.filter((_, x) => x !== i));
  }
  protected setAct(i: number, k: keyof Act, v: string): void {
    this.actions.update((l) => l.map((a, x) => (x === i ? ({ ...a, [k]: v } as Act) : a)));
  }

  protected save(): void {
    this.tried.set(true);
    if (!this.name().trim() || !this.actions().length) {
      if (!this.actions().length) this.toast.warning('tasks.automation.needAction');
      return;
    }
    const rule: AutomationRule = {
      id: newId('au'),
      officeId: this.session.officeId(),
      name: this.name().trim(),
      enabled: true,
      trigger: this.trigger(),
      conditions: this.conditions().filter((c) => c.value.trim()),
      actions: this.actions(),
      runs: 0,
    };
    this.store.update('automations', (l) => [...l, rule]);
    this.wf.audit('automation.create', rule.name);
    this.toast.success('tasks.automation.toast.saved');
    this.name.set('');
    this.tried.set(false);
  }

  protected runDemo(): void {
    this.running.set(true);
    this.result.set(null);
    this.step.set(0);
    const n = ++this.demoCounter + this.data.documents().filter((d) => d.name.startsWith('racun-demo-')).length;
    const docName = `racun-demo-${n}.pdf`;
    let taskId: string | null = null;
    const at = (ms: number, fn: () => void) => this.timers.push(setTimeout(fn, ms));
    // Steps 1-4 really run through WorkflowService (upload -> categorize -> automation task -> notification).
    at(300, () => {
      const doc = this.wf.uploadDocument({ clientId: this.demoClient(), name: docName, sizeKb: 184, mime: 'application/pdf', category: 'purchase_invoice', source: 'portal' });
      taskId = this.ts.all().find((t) => t.documentIds.includes(doc.id))?.id ?? null;
      this.step.set(1);
    });
    at(1100, () => this.step.set(2));
    at(1900, () => this.step.set(3));
    at(2700, () => this.step.set(4));
    // Steps 5-6 are accelerated, simulated accountant actions on the created task.
    at(3500, () => {
      if (taskId) this.wf.setTaskStatus(taskId, 'review');
      this.step.set(5);
    });
    at(4300, () => {
      if (taskId) this.wf.setTaskStatus(taskId, 'done');
      this.step.set(6);
      this.running.set(false);
      this.result.set({ docName, taskId });
    });
  }
}
