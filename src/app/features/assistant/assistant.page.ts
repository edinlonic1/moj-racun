import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';
import { addDays, today } from '../../core/data/dates';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService, ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { AvatarComponent, NoticeComponent } from '../../shared/ui/primitives';
import { IconComponent } from '../../shared/ui/icon';
import { ConversationStore, ChatMessage } from './conversation.store';
import { ASSISTANT_PROVIDER } from './engine/simulated-provider';
import { ActionSuggestion, Block, Intent } from './engine/types';
import { MdTextComponent } from './md-text';

const PROMPT_INTENTS: Exclude<Intent, 'unknown'>[] = [
  'missing_documents', 'overdue_tasks', 'unprocessed', 'financial_summary', 'grants', 'tax_deadlines', 'least_profitable', 'recent_activity',
];
const CHARS_PER_TICK = 7;
const TICK_MS = 16;

/** Reveal blocks progressively: text types out, other blocks appear once the preceding text is complete. */
export function revealBlocks(blocks: Block[], chars: number): Block[] {
  let budget = chars;
  const out: Block[] = [];
  for (const b of blocks) {
    if (b.type === 'text') {
      if (budget <= 0) break;
      out.push(budget >= b.text.length ? b : { type: 'text', text: b.text.slice(0, budget) });
      budget -= b.text.length;
      if (budget < 0) break;
    } else out.push(b);
  }
  return out;
}

