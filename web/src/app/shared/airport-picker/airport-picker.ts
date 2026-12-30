import { Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';

import { PHILIPPINE_AIRPORTS, PhilippineAirport } from '../philippine-airports';
import { groupAirports, splitMatch } from './airport-search';

/**
 * The airport field of the Airports page and the parking map editor. It shows the airport's code and name; a click empties it and lists every
 * Philippine airport, which typing narrows down. The list lies over the page, so nothing below the field moves.
 */
@Component({
  selector: 'app-airport-picker',
  standalone: true,
  templateUrl: './airport-picker.html',
  styleUrl: './airport-picker.css',
})
export class AirportPickerComponent {
  readonly icao = input.required<string>();
  readonly chosen = output<string>();

  readonly total = PHILIPPINE_AIRPORTS.length;
  readonly splitMatch = splitMatch;
  readonly isOpen = signal(false);
  readonly typed = signal('');

  readonly name = computed(() => PHILIPPINE_AIRPORTS.find((airport) => airport.icao === this.icao())?.name ?? '');
  readonly groups = computed(() => groupAirports(this.typed(), PHILIPPINE_AIRPORTS));
  /** The airports in the order shown, for the arrow keys. */
  readonly listed = computed<readonly PhilippineAirport[]>(() => this.groups().flatMap((group) => group.airports));
  /** The code of the row that Enter chooses. */
  readonly active = signal('');

  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');

  open(): void {
    if (this.isOpen()) {
      return;
    }
    this.typed.set('');
    // At once, not at the next redraw: a key pressed right after the click would land in the old code.
    this.field().nativeElement.value = '';
    this.isOpen.set(true);
    this.activate(this.icao());
  }

  close(): void {
    this.isOpen.set(false);
    this.field().nativeElement.value = this.icao();
  }

  /** A complete code opens its airport at once. */
  onInput(value: string): void {
    this.isOpen.set(true);
    this.typed.set(value);
    const code = value.trim().toUpperCase();
    if (this.listed().some((airport) => airport.icao === code)) {
      this.choose(code);
      return;
    }
    this.activate(code ? (this.listed()[0]?.icao ?? '') : this.icao());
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
      const codes = this.listed().map((airport) => airport.icao);
      if (codes.length > 0) {
        const step = event.key === 'ArrowDown' ? 1 : -1;
        this.activate(codes[(codes.indexOf(this.active()) + step + codes.length) % codes.length]);
      }
    }
  }

  choose(icao: string): void {
    this.close();
    this.field().nativeElement.blur();
    this.chosen.emit(icao);
  }

  /** Marks the row and, once it is drawn, scrolls the list to it (only the list, never the page). */
  private activate(icao: string): void {
    this.active.set(icao);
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
