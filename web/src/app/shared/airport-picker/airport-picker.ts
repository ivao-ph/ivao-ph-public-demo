import { Component, computed, booleanAttribute, input, output } from '@angular/core';

import { PHILIPPINE_AIRPORTS, PhilippineAirport, philippineAirportName } from '../philippine-airports';
import { PickerField } from '../picker-field';
import { groupAirports, splitMatch } from './airport-search';

/**
 * The airport field of the lounges, the Airports page and the parking map editor. It shows the airport's code and name; a
 * click empties it and lists every Philippine airport, which typing narrows down. The list lies over the page, so nothing below the field moves.
 */
@Component({
  selector: 'app-airport-picker',
  standalone: true,
  templateUrl: './airport-picker.html',
  styleUrl: './airport-picker.css',
})
export class AirportPickerComponent extends PickerField {
  /** Empty when no airport is chosen. */
  readonly icao = input.required<string>();
  /** Shows a button that leaves no airport chosen. */
  readonly clearable = input(false, { transform: booleanAttribute });
  readonly chosen = output<string>();
  readonly cleared = output<void>();

  readonly total = PHILIPPINE_AIRPORTS.length;
  readonly splitMatch = splitMatch;

  readonly name = computed(() => philippineAirportName(this.icao()));
  readonly groups = computed(() => groupAirports(this.typed(), PHILIPPINE_AIRPORTS));
  readonly listed = computed<readonly PhilippineAirport[]>(() => this.groups().flatMap((group) => group.airports));
  protected readonly listedIds = computed(() => this.listed().map((airport) => airport.icao));

  closedText(): string {
    return this.icao();
  }

  protected currentId(): string {
    return this.icao();
  }

  protected emitChosen(icao: string): void {
    this.chosen.emit(icao);
  }

  /** A complete code opens its airport at once. */
  override onInput(value: string): void {
    super.onInput(value);
    const code = value.trim().toUpperCase();
    if (this.listedIds().includes(code)) {
      this.choose(code);
    }
  }
}
