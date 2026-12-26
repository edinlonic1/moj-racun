import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

interface Seg { text: string; bold: boolean }
interface MdBlock { list: boolean; items: Seg[][] }

/** Markdown-lite renderer: **bold** and "- " lists. Built from text nodes only (no innerHTML). */
@Component({
  selector: 'app-md',
  template: `
    @for (b of blocks(); track $index) {
      @if (b.list) {
        <ul class="list-disc pl-5 space-y-1 my-1.5">
          @for (it of b.items; track $index) { <li>@for (s of it; track $index) { @if (s.bold) { <strong>{{ s.text }}</strong> } @else { {{ s.text }} } }</li> }
        </ul>
      } @else {
        @for (it of b.items; track $index) { <p class="my-1">@for (s of it; track $index) { @if (s.bold) { <strong>{{ s.text }}</strong> } @else { {{ s.text }} } }</p> }
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MdTextComponent {
  readonly text = input.required<string>();
  protected readonly blocks = computed<MdBlock[]>(() => parse(this.text()));
}

export function parse(text: string): MdBlock[] {
  const out: MdBlock[] = [];
  for (const line of text.split('\n')) {
    const list = /^\s*[-*] /.test(line);
    const segs = segments(list ? line.replace(/^\s*[-*] /, '') : line);
    const last = out.at(-1);
    if (last && last.list === list) last.items.push(segs);
    else out.push({ list, items: [segs] });
  }
  return out;
}

function segments(s: string): Seg[] {
  return s
    .split(/\*\*(.+?)\*\*/g)
    .map((text, i) => ({ text, bold: i % 2 === 1 }))
    .filter((x) => x.text);
}
