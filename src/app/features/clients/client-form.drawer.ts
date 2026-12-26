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
} from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';
import { addDays, today } from '../../core/data/dates';
import { DemoStore, newId } from '../../core/data/demo-store';
import {
  AccountingService,
  Client,
  CompanySize,
  Contract,
  Industry,
  LegalForm,
} from '../../core/data/models';
import { parseMoney } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { DrawerComponent } from '../../shared/ui/primitives';
import { JIB_RE, PDV_RE, centsToInput } from './client-logic';

export const INDUSTRIES: Industry[] = [
  'trade', 'construction', 'food', 'energy', 'consulting', 'it',
  'agriculture', 'tourism', 'manufacturing', 'transport', 'healthcare', 'wood',
];
export const LEGAL_FORMS: LegalForm[] = ['doo', 'dd', 'sp', 'obrt', 'udruzenje', 'zadruga'];
export const SIZES: CompanySize[] = ['micro', 'small', 'medium', 'large'];
export const SERVICES: AccountingService[] = [
  'bookkeeping', 'payroll', 'vat', 'annual_statements', 'consulting', 'grants',
];

function money(c: AbstractControl): ValidationErrors | null {
  const v = String(c.value ?? '');
  const cents = parseMoney(v);
  return cents === null || cents < 0 ? { amount: true } : null;
}
function optionalPdv(c: AbstractControl): ValidationErrors | null {
  const v = String(c.value ?? '').trim();
  return !v || PDV_RE.test(v) ? null : { pdv: true };
}

