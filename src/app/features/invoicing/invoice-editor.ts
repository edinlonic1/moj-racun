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
import { addDays, today } from '../../core/data/dates';
import { Currency, Invoice, InvoiceLine } from '../../core/data/models';
import { convert, invoiceTotals, parseMoney } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { ModalComponent, NoticeComponent } from '../../shared/ui/primitives';
import { AccountPickerComponent } from '../accounting/account-picker';
import { InvoicingService } from './invoicing.service';
import { rulesOn } from './invoicing.logic';

type LineGroup = FormGroup<{
  description: FormControl<string>;
  quantity: FormControl<string>;
  unitPrice: FormControl<string>;
  vatRate: FormControl<number>;
  discountPct: FormControl<string>;
}>;

const num = (s: string): number | null => {
  const v = Number(s.trim().replace(',', '.'));
  return s.trim() !== '' && Number.isFinite(v) ? v : null;
};

@Component({
  selector: 'app-invoice-editor',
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
      [title]="(kind() === 'sales' ? (draft() ? 'invoicing.editor.editSales' : 'invoicing.editor.newSales') : (draft() ? 'invoicing.editor.editPurchase' : 'invoicing.editor.newPurchase')) | t"
    >
      <form [formGroup]="form" class="space-y-4" (ngSubmit)="save(false)">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label class="label" for="ie-client">{{ (kind() === 'sales' ? 'invoicing.issuer' : 'invoicing.receiver') | t }}</label>
            <select id="ie-client" class="select" formControlName="clientId" (change)="form.controls.partnerId.setValue('')">
              @for (c of clients(); track c.id) {
                <option [value]="c.id">{{ c.name }}</option>
              }
            </select>
          </div>
          <div class="md:col-span-2">
            <label class="label" for="ie-partner">{{ (kind() === 'sales' ? 'invoicing.customer' : 'invoicing.supplierLabel') | t }}</label>
            <div class="flex gap-2">
              <select id="ie-partner" class="select" formControlName="partnerId" [class.invalid]="submitted() && form.controls.partnerId.invalid">
                <option value="">{{ 'common.select' | t }}</option>
                @for (p of partners(); track p.id) {
                  <option [value]="p.id">{{ p.name }}</option>
                }
              </select>
              <button type="button" class="btn btn-secondary shrink-0" (click)="newPartnerOpen.set(!newPartnerOpen())">
                <app-icon name="user-plus" [size]="15" />{{ 'invoicing.addPartner' | t }}
              </button>
            </div>
            @if (submitted() && form.controls.partnerId.invalid) {
              <div class="field-error">{{ 'common.required' | t }}</div>
            }
          </div>
        </div>

        @if (newPartnerOpen()) {
          <div class="rounded-lg border border-line bg-surface-2 p-3 grid grid-cols-1 md:grid-cols-4 gap-3 items-end" [formGroup]="partnerForm">
            <div class="md:col-span-2">
              <label class="label" for="np-name">{{ 'common.name' | t }}</label>
              <input id="np-name" class="input" formControlName="name" [class.invalid]="partnerSubmitted() && partnerForm.controls.name.invalid" />
            </div>
            <div>
              <label class="label" for="np-jib">JIB</label>
              <input id="np-jib" class="input tabular" formControlName="jib" inputmode="numeric" [class.invalid]="partnerSubmitted() && partnerForm.controls.jib.invalid" />
              @if (partnerSubmitted() && partnerForm.controls.jib.invalid) {
                <div class="field-error">{{ 'common.invalidJib' | t }}</div>
              }
            </div>
            <div class="flex gap-2">
              <button type="button" class="btn btn-primary" (click)="addPartner()">{{ 'common.add' | t }}</button>
              <button type="button" class="btn btn-ghost" (click)="newPartnerOpen.set(false)">{{ 'common.cancel' | t }}</button>
            </div>
          </div>
        }

        <div class="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div>
            <label class="label">{{ 'invoicing.number' | t }}</label>
            @if (kind() === 'sales') {
              <div class="h-9 flex items-center px-3 rounded-lg bg-surface-3 text-[13px] tabular text-muted" [title]="'invoicing.numberAuto' | t">
                {{ draft()?.number ?? previewNumber() }}
              </div>
            } @else {
              <input class="input tabular" formControlName="number" [attr.aria-label]="'invoicing.number' | t" />
            }
          </div>
          <div>
            <label class="label" for="ie-issue">{{ 'invoicing.issueDate' | t }}</label>
            <input id="ie-issue" type="date" class="input" formControlName="issueDate" />
          </div>
          <div>
            <label class="label" for="ie-due">{{ 'invoicing.dueDate' | t }}</label>
            <input id="ie-due" type="date" class="input" formControlName="dueDate" [class.invalid]="dueBeforeIssue()" />
            @if (dueBeforeIssue()) {
              <div class="field-error">{{ 'invoicing.err.dueBeforeIssue' | t }}</div>
            }
          </div>
          <div>
            <label class="label" for="ie-cur">{{ 'common.currency' | t }}</label>
            <select id="ie-cur" class="select" formControlName="currency">
              <option value="BAM">BAM</option>
              <option value="EUR">EUR</option>
            </select>
          </div>
          @if (kind() === 'purchase') {
            <div>
              <label class="label">{{ 'invoicing.expenseAccount' | t }}</label>
              <app-account-picker [value]="form.controls.expenseAccount.value" (valueChange)="form.controls.expenseAccount.setValue($event)" />
            </div>
          }
        </div>

        @if (kind() === 'sales' && !hasVat()) {
          <app-notice tone="info">{{ 'invoicing.notVatPayer' | t }}</app-notice>
        }

        <div class="border border-line rounded-lg overflow-x-auto">
          <table class="table">
            <thead>
              <tr>
                <th class="min-w-64">{{ 'invoicing.line.description' | t }}</th>
                <th class="w-24 num">{{ 'invoicing.line.qty' | t }}</th>
                <th class="w-32 num">{{ 'invoicing.line.price' | t }}</th>
                <th class="w-24 num">{{ 'invoicing.line.discount' | t }}</th>
                <th class="w-24">{{ 'invoicing.line.vat' | t }}</th>
                <th class="w-32 num">{{ 'invoicing.line.net' | t }}</th>
                <th class="w-10"></th>
              </tr>
            </thead>
            <tbody formArrayName="lines">
              @for (g of lines.controls; track g; let i = $index) {
                <tr [formGroupName]="i">
                  <td>
                    <input class="input" formControlName="description" [attr.aria-label]="'invoicing.line.description' | t" [class.invalid]="submitted() && g.controls.description.invalid" />
                  </td>
                  <td><input class="input text-right tabular" inputmode="decimal" formControlName="quantity" [attr.aria-label]="'invoicing.line.qty' | t" [class.invalid]="submitted() && qtyBad(g)" /></td>
                  <td><input class="input text-right tabular" inputmode="decimal" formControlName="unitPrice" placeholder="0,00" [attr.aria-label]="'invoicing.line.price' | t" [class.invalid]="submitted() && priceBad(g)" /></td>
                  <td><input class="input text-right tabular" inputmode="decimal" formControlName="discountPct" [attr.aria-label]="'invoicing.line.discount' | t" [class.invalid]="submitted() && discBad(g)" /></td>
                  <td>
                    <select class="select" formControlName="vatRate" [attr.aria-label]="'invoicing.line.vat' | t">
                      @for (r of rates(); track r) {
                        <option [ngValue]="r">{{ r }}%</option>
                      }
                    </select>
                  </td>
                  <td class="num font-medium">{{ lineNet(i) | money: currency() }}</td>
                  <td>
                    <button type="button" class="btn-icon size-8" [attr.aria-label]="'common.delete' | t" [disabled]="lines.length <= 1" (click)="removeLine(i)">
                      <app-icon name="trash-2" [size]="15" />
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
          <div class="p-2 border-t border-line">
            <button type="button" class="btn btn-ghost btn-sm" (click)="addLine()"><app-icon name="plus" [size]="14" />{{ 'invoicing.addLine' | t }}</button>
          </div>
        </div>

        <div class="flex flex-wrap justify-between gap-4">
          <div class="flex-1 min-w-64 max-w-md">
            <label class="label" for="ie-note">{{ 'common.notes' | t }}</label>
            <textarea id="ie-note" class="textarea" formControlName="note"></textarea>
          </div>
          <div class="min-w-72 text-[13px]">
            <div class="flex justify-between py-0.5"><span class="text-muted">{{ 'invoicing.totalNet' | t }}</span><span class="tabular">{{ totals().net | money: currency() }}</span></div>
            @for (v of vatRows(); track v.rate) {
              <div class="flex justify-between py-0.5"><span class="text-muted">{{ 'invoicing.line.vat' | t }} {{ v.rate }}%</span><span class="tabular">{{ v.vat | money: currency() }}</span></div>
            }
            <div class="flex justify-between py-1.5 mt-1 border-t border-line text-[15px] font-bold"><span>{{ 'invoicing.totalGross' | t }}</span><span class="tabular">{{ totals().gross | money: currency() }}</span></div>
            @if (currency() === 'EUR') {
              <div class="flex justify-between text-xs text-muted"><span>{{ 'invoicing.bamEquivalent' | t }}</span><span class="tabular">{{ bamGross() | money }}</span></div>
            }
          </div>
        </div>
        @if (submitted() && totals().gross <= 0) {
          <div class="field-error">{{ 'invoicing.err.zeroTotal' | t }}</div>
        }
      </form>
      <div footer class="contents">
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">{{ 'common.cancel' | t }}</button>
        <button type="button" class="btn btn-secondary" (click)="save(false)"><app-icon name="save" [size]="15" />{{ 'invoicing.saveDraft' | t }}</button>
        @if (session.allowed('invoice.issue')) {
          <button type="button" class="btn btn-primary" (click)="save(true)">
            <app-icon name="send" [size]="15" />{{ (kind() === 'sales' ? 'invoicing.issue' : 'invoicing.book') | t }}
          </button>
        }
      </div>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InvoiceEditorComponent {
  protected readonly session = inject(SessionService);
  private readonly svc = inject(InvoicingService);
  private readonly data = inject(ScopedData);
  private readonly toast = inject(ToastService);

  readonly open = model(false);
  readonly kind = input.required<Invoice['kind']>();
  readonly draft = input<Invoice | null>(null);
  readonly defaultClientId = input('');
  readonly saved = output<Invoice>();

  protected readonly clients = this.data.activeClients;
  protected readonly submitted = signal(false);
  protected readonly newPartnerOpen = signal(false);
  protected readonly partnerSubmitted = signal(false);
  private readonly tick = signal(0);

  protected readonly form = new FormGroup({
    clientId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    partnerId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    number: new FormControl('', { nonNullable: true }),
    issueDate: new FormControl(today(), { nonNullable: true, validators: Validators.required }),
    dueDate: new FormControl(today(), { nonNullable: true, validators: Validators.required }),
    currency: new FormControl<Currency>('BAM', { nonNullable: true }),
    note: new FormControl('', { nonNullable: true }),
    expenseAccount: new FormControl('5390', { nonNullable: true }),
    lines: new FormArray<LineGroup>([]),
  });
  protected readonly partnerForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: Validators.required }),
    jib: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{13}$/)] }),
  });
  protected get lines(): FormArray<LineGroup> {
    return this.form.controls.lines;
  }

  protected readonly clientId = computed(() => (this.tick(), this.form.controls.clientId.value));
  protected readonly currency = computed<Currency>(() => (this.tick(), this.form.controls.currency.value));
  protected readonly partners = computed(() => {
    const cid = this.clientId();
    const want = this.kind() === 'sales' ? 'customer' : 'supplier';
    return this.data.partners().filter((p) => p.clientId === cid && p.kind === want);
  });
  protected readonly hasVat = computed(() => !!this.data.client(this.clientId())?.vatNumber);
  protected readonly rates = computed(() => {
    this.tick();
    const all = [...new Set(rulesOn(this.data.taxRules(), this.form.controls.issueDate.value).map((r) => r.rate))].sort((a, b) => b - a);
    return this.kind() === 'sales' && !this.hasVat() ? [0] : all;
  });
  protected readonly previewNumber = computed(() => {
    this.tick();
    const cid = this.clientId();
    return cid ? this.svc.previewNumber(cid, this.form.controls.issueDate.value) : '';
  });
  protected readonly parsed = computed<InvoiceLine[]>(() => {
    this.tick();
    return this.lines.controls.map((g) => ({
      description: g.controls.description.value.trim(),
      quantity: num(g.controls.quantity.value) ?? 0,
      unitPrice: parseMoney(g.controls.unitPrice.value) ?? 0,
      vatRate: g.controls.vatRate.value,
      discountPct: num(g.controls.discountPct.value) ?? 0,
    }));
  });
  protected readonly totals = computed(() => invoiceTotals(this.parsed()));
  protected readonly vatRows = computed(() =>
    Object.entries(this.totals().vatByRate)
      .map(([rate, vat]) => ({ rate: Number(rate), vat }))
      .sort((a, b) => b.rate - a.rate),
  );
  protected readonly bamGross = computed(() => convert(this.totals().gross, 'EUR', 'BAM'));
  protected readonly dueBeforeIssue = computed(
    () => (this.tick(), this.form.controls.dueDate.value < this.form.controls.issueDate.value),
  );

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.tick.update((n) => n + 1));
    effect(() => {
      if (this.open()) untracked(() => this.reset());
    });
  }

  private newLine(l?: InvoiceLine): LineGroup {
    const defaultRate = this.kind() === 'sales' && !this.hasVat() ? 0 : 17;
    return new FormGroup({
      description: new FormControl(l?.description ?? '', { nonNullable: true, validators: Validators.required }),
      quantity: new FormControl(l ? String(l.quantity).replace('.', ',') : '1', { nonNullable: true }),
      unitPrice: new FormControl(l ? (l.unitPrice / 100).toFixed(2).replace('.', ',') : '', { nonNullable: true }),
      vatRate: new FormControl(l?.vatRate ?? defaultRate, { nonNullable: true }),
      discountPct: new FormControl(l ? String(l.discountPct) : '0', { nonNullable: true }),
    });
  }

  private reset(): void {
    const d = this.draft();
    this.submitted.set(false);
    this.newPartnerOpen.set(false);
    this.partnerSubmitted.set(false);
    const cid = d?.clientId ?? (this.defaultClientId() || this.clients()[0]?.id || '');
    const issue = d?.issueDate ?? today();
    this.form.patchValue({
      clientId: cid,
      partnerId: d?.partnerId ?? '',
      number: d?.number ?? '',
      issueDate: issue,
      dueDate: d?.dueDate ?? addDays(issue, this.kind() === 'sales' ? 30 : 15),
      currency: d?.currency ?? 'BAM',
      note: d?.note ?? '',
      expenseAccount: '5390',
    });
    this.form.controls.clientId[d ? 'disable' : 'enable']();
    this.lines.clear();
    this.tick.update((n) => n + 1);
    (d?.lines.length ? d.lines : [undefined]).forEach((l) => this.lines.push(this.newLine(l)));
    this.tick.update((n) => n + 1);
  }

  protected qtyBad(g: LineGroup): boolean {
    const v = num(g.controls.quantity.value);
    return v === null || v <= 0;
  }
  protected priceBad(g: LineGroup): boolean {
    const v = parseMoney(g.controls.unitPrice.value);
    return v === null || v < 0;
  }
  protected discBad(g: LineGroup): boolean {
    const v = num(g.controls.discountPct.value);
    return v === null || v < 0 || v > 100;
  }
  protected lineNet(i: number): number {
    const l = this.parsed()[i];
    return l ? invoiceTotals([l]).net : 0;
  }
  protected addLine(): void {
    this.lines.push(this.newLine());
  }
  protected removeLine(i: number): void {
    if (this.lines.length > 1) this.lines.removeAt(i);
  }

  protected addPartner(): void {
    this.partnerSubmitted.set(true);
    if (this.partnerForm.invalid) return;
    const v = this.partnerForm.getRawValue();
    const p = this.svc.savePartner({
      clientId: this.clientId(),
      name: v.name.trim(),
      jib: v.jib,
      kind: this.kind() === 'sales' ? 'customer' : 'supplier',
      city: '',
      email: '',
    });
    this.form.controls.partnerId.setValue(p.id);
    this.partnerForm.reset();
    this.partnerSubmitted.set(false);
    this.newPartnerOpen.set(false);
    this.toast.success('common.created');
  }

  protected save(issue: boolean): void {
    this.submitted.set(true);
    const linesBad = this.lines.controls.some(
      (g) => g.controls.description.invalid || this.qtyBad(g) || this.priceBad(g) || this.discBad(g),
    );
    if (this.form.invalid || linesBad || this.dueBeforeIssue() || this.totals().gross <= 0) return;
    const v = this.form.getRawValue();
    const inv = this.svc.saveDraft({
      id: this.draft()?.id,
      clientId: v.clientId,
      kind: this.kind(),
      partnerId: v.partnerId,
      number: v.number,
      issueDate: v.issueDate,
      dueDate: v.dueDate,
      currency: v.currency,
      lines: this.parsed(),
      note: v.note,
    });
    if (issue) {
      const issued = this.svc.issue(inv.id, this.kind() === 'purchase' ? v.expenseAccount : undefined);
      if (!issued) return;
      this.toast.success(this.kind() === 'sales' ? 'invoicing.issued' : 'invoicing.booked', { number: inv.number });
      this.saved.emit(issued);
    } else {
      this.toast.success('invoicing.draftSaved', { number: inv.number });
      this.saved.emit(inv);
    }
    this.open.set(false);
  }
}
