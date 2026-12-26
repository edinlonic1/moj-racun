import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ScopedData } from '../../core/data/scoped-data';
import { Task, TaskStatus } from '../../core/data/models';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent } from '../../shared/ui/icon';
import { DrawerComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { PRIORITIES, TASK_STATUSES } from './tasks.logic';
import { TasksService } from './tasks.service';

@Component({
  selector: 'app-task-detail-drawer',
  imports: [...I18N_PIPES, RouterLink, DrawerComponent, IconComponent, StatusBadgeComponent],
  template: `
    <app-drawer [open]="!!task()" (openChange)="!$event && closed.emit()" [width]="640" [title]="task()?.title ?? ''" [subtitle]="task() ? ts.clientName(task()!.clientId) : ''">
      @if (task(); as t) {
        <div class="space-y-5">
          <div class="flex flex-wrap items-center gap-2">
            <app-status domain="task" [value]="t.status" />
            @if (ts.overdue(t)) { <app-status domain="task" value="overdue" /> }
            <span class="badge badge-neutral">{{ 'tasks.source.' + t.source | t }}</span>
          </div>

          @if (request(); as r) {
            <div class="rounded-lg border border-line bg-surface-2 px-3.5 py-2.5 text-[13px] flex items-center gap-2">
              <app-icon name="inbox" [size]="15" class="text-subtle" />
              <span class="flex-1">{{ 'tasks.detail.request' | t }}: <strong>{{ r.title }}</strong></span>
              <app-status domain="request" [value]="r.status" />
            </div>
          }

          <div>
            <label class="label" for="td-title">{{ 'tasks.col.title' | t }}</label>
            <input id="td-title" class="input" [value]="t.title" (change)="ts.update(t.id, { title: val($event) || t.title })" />
          </div>
          <div>
            <label class="label" for="td-desc">{{ 'common.description' | t }}</label>
            <textarea id="td-desc" class="textarea" rows="3" [value]="t.description" (change)="ts.update(t.id, { description: val($event) })"></textarea>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="label" for="td-status">{{ 'common.status' | t }}</label>
              <select id="td-status" class="select" [value]="t.status" (change)="ts.setStatus(t.id, $any(val($event)))">
                @for (s of statuses; track s) { <option [value]="s" [selected]="s === t.status">{{ 'status.task.' + s | t }}</option> }
              </select>
            </div>
            <div>
              <label class="label" for="td-as">{{ 'common.assignee' | t }}</label>
              <select id="td-as" class="select" (change)="ts.assign(t.id, val($event))">
                @for (e of data.employees(); track e.id) { <option [value]="e.id" [selected]="e.id === t.assigneeId">{{ e.name }}</option> }
              </select>
            </div>
            <div>
              <label class="label" for="td-pr">{{ 'common.priority' | t }}</label>
              <select id="td-pr" class="select" (change)="ts.update(t.id, { priority: $any(val($event)) })">
                @for (p of priorities; track p) { <option [value]="p" [selected]="p === t.priority">{{ 'status.priority.' + p | t }}</option> }
              </select>
            </div>
            <div>
              <label class="label" for="td-due">{{ 'common.dueDate' | t }}</label>
              <input id="td-due" type="date" class="input" [value]="t.dueDate" (change)="val($event) && ts.update(t.id, { dueDate: val($event) })" />
            </div>
          </div>

          <section>
            <h3 class="text-[13px] font-semibold mb-2">{{ 'tasks.checklist' | t }}
              @if (t.checklist.length) { <span class="text-muted font-normal">({{ done(t) }}/{{ t.checklist.length }})</span> }
            </h3>
            <ul class="space-y-1">
              @for (c of t.checklist; track c.id) {
                <li class="flex items-center gap-2 group">
                  <label class="flex-1 flex items-center gap-2 text-[13px] cursor-pointer">
                    <input type="checkbox" [checked]="c.done" (change)="ts.toggleCheck(t.id, c.id)" />
                    <span [class.line-through]="c.done" [class.text-muted]="c.done">{{ c.label }}</span>
                  </label>
                  <button type="button" class="btn-icon size-7" [attr.aria-label]="'common.delete' | t" (click)="ts.removeCheck(t.id, c.id)"><app-icon name="x" [size]="13" /></button>
                </li>
              }
            </ul>
            <div class="flex gap-2 mt-2">
              <input class="input" [value]="newItem()" (input)="newItem.set(val($event))" (keydown.enter)="addItem(t.id)" [placeholder]="'tasks.addItem' | t" [attr.aria-label]="'tasks.addItem' | t" />
              <button type="button" class="btn btn-secondary" (click)="addItem(t.id)"><app-icon name="plus" /></button>
            </div>
          </section>

          <section>
            <h3 class="text-[13px] font-semibold mb-2">{{ 'tasks.attachments' | t }}</h3>
            <ul class="space-y-1.5">
              @for (d of docs(); track d.id) {
                <li class="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-[13px]">
                  <app-icon name="paperclip" [size]="14" class="text-subtle" />
                  <a class="flex-1 truncate hover:text-accent" [routerLink]="'/documents'" [queryParams]="{ open: d.id }">{{ d.name }}</a>
                  <button type="button" class="btn-icon size-7" [attr.aria-label]="'common.delete' | t" (click)="ts.detach(t.id, d.id)"><app-icon name="x" [size]="13" /></button>
                </li>
              } @empty { <li class="text-xs text-subtle">{{ 'tasks.noAttachments' | t }}</li> }
            </ul>
            @if (t.clientId) {
              <div class="flex flex-wrap gap-2 mt-2">
                <select class="select !w-auto flex-1 min-w-[160px]" (change)="attachExisting(t.id, $event)" [attr.aria-label]="'tasks.attachExisting' | t">
                  <option value="">{{ 'tasks.attachExisting' | t }}</option>
                  @for (d of attachable(); track d.id) { <option [value]="d.id">{{ d.name }}</option> }
                </select>
                <label class="btn btn-secondary cursor-pointer"><app-icon name="upload" /> {{ 'tasks.uploadNew' | t }}
                  <input type="file" class="sr-only" (change)="upload(t, $event)" />
                </label>
              </div>
            }
          </section>

          <section>
            <h3 class="text-[13px] font-semibold mb-2">{{ 'tasks.comments' | t }}</h3>
            <ul class="space-y-2">
              @for (c of t.comments; track c.id) {
                <li class="rounded-lg bg-surface-2 border border-line px-3 py-2">
                  <div class="text-xs text-muted"><strong class="text-fg">{{ c.author }}</strong> · {{ c.at | datetime }}</div>
                  <div class="text-[13px] mt-0.5 whitespace-pre-line">{{ c.body }}</div>
                </li>
              }
            </ul>
            <div class="flex gap-2 mt-2">
              <textarea class="textarea" rows="2" [value]="comment()" (input)="comment.set(val($event))" [placeholder]="'tasks.commentPlaceholder' | t" [attr.aria-label]="'tasks.comments' | t"></textarea>
              <button type="button" class="btn btn-primary self-end" [disabled]="!comment().trim()" (click)="send(t.id)"><app-icon name="send" /></button>
            </div>
          </section>

          <section>
            <h3 class="text-[13px] font-semibold mb-2">{{ 'tasks.history' | t }}</h3>
            <ol class="relative border-l border-line ml-1.5 space-y-2.5">
              @for (h of history(); track $index) {
                <li class="pl-4 relative">
                  <span class="absolute -left-[4.5px] top-1.5 size-2 rounded-full bg-line-strong"></span>
                  <div class="text-[13px]">{{ historyText(h) }}</div>
                  <div class="text-xs text-subtle">{{ h.actor }} · {{ h.at | datetime }}</div>
                </li>
              }
            </ol>
          </section>
        </div>
      }
    </app-drawer>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskDetailDrawer {
  readonly taskId = input<string | null>(null);
  readonly closed = output<void>();
  protected readonly ts = inject(TasksService);
  protected readonly data = inject(ScopedData);
  private readonly wf = inject(WorkflowService);
  private readonly toast = inject(ToastService);
  protected readonly statuses = TASK_STATUSES;
  protected readonly priorities = PRIORITIES;
  protected readonly newItem = signal('');
  protected readonly comment = signal('');

  protected readonly task = computed(() => this.ts.task(this.taskId()));
  protected readonly request = computed(() => {
    const t = this.task();
    return t?.source === 'request' ? this.data.documentRequests().find((r) => r.taskId === t.id) : undefined;
  });
  protected readonly docs = computed(() => {
    const ids = this.task()?.documentIds ?? [];
    return this.data.documents().filter((d) => ids.includes(d.id));
  });
  protected readonly attachable = computed(() => {
    const t = this.task();
    return t?.clientId ? this.data.documents().filter((d) => d.clientId === t.clientId && !t.documentIds.includes(d.id)).slice(0, 100) : [];
  });
  protected readonly history = computed(() => [...(this.task()?.history ?? [])].reverse());

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
  protected done(t: Task): number {
    return t.checklist.filter((c) => c.done).length;
  }
  protected addItem(id: string): void {
    this.ts.addCheck(id, this.newItem());
    this.newItem.set('');
  }
  protected send(id: string): void {
    this.ts.addComment(id, this.comment());
    this.comment.set('');
  }
  protected attachExisting(id: string, e: Event): void {
    const sel = e.target as HTMLSelectElement;
    if (sel.value) this.ts.attach(id, sel.value);
    sel.value = '';
  }
  protected upload(t: Task, e: Event): void {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !t.clientId) return;
    const doc = this.wf.uploadDocument({
      clientId: t.clientId,
      name: file.name,
      sizeKb: Math.max(1, Math.round(file.size / 1024)),
      mime: file.type || 'application/octet-stream',
      source: 'office',
      blobUrl: URL.createObjectURL(file),
    });
    this.ts.attach(t.id, doc.id);
    this.toast.success('tasks.toast.uploaded', { name: file.name });
    input.value = '';
  }
  protected historyText(h: Task['history'][number]): string {
    const params = { ...h.params };
    if (h.key === 'statusChanged' && params['status']) params['status'] = this.ts.statusLabel(params['status'] as TaskStatus);
    return this.ts.i18nT('taskHistory.' + h.key, params);
  }
}
