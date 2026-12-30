import { Directive, ElementRef, signal, viewChild } from '@angular/core';

/**
 * What the airport and gate fields have in common: a click empties the field and lists every choice,
 * typing narrows the list down, and the arrow keys, Enter and Escape work in it. The template marks the input `#field`, the
 * list `#list` and the row that Enter chooses `data-active`. Styles: airport-picker/airport-picker.css.
 */
@Directive()
export abstract class PickerField {
  readonly isOpen = signal(false);
  readonly typed = signal('');
  /** The id of the row that Enter chooses. */
  readonly active = signal('');

  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');

  /** The id of the row chosen now; empty for none. */
  protected abstract currentId(): string;
  /** What the field says while its list is closed. */
  abstract closedText(): string;
  /** The ids of the rows in the order shown, for the arrow keys. */
  protected abstract listedIds(): readonly string[];
  protected abstract emitChosen(id: string): void;

  /** The row to mark for what was typed. */
  protected bestMatch(): string {
    return this.listedIds()[0] ?? '';
  }

  open(): void {
    if (this.isOpen()) {
      return;
    }
    this.typed.set('');
    // At once, not at the next redraw: a key pressed right after the click would land in the old text.
    this.field().nativeElement.value = '';
    this.isOpen.set(true);
    this.activate(this.currentId());
  }

  close(): void {
    this.isOpen.set(false);
    this.field().nativeElement.value = this.closedText();
  }

  onInput(value: string): void {
    this.isOpen.set(true);
    this.typed.set(value);
    this.activate(value.trim() ? this.bestMatch() : this.currentId());
  }

  onKey(event: KeyboardEvent): void {
    if (event.isComposing) {
      return;
    }
    if (event.key === 'Escape' && this.isOpen()) {
      event.preventDefault();
      this.close();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!this.isOpen()) {
        this.open();
      } else if (this.active()) {
        this.choose(this.active());
      }
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.isOpen()) {
        this.open();
        return;
      }
      const ids = this.listedIds();
      if (ids.length > 0) {
        const at = ids.indexOf(this.active());
        const next = event.key === 'ArrowDown' ? at + 1 : at < 0 ? ids.length - 1 : at - 1;
        this.activate(ids[(next + ids.length) % ids.length]);
      }
    }
  }

  choose(id: string): void {
    this.close();
    this.field().nativeElement.blur();
    this.emitChosen(id);
  }

  /** Marks the row and, once it is drawn, scrolls the list to it (only the list, never the page). */
  private activate(id: string): void {
    this.active.set(id);
    requestAnimationFrame(() => {
      const list = this.list().nativeElement;
      const row = list.querySelector<HTMLElement>('[data-active]');
      if (!row) {
        list.scrollTop = 0;
        return;
      }
      const headingHeight = list.querySelector<HTMLElement>('.airport-list__heading')?.offsetHeight ?? 0;
      const box = list.getBoundingClientRect();
      const rowBox = row.getBoundingClientRect();
      if (rowBox.top < box.top + headingHeight) {
        list.scrollTop -= box.top + headingHeight - rowBox.top;
      } else if (rowBox.bottom > box.bottom) {
        list.scrollTop += rowBox.bottom - box.bottom + 6;
      }
    });
  }
}