/** Add / edit client in a drawer. `client` null = create. */
@Component({
  selector: 'app-client-form-drawer',
  imports: [...I18N_PIPES, ReactiveFormsModule, DrawerComponent],
  templateUrl: './client-form.drawer.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClientFormDrawer {
  readonly open = model(false);
  readonly client = input<Client | null>(null);
  readonly saved = output<string>();

  private readonly store = inject(DemoStore);
  private readonly session = inject(SessionService);
  private readonly workflow = inject(WorkflowService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  protected readonly data = inject(ScopedData);

  protected readonly industries = INDUSTRIES;
  protected readonly legalForms = LEGAL_FORMS;
  protected readonly sizes = SIZES;
  protected readonly services = SERVICES;
  protected readonly submitted = signal(false);
  protected readonly isEdit = computed(() => !!this.client());
  protected readonly accountants = computed(() =>
    this.data.employees().filter((e) => e.role !== 'assistant'),
  );

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    legalForm: new FormControl<LegalForm>('doo', { nonNullable: true }),
    jib: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(JIB_RE)],
    }),
    vatNumber: new FormControl('', { nonNullable: true, validators: [optionalPdv] }),
    industry: new FormControl<Industry>('trade', { nonNullable: true }),
    size: new FormControl<CompanySize>('small', { nonNullable: true }),
    city: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    municipality: new FormControl('', { nonNullable: true }),
    canton: new FormControl('USK', { nonNullable: true }),
    address: new FormControl('', { nonNullable: true }),
    contactPerson: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    phone: new FormControl('', { nonNullable: true }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.email] }),
    monthlyFee: new FormControl('350,00', { nonNullable: true, validators: [Validators.required, money] }),
    accountantId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    employeesCount: new FormControl(1, { nonNullable: true, validators: [Validators.min(0)] }),
    foundedYear: new FormControl(new Date().getFullYear(), { nonNullable: true }),
    ownerGender: new FormControl<'f' | 'm'>('m', { nonNullable: true }),
    ownerAge: new FormControl(40, { nonNullable: true, validators: [Validators.min(18)] }),
    notes: new FormControl('', { nonNullable: true }),
    svc: new FormGroup(
      Object.fromEntries(
        SERVICES.map((s) => [s, new FormControl(s === 'bookkeeping', { nonNullable: true })]),
      ) as Record<AccountingService, FormControl<boolean>>,
    ),
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      this.submitted.set(false);
      const c = this.client();
      const svc = Object.fromEntries(
        SERVICES.map((s) => [s, c ? c.services.includes(s) : s === 'bookkeeping']),
      );
      this.form.reset({
        name: c?.name ?? '',
        legalForm: c?.legalForm ?? 'doo',
        jib: c?.jib ?? '',
        vatNumber: c?.vatNumber ?? '',
        industry: c?.industry ?? 'trade',
        size: c?.size ?? 'small',
        city: c?.city ?? '',
        municipality: c?.municipality ?? '',
        canton: c?.canton ?? 'USK',
        address: c?.address ?? '',
        contactPerson: c?.contactPerson ?? '',
        phone: c?.phone ?? '',
        email: c?.email ?? '',
        monthlyFee: c ? centsToInput(c.monthlyFee) : '350,00',
        accountantId: c?.accountantId ?? this.session.employeeId() ?? this.accountants()[0]?.id ?? '',
        employeesCount: c?.employeesCount ?? 1,
        foundedYear: c?.foundedYear ?? new Date().getFullYear(),
        ownerGender: c?.ownerGender ?? 'm',
        ownerAge: c?.ownerAge ?? 40,
        notes: c?.notes ?? '',
        svc,
      });
    });
  }

  protected invalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.invalid && (c.touched || this.submitted());
  }

  protected submit(): void {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const services = SERVICES.filter((s) => v.svc[s]);
    const fee = parseMoney(v.monthlyFee) ?? 0;
    const existing = this.client();
    const fields = {
      name: v.name.trim(),
      legalForm: v.legalForm,
      jib: v.jib,
      vatNumber: v.vatNumber.trim() || null,
      industry: v.industry,
      size: v.size,
      city: v.city.trim(),
      municipality: v.municipality.trim() || v.city.trim(),
      canton: v.canton.trim(),
      address: v.address.trim(),
      contactPerson: v.contactPerson.trim(),
      phone: v.phone.trim(),
      email: v.email.trim(),
      monthlyFee: fee,
      accountantId: v.accountantId,
      employeesCount: v.employeesCount,
      foundedYear: v.foundedYear,
      ownerGender: v.ownerGender,
      ownerAge: v.ownerAge,
      notes: v.notes,
      services,
    };
    if (existing) {
      this.store.update('clients', (list) =>
        list.map((c) => (c.id === existing.id ? { ...c, ...fields } : c)),
      );
      this.workflow.audit('client.edit', fields.name);
      this.toast.success('clients.toast.updated', { name: fields.name });
      this.open.set(false);
      this.saved.emit(existing.id);
      return;
    }
    const id = newId('c');
    const t = today();
    const client: Client = {
      id,
      officeId: this.session.officeId(),
      entity: 'FBiH',
      status: 'onboarding',
      annualRevenue: 0,
      tags: [],
      createdAt: t,
      ...fields,
    };
    const contract: Contract = {
      id: newId('ct'),
      clientId: id,
      number: `UG-${t.slice(0, 4)}-${String(this.data.contracts().length + 1).padStart(3, '0')}`,
      title: this.i18n.t('clients.contractTitle'),
      startDate: t,
      endDate: null,
      monthlyFee: fee,
      services,
      status: 'draft',
    };
    this.store.patch((s) => ({ clients: [...s.clients, client], contracts: [...s.contracts, contract] }));
    this.workflow.logActivity('client_added', id, {});
    const task = this.workflow.createTask({
      clientId: id,
      title: this.i18n.t('clients.onboarding.title', { name: client.name }),
      description: this.i18n.t('clients.onboarding.description'),
      assigneeId: client.accountantId,
      priority: 'medium',
      dueDate: addDays(t, 14),
      source: 'manual',
    });
    const steps = ['contract', 'poa', 'documents', 'bank', 'portal'];
    this.store.update('tasks', (list) =>
      list.map((x) =>
        x.id === task.id
          ? {
              ...x,
              checklist: steps.map((s) => ({
                id: newId('ck'),
                label: this.i18n.t('clients.onboarding.step.' + s),
                done: false,
              })),
            }
          : x,
      ),
    );
    this.workflow.audit('client.create', client.name);
    this.toast.success('clients.toast.created', { name: client.name });
    this.open.set(false);
    this.saved.emit(id);
    void this.router.navigate(['/clients', id]);
  }
}
