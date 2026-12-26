import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { SessionService } from '../../core/auth/session.service';
import { today } from '../../core/data/dates';
import { JournalEntry, JournalLine } from '../../core/data/models';
import { parseMoney } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { ModalComponent, NoticeComponent } from '../../shared/ui/primitives';
import { AccountPickerComponent } from './account-picker';
import { AccountingService, EntryInput } from './accounting.service';
import { EntryError, lineTotals } from './accounting.logic';

type LineGroup = FormGroup<{
  accountCode: FormControl<string>;
  debit: FormControl<string>;
  credit: FormControl<string>;
  description: FormControl<string>;
}>;

const toText = (c: number) => (c ? (c / 100).toFixed(2).replace('.', ',') : '');

/** Create / edit a draft journal entry (also used pre-filled for "Correct"). */
@Component({
  selector: 'app-journal-editor',
  imports: [
    ...I18N_PIPES,
    ReactiveFormsModule,
    ModalComponent,
    NoticeComponent,
    IconComponent,
    AccountPickerComponent,
  ],
  template: `
    <app-modal
      [(open)]="open"
      size="xl"
      [title]="(draft()?.id ? 'accounting.journal.editEntry' : 'accounting.journal.newEntry') | t"
      [subtitle]="'accounting.journal.editorHint' | t"
    >
      <form [formGroup]="form" class="space-y-4" (ngSubmit)="save(false)">
        <div class="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label class="label" for="je-client">{{ 'common.client' | t }}</label>
            <select id="je-client" class="select" formControlName="clientId">
              @for (c of clients(); track c.id) {
                <option [value]="c.id">{{ c.name }}</option>
              }
            </select>
          </div>
          <div>
            <label class="label" for="je-date">{{ 'common.date' | t }}</label>
            <input
              id="je-date"
              class="input"
              type="date"
              formControlName="date"
              [class.invalid]="submitted() && form.controls.date.invalid"
            />
          </div>
          <div class="md:col-span-2">
            <label class="label" for="je-desc">{{ 'common.description' | t }}</label>
            <input
              id="je-desc"
              class="input"
              formControlName="description"
              [class.invalid]="submitted() && form.controls.description.invalid"
            />
            @if (submitted() && form.controls.description.invalid) {
              <div class="field-error">{{ 'common.required' | t }}</div>
            }
          </div>
        </div>

        <div class="border border-line rounded-lg overflow-visible">
          <table class="table">
            <thead>
              <tr>
                <th class="w-8">#</th>
                <th class="min-w-64">{{ 'accounting.account' | t }}</th>
                <th>{{ 'common.description' | t }}</th>
                <th class="w-36 num">{{ 'common.debit' | t }}</th>
                <th class="w-36 num">{{ 'common.credit' | t }}</th>
                <th class="w-10"></th>
              </tr>
            </thead>
            <tbody formArrayName="lines">
              @for (g of lines.controls; track g; let i = $index) {
                <tr [formGroupName]="i">
                  <td class="text-muted tabular">{{ i + 1 }}</td>
                  <td>
                    <app-account-picker
                      [value]="g.controls.accountCode.value"
                      (valueChange)="setAccount(g, $event)"
                      [label]="('accounting.account' | t) + ' ' + (i + 1)"
                      [invalid]="
                        submitted() && !g.controls.accountCode.value && !!parsed()[i] && !isBlank(i)
                      "
                    />
                  </td>
                  <td>
                    <input
                      class="input"
                      formControlName="description"
                      [attr.aria-label]="'common.description' | t"
                    />
                  </td>
                  <td>
                    <input
                      class="input text-right tabular"
                      inputmode="decimal"
                      formControlName="debit"
                      placeholder="0,00"
                      [attr.aria-label]="'common.debit' | t"
                      (input)="side(g, 'debit')"
                      [class.invalid]="badAmount(g.controls.debit.value)"
                    />
                  </td>
                  <td>
                    <input
                      class="input text-right tabular"
                      inputmode="decimal"
                      formControlName="credit"
                      placeholder="0,00"
                      [attr.aria-label]="'common.credit' | t"
                      (input)="side(g, 'credit')"
                      [class.invalid]="badAmount(g.controls.credit.value)"
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      class="btn-icon size-8"
                      [attr.aria-label]="'common.delete' | t"
                      (click)="removeLine(i)"
                      [disabled]="lines.length <= 2"
                    >
                      <app-icon name="trash-2" [size]="15" />
                    </button>
                  </td>
                </tr>
              }
            </tbody>
            <tfoot>
              <tr class="font-semibold bg-surface-2">
                <td></td>
                <td colspan="2">
                  <button type="button" class="btn btn-ghost btn-sm" (click)="addLine()">
                    <app-icon name="plus" [size]="14" />{{ 'accounting.journal.addLine' | t }}
                  </button>
                </td>
                <td class="num">{{ totals().debit | money }}</td>
                <td class="num">{{ totals().credit | money }}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3">
          <div
            class="text-[13px]"
            [class.text-success]="totals().difference === 0 && totals().debit > 0"
            [class.text-danger]="totals().difference !== 0"
          >
            {{ 'accounting.journal.difference' | t }}:
            <span class="tabular font-semibold">{{ totals().difference | money }}</span>
          </div>
        </div>

        @if (showErrors() && errors().length) {
          <app-notice tone="danger">
            <ul class="list-disc pl-4">
              @for (e of errors(); track e) {
                <li>{{ 'accounting.err.' + e | t }}</li>
              }
            </ul>
          </app-notice>
        }
      </form>
      <div footer class="contents">
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">
          {{ 'common.cancel' | t }}
        </button>
        <button type="button" class="btn btn-secondary" (click)="save(false)">
          <app-icon name="save" [size]="15" />{{ 'accounting.journal.saveDraft' | t }}
        </button>
        @if (session.allowed('journal.post')) {
          <button type="button" class="btn btn-primary" (click)="save(true)">
            <app-icon name="check" [size]="15" />{{ 'accounting.journal.saveAndPost' | t }}
          </button>
        }
      </div>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JournalEditorComponent {
  protected readonly session = inject(SessionService);
  private readonly svc = inject(AccountingService);
  private readonly toast = inject(ToastService);
  private readonly data = inject(ScopedData);

  readonly open = model(false);
  /** Existing draft (has id) or a pre-filled template (no id). */
  readonly draft = input<EntryInput | null>(null);
  readonly defaultClientId = input('');
  readonly saved = output<JournalEntry>();

  protected readonly clients = this.data.activeClients;
  protected readonly submitted = signal(false);
  protected readonly showErrors = signal(false);

  readonly form = new FormGroup({
    clientId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    date: new FormControl(today(), { nonNullable: true, validators: Validators.required }),
    description: new FormControl('', { nonNullable: true, validators: Validators.required }),
    lines: new FormArray<LineGroup>([]),
  });
  protected get lines(): FormArray<LineGroup> {
    return this.form.controls.lines;
  }
  private readonly version = signal(0);

  protected readonly parsed = computed<JournalLine[]>(() => {
    this.version();
    return this.lines.controls.map((g) => ({
      accountCode: g.controls.accountCode.value,
      debit: parseMoney(g.controls.debit.value) ?? 0,
      credit: parseMoney(g.controls.credit.value) ?? 0,
      description: g.controls.description.value,
    }));
  });
  protected readonly totals = computed(() => lineTotals(this.parsed()));
  protected readonly errors = computed<EntryError[]>(() => {
    this.version();
    const anyBad = this.lines.controls.some(
      (g) => this.badAmount(g.controls.debit.value) || this.badAmount(g.controls.credit.value),
    );
    const e = this.svc.validate(this.parsed());
    return anyBad && !e.includes('noAmount') ? [...e, 'noAmount'] : e;
  });

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.version.update((v) => v + 1));
    effect(() => {
      if (this.open()) untracked(() => this.reset());
    });
  }

  private newLine(l?: Partial<JournalLine>): LineGroup {
    return new FormGroup({
      accountCode: new FormControl(l?.accountCode ?? '', { nonNullable: true }),
      debit: new FormControl(toText(l?.debit ?? 0), { nonNullable: true }),
      credit: new FormControl(toText(l?.credit ?? 0), { nonNullable: true }),
      description: new FormControl(l?.description ?? '', { nonNullable: true }),
    });
  }

  private reset(): void {
    const d = this.draft();
    this.submitted.set(false);
    this.showErrors.set(false);
    this.form.patchValue({
      clientId: d?.clientId ?? (this.defaultClientId() || this.clients()[0]?.id || ''),
      date: d?.date ?? today(),
      description: d?.description ?? '',
    });
    this.form.controls.clientId[d?.id ? 'disable' : 'enable']();
    this.lines.clear();
    const src = d?.lines?.length ? d.lines : [{}, {}];
    src.forEach((l) => this.lines.push(this.newLine(l)));
    this.version.update((v) => v + 1);
  }

  protected setAccount(g: LineGroup, code: string): void {
    g.controls.accountCode.setValue(code);
  }
  protected isBlank(i: number): boolean {
    const l = this.parsed()[i];
    return !l.accountCode && !l.debit && !l.credit;
  }
  protected badAmount(v: string): boolean {
    return v.trim() !== '' && parseMoney(v) === null;
  }
  /** One side per line: typing in one column clears the other. */
  protected side(g: LineGroup, col: 'debit' | 'credit'): void {
    const other = col === 'debit' ? g.controls.credit : g.controls.debit;
    if (g.controls[col].value.trim() && other.value) other.setValue('');
  }
  protected addLine(): void {
    this.lines.push(this.newLine());
  }
  protected removeLine(i: number): void {
    if (this.lines.length > 2) this.lines.removeAt(i);
  }

  protected save(post: boolean): void {
    this.submitted.set(true);
    if (this.form.invalid) return;
    this.showErrors.set(post);
    const bad = this.lines.controls.some(
      (g) => this.badAmount(g.controls.debit.value) || this.badAmount(g.controls.credit.value),
    );
    if (bad) {
      this.showErrors.set(true);
      return;
    }
    if (post && this.errors().length) return;
    const raw = this.form.getRawValue();
    const entry = this.svc.saveDraft({
      id: this.draft()?.id,
      clientId: raw.clientId,
      date: raw.date,
      description: raw.description.trim(),
      lines: this.parsed(),
      source: this.draft()?.source,
    });
    if (post) {
      const err = this.svc.post(entry.id);
      if (err.length) {
        this.showErrors.set(true);
        return;
      }
      this.toast.success('accounting.journal.posted', { number: entry.number });
    } else {
      this.toast.success('accounting.journal.draftSaved', { number: entry.number });
    }
    this.open.set(false);
    this.saved.emit(entry);
  }
}