@Component({
  selector: 'app-assistant-page',
  imports: [...I18N_PIPES, FormsModule, RouterLink, IconComponent, AvatarComponent, NoticeComponent, MdTextComponent],
  template: `
    <div class="page !py-4 h-[calc(100dvh-4rem)] min-h-[560px]">
      <div class="card h-full flex overflow-hidden">
        <!-- conversations -->
        <aside class="w-64 shrink-0 border-r border-line bg-surface-2 flex-col hidden md:flex" [class.!flex]="listOpen()" [class.absolute]="listOpen()" [class.z-20]="listOpen()" [class.h-full]="listOpen()">
          <div class="p-3 border-b border-line">
            <button type="button" class="btn btn-primary w-full" (click)="newChat()"><app-icon name="plus" />{{ 'assistant.newChat' | t }}</button>
          </div>
          <ul class="flex-1 overflow-y-auto p-2 space-y-0.5">
            @for (c of store.list(); track c.id) {
              <li class="group flex items-center rounded-lg" [class.bg-accent-soft]="c.id === activeId()">
                <button type="button" class="flex-1 min-w-0 text-left px-3 py-2" (click)="select(c.id)">
                  <div class="text-[13px] font-medium truncate" [class.text-accent]="c.id === activeId()">{{ c.title || ('assistant.untitled' | t) }}</div>
                  <div class="text-[11px] text-subtle">{{ c.updatedAt | ago }}</div>
                </button>
                <button type="button" class="btn-icon size-7 opacity-0 group-hover:opacity-100 focus:opacity-100" [attr.aria-label]="'common.delete' | t" (click)="remove(c.id)"><app-icon name="trash-2" [size]="14" /></button>
              </li>
            } @empty {
              <li class="px-3 py-6 text-xs text-subtle text-center">{{ 'assistant.noChats' | t }}</li>
            }
          </ul>
        </aside>

        <!-- chat -->
        <section class="flex-1 min-w-0 flex flex-col">
          <header class="px-4 py-3 border-b border-line flex flex-wrap items-center gap-3">
            <button type="button" class="btn-icon md:hidden" [attr.aria-label]="'assistant.conversations' | t" (click)="listOpen.update(v => !v)"><app-icon name="menu" /></button>
            <span class="inline-flex size-8 items-center justify-center rounded-lg bg-accent-soft text-accent"><app-icon name="sparkles" [size]="16" /></span>
            <div class="min-w-0">
              <h1 class="text-[15px] font-semibold leading-tight">{{ 'assistant.title' | t }}</h1>
              <span class="badge badge-demo mt-0.5"><app-icon name="info" [size]="11" />{{ 'assistant.simulatedBadge' | t }}</span>
            </div>
            <label class="ml-auto flex items-center gap-2 text-xs text-muted">{{ 'assistant.context' | t }}
              <select class="select w-56" [attr.aria-label]="'assistant.context' | t" [ngModel]="clientId() ?? ''" (ngModelChange)="setContext($event)">
                <option value="">{{ 'assistant.contextOffice' | t }}</option>
                @for (c of data.activeClients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
              </select>
            </label>
          </header>

          <div #scroller class="flex-1 overflow-y-auto px-4 py-5 space-y-5" aria-live="polite">
            @if (messages().length === 0) {
              <div class="max-w-2xl mx-auto text-center pt-6">
                <span class="inline-flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-accent"><app-icon name="sparkles" [size]="24" /></span>
                <h2 class="mt-3 text-lg font-semibold">{{ 'assistant.welcome' | t: { name: firstName() } }}</h2>
                <p class="mt-1 text-[13px] text-muted">{{ 'assistant.welcomeText' | t }}</p>
                <div class="mt-5 grid gap-2 sm:grid-cols-2 text-left">
                  @for (p of prompts; track p) {
                    <button type="button" class="card px-3.5 py-3 text-[13px] hover:border-accent hover:bg-accent-soft/40 transition-colors flex items-start gap-2" (click)="sendPrompt(p)">
                      <app-icon name="arrow-up-right" [size]="14" class="text-accent mt-0.5 shrink-0" />{{ 'assistant.prompts.' + p | t }}</button>
                  }
                </div>
                <div class="mt-5 text-left"><app-notice tone="info">{{ 'assistant.productionNote' | t }}</app-notice></div>
              </div>
            }
            @for (m of messages(); track m.id) {
              @if (m.role === 'user') {
                <div class="flex justify-end gap-2.5">
                  <div class="max-w-[78%] rounded-2xl rounded-br-md bg-accent text-white px-4 py-2.5 text-[13.5px] whitespace-pre-wrap">{{ m.text }}</div>
                  <app-avatar [name]="session.user().name" [size]="28" />
                </div>
              } @else {
                <div class="flex gap-2.5">
                  <span class="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent mt-0.5"><app-icon name="sparkles" [size]="15" /></span>
                  <div class="min-w-0 max-w-[88%] space-y-3">
                    @for (b of visible(m); track $index) {
                      @switch (b.type) {
                        @case ('text') { <div class="rounded-2xl rounded-tl-md bg-surface-2 border border-line px-4 py-2.5 text-[13.5px] leading-relaxed"><app-md [text]="b.text" /></div> }
                        @case ('table') {
                          <div class="rounded-xl border border-line overflow-x-auto bg-surface">
                            <table class="table">
                              <thead><tr>@for (c of b.columns; track $index) { <th [class.text-right]="c.right">{{ c.label }}</th> }</tr></thead>
                              <tbody>
                                @for (r of b.rows; track $index) {
                                  <tr>@for (cell of r.cells; track $index) {
                                    <td [class.num]="b.columns[$index].right">
                                      @if ($index === 0 && r.link) { <a [routerLink]="r.link" class="font-medium text-accent hover:underline">{{ cell }}</a> } @else { {{ cell }} }
                                    </td> }</tr>
                                }
                              </tbody>
                            </table>
                          </div>
                        }
                        @case ('refs') {
                          <div class="flex flex-wrap gap-2">
                            @for (r of b.items; track r.link) {
                              <a [routerLink]="r.link" class="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs hover:border-accent">
                                <app-icon [name]="refIcon[r.kind]" [size]="14" class="text-accent" /><span class="font-medium">{{ r.label }}</span>@if (r.meta) { <span class="text-subtle">{{ r.meta }}</span> }</a>
                            }
                          </div>
                        }
                        @case ('actions') {
                          <div class="flex flex-wrap gap-2">
                            @for (a of b.items; track $index) {
                              <button type="button" class="btn btn-secondary btn-sm" [disabled]="done().has(m.id + ':' + $index)" (click)="run(a, m.id + ':' + $index)">
                                <app-icon [name]="done().has(m.id + ':' + $index) ? 'check' : a.icon" [size]="14" />{{ a.label }}</button>
                            }
                          </div>
                        }
                      }
                    }
                  </div>
                </div>
              }
            }
            @if (busy()) {
              <div class="flex gap-2.5" role="status" [attr.aria-label]="'assistant.typing' | t">
                <span class="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent"><app-icon name="sparkles" [size]="15" /></span>
                <div class="rounded-2xl rounded-tl-md bg-surface-2 border border-line px-4 py-3 flex items-center gap-1.5">
                  <span class="size-1.5 rounded-full bg-subtle animate-bounce"></span>
                  <span class="size-1.5 rounded-full bg-subtle animate-bounce [animation-delay:150ms]"></span>
                  <span class="size-1.5 rounded-full bg-subtle animate-bounce [animation-delay:300ms]"></span>
                </div>
              </div>
            }
          </div>

          <footer class="border-t border-line p-3 space-y-2.5">
            @if (messages().length > 0) {
              <div class="flex gap-2 overflow-x-auto pb-0.5">
                @for (p of prompts; track p) {
                  <button type="button" class="chip shrink-0" [disabled]="busy()" (click)="sendPrompt(p)">{{ 'assistant.prompts.' + p | t }}</button>
                }
              </div>
            }
            <form class="flex items-end gap-2" (ngSubmit)="send(draft())">
              <textarea class="textarea !min-h-11 !h-11 max-h-32 resize-none" name="q" rows="1" [attr.aria-label]="'assistant.placeholder' | t" [placeholder]="'assistant.placeholder' | t"
                [ngModel]="draft()" (ngModelChange)="draft.set($event)" (keydown.enter)="onEnter($event)"></textarea>
              <button type="submit" class="btn btn-primary h-11" [disabled]="busy() || !draft().trim()"><app-icon name="send" />{{ 'assistant.send' | t }}</button>
            </form>
            <p class="text-[11px] text-subtle">{{ 'assistant.disclaimer' | t }}</p>
          </footer>
        </section>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssistantPage {
  protected readonly store = inject(ConversationStore);
  protected readonly data = inject(ScopedData);
  protected readonly session = inject(SessionService);
  private readonly provider = inject(ASSISTANT_PROVIDER);
  private readonly wf = inject(WorkflowService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  protected readonly prompts = PROMPT_INTENTS;
  protected readonly refIcon = { client: 'building-2', document: 'file-text', task: 'list-checks', grant: 'gift' } as const;
  protected readonly activeId = signal<string | null>(null);
  protected readonly draftClient = signal<string | null>(null);
  protected readonly draft = signal('');
  protected readonly busy = signal(false);
  protected readonly listOpen = signal(false);
  protected readonly done = signal<ReadonlySet<string>>(new Set());
  private readonly revealId = signal<string | null>(null);
  private readonly revealChars = signal(0);
  private timer: ReturnType<typeof setInterval> | null = null;

  protected readonly active = computed(() => this.store.list().find((c) => c.id === this.activeId()));
  protected readonly messages = computed<ChatMessage[]>(() => this.active()?.messages ?? []);
  protected readonly clientId = computed(() => (this.active() ? (this.active()?.clientId ?? null) : this.draftClient()));
  protected readonly firstName = computed(() => this.session.user().name.split(' ')[0]);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopReveal());
    effect(() => {
      this.messages();
      this.revealChars();
      this.busy();
      const el = this.scroller()?.nativeElement;
      if (el) queueMicrotask(() => (el.scrollTop = el.scrollHeight));
    });
  }

  protected visible(m: ChatMessage): Block[] {
    const blocks = m.blocks ?? [];
    return m.id === this.revealId() ? revealBlocks(blocks, this.revealChars()) : blocks;
  }

  protected newChat(): void {
    this.activeId.set(null);
    this.listOpen.set(false);
  }
  protected select(id: string): void {
    this.activeId.set(id);
    this.listOpen.set(false);
  }
  protected async remove(id: string): Promise<void> {
    const ok = await this.confirm.ask({ titleKey: 'assistant.confirm.title', messageKey: 'assistant.confirm.message', confirmKey: 'common.delete', danger: true });
    if (!ok) return;
    this.store.remove(id);
    if (this.activeId() === id) this.activeId.set(null);
  }
  protected setContext(value: string): void {
    const id = value || null;
    const a = this.active();
    if (a) this.store.setClient(a.id, id);
    else this.draftClient.set(id);
  }
  protected sendPrompt(intent: string): void {
    void this.send(this.i18n.t('assistant.prompts.' + intent));
  }
  protected onEnter(e: Event): void {
    const ev = e as KeyboardEvent;
    if (ev.shiftKey) return;
    ev.preventDefault();
    this.send(this.draft());
  }

  protected async send(raw: string): Promise<void> {
    const text = raw.trim();
    if (!text || this.busy()) return;
    let conv = this.active();
    if (!conv) {
      conv = this.store.create(this.draftClient());
      this.activeId.set(conv.id);
    }
    const id = conv.id;
    const clientId = conv.clientId;
    this.draft.set('');
    this.store.append(id, { role: 'user', text });
    this.busy.set(true);
    try {
      const answer = await this.provider.ask(text, { clientId });
      const msg = this.store.append(id, { role: 'assistant', blocks: answer.blocks });
      this.startReveal(msg.id);
    } catch {
      this.store.append(id, { role: 'assistant', blocks: [{ type: 'text', text: this.i18n.t('assistant.error') }] });
    } finally {
      this.busy.set(false);
    }
  }

  private startReveal(id: string): void {
    this.stopReveal();
    this.revealId.set(id);
    this.revealChars.set(0);
    this.timer = setInterval(() => {
      this.revealChars.update((n) => n + CHARS_PER_TICK);
      const blocks = this.messages().find((m) => m.id === id)?.blocks ?? [];
      const total = blocks.reduce((s, b) => s + (b.type === 'text' ? b.text.length : 0), 0);
      if (this.revealChars() >= total) this.stopReveal();
    }, TICK_MS);
  }
  private stopReveal(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.revealId.set(null);
  }

  protected run(a: ActionSuggestion, key: string): void {
    switch (a.kind) {
      case 'navigate':
        void this.router.navigateByUrl(a.link);
        return;
      case 'createTask':
        this.wf.createTask({
          clientId: a.clientId,
          title: a.title,
          description: a.description,
          assigneeId: this.session.employeeId() ?? this.data.employees()[0]?.id ?? '',
          priority: 'medium',
          dueDate: addDays(today(), 2),
          source: 'manual',
        });
        this.toast.success('assistant.toast.taskCreated');
        break;
      case 'requestDocuments':
        for (const id of a.clientIds) this.wf.requestDocument(id, a.title, a.category, addDays(today(), 7));
        this.toast.success('assistant.toast.requestsSent', { n: a.clientIds.length });
        break;
    }
    this.done.update((s) => new Set(s).add(key));
  }
}
