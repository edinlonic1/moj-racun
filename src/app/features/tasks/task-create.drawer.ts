import { ChangeDetectionStrategy, Component, effect, inject, model, output } from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SessionService } from '../../core/auth/session.service';
import { addDays, today } from '../../core/data/dates';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent } from '../../shared/ui/icon';
import { DrawerComponent } from '../../shared/ui/primitives';
import { PRIORITIES } from './tasks.logic';
import { TasksService } from './tasks.service';

@Component({
  selector: 'app-task-create-drawer',
  imports: [...I18N_PIPES, ReactiveFormsModule, DrawerComponent, IconComponent],
  template: `
    <app-drawer [(open)]="open" [title]="'tasks.new' | t" [subtitle]="'tasks.newHint' | t">
      <form id="task-new" [formGroup]="form" (ngSubmit)="submit()" class="space-y-4">
        <div>
          <label class="label" for="tn-title">{{ 'tasks.col.title' | t }} *</label>
          <input id="tn-title" class="input" formControlName="title" [class.invalid]="bad('title')" />
          @if (bad('title')) { <div class="field-error">{{ 'common.required' | t }}</div> }
        </div>
        <div>
          <label class="label" for="tn-desc">{{ 'common.description' | t }}</label>
          <textarea id="tn-desc" class="textarea" rows="3" formControlName="description"></textarea>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="label" for="tn-client">{{ 'common.client' | t }}</label>
            <select id="tn-client" class="select" formControlName="clientId">
              <option value="">{{ 'tasks.noClient' | t }}</option>
              @for (c of data.activeClients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
            </select>
          </div>
          <div>
            <label class="label" for="tn-as">{{ 'common.assignee' | t }} *</label>
            <select id="tn-as" class="select" formControlName="assigneeId" [class.invalid]="bad('assigneeId')">
              @for (e of data.employees(); track e.id) { <option [value]="e.id">{{ e.name }}</option> }
            </select>
          </div>
          <div>
            <label class="label" for="tn-pr">{{ 'common.priority' | t }}</label>
            <select id="tn-pr" class="select" formControlName="priority">
              @for (p of priorities; track p) { <option [value]="p">{{ 'status.priority.' + p | t }}</option> }
            </select>
          </div>
          <div>
            <label class="label" for="tn-due">{{ 'common.dueDate' | t }} *</label>
            <input id="tn-due" type="date" class="input" formControlName="dueDate" [class.invalid]="bad('dueDate')" />
            @if (bad('dueDate')) { <div class="field-error">{{ 'common.required' | t }}</div> }
          </div>
        </div>
        <div>
          <div class="label">{{ 'tasks.checklist' | t }}</div>
          <div class="space-y-2" formArrayName="checklist">
            @for (c of checklist.controls; track $index) {
              <div class="flex gap-2">
                <input class="input" [formControlName]="$index" [attr.aria-label]="'tasks.checklistItem' | t" />
                <button type="button" class="btn-icon" [attr.aria-label]="'common.delete' | t" (click)="checklist.removeAt($index)"><app-icon name="x" /></button>
              </div>
            }
          </div>
          <button type="button" class="btn btn-ghost btn-sm mt-2" (click)="addItem()"><app-icon name="plus" /> {{ 'tasks.addItem' | t }}</button>
        </div>
      </form>
      <div footer class="contents">
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">{{ 'common.cancel' | t }}</button>
        <button type="submit" form="task-new" class="btn btn-primary">{{ 'common.create' | t }}</button>
      </div>
    </app-drawer>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskCreateDrawer {
  readonly open = model(false);
  readonly created = output<string>();
  protected readonly data = inject(ScopedData);
  private readonly session = inject(SessionService);
  private readonly wf = inject(WorkflowService);
  private readonly ts = inject(TasksService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  protected readonly priorities = PRIORITIES;

  protected readonly form = this.fb.nonNullable.group({
    title: ['', Validators.required],
    description: [''],
    clientId: [''],
    assigneeId: ['', Validators.required],
    priority: this.fb.nonNullable.control<'low' | 'medium' | 'high' | 'urgent'>('medium'),
    dueDate: [addDays(today(), 7), Validators.required],
    checklist: this.fb.nonNullable.array<string>([]),
  });
  protected get checklist(): FormArray {
    return this.form.controls.checklist;
  }

  constructor() {
    effect(() => {
      if (!this.open()) return;
      this.form.reset({
        title: '',
        description: '',
        clientId: '',
        assigneeId: this.session.employeeId() ?? this.data.employees()[0]?.id ?? '',
        priority: 'medium',
        dueDate: addDays(today(), 7),
      });
      this.checklist.clear();
    });
  }

  protected bad(name: 'title' | 'assigneeId' | 'dueDate'): boolean {
    const c = this.form.controls[name];
    return c.invalid && c.touched;
  }
  protected addItem(): void {
    this.checklist.push(this.fb.nonNullable.control(''));
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const task = this.wf.createTask({
      clientId: v.clientId || null,
      title: v.title.trim(),
      description: v.description,
      assigneeId: v.assigneeId,
      priority: v.priority,
      dueDate: v.dueDate,
      source: 'manual',
    });
    this.ts.addChecklistTo(task.id, (v.checklist as string[]).filter((x) => x.trim()));
    this.toast.success('tasks.toast.created');
    this.open.set(false);
    this.created.emit(task.id);
  }
}
