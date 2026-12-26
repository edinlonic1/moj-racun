import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  inject,
  input,
  signal,
} from '@angular/core';

/**
 * Click-to-open menu. Content: <button trigger>…</button> and the panel body.
 * Closes on outside click, Escape, or when an element with [data-close] inside the panel is clicked.
 */
@Component({
  selector: 'app-dropdown',
  host: { class: 'relative inline-block' },
  template: `
    <div (click)="toggle()"><ng-content select="[trigger]" /></div>
    @if (open()) {
      <div
        class="absolute z-50 mt-2 card shadow-pop py-1.5 animate-in"
        [class.right-0]="align() === 'right'"
        [class.left-0]="align() === 'left'"
        [style.width.px]="width()"
        (click)="onPanelClick($event)"
        role="menu"
      >
        <ng-content />
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DropdownComponent {
  readonly align = input<'left' | 'right'>('right');
  readonly width = input(240);
  readonly open = signal(false);
  private readonly el = inject(ElementRef<HTMLElement>);

  toggle(): void {
    this.open.update((o) => !o);
  }

  onPanelClick(e: MouseEvent): void {
    if ((e.target as HTMLElement).closest('[data-close]')) this.open.set(false);
  }

  @HostListener('document:click', ['$event'])
  outside(e: MouseEvent): void {
    if (this.open() && !this.el.nativeElement.contains(e.target as Node)) this.open.set(false);
  }

  @HostListener('document:keydown.escape')
  esc(): void {
    this.open.set(false);
  }
}
