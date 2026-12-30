import { Component, computed, input, output } from '@angular/core';

import { splitMatch } from '../airport-picker/airport-search';
import { AirportParkingSpot } from '../airport-parking';
import { PickerField } from '../picker-field';
import { bestGate, gateDetails, groupGates } from './gate-search';

/**
 * The gate field of the lounges' Airport tab, which works like the airport field: a click lists every gate and
 * stand of the airport, which typing narrows down.
 */
@Component({
  selector: 'app-gate-picker',
  standalone: true,
  templateUrl: './gate-picker.html',
  styleUrls: ['../airport-picker/airport-picker.css', './gate-picker.css'],
})
export class GatePickerComponent extends PickerField {
  readonly spots = input.required<readonly AirportParkingSpot[]>();
  /** The spot last gone to; null for none. */
  readonly spotId = input<number | null>(null);
  /** What the field says when there is no spot to choose. */
  readonly emptyText = input('No gates');
  readonly chosen = output<AirportParkingSpot>();

  readonly splitMatch = splitMatch;
  readonly gateDetails = gateDetails;

  readonly groups = computed(() => groupGates(this.typed(), this.spots()));
  readonly listed = computed(() => this.groups().flatMap((group) => group.spots));
  protected readonly listedIds = computed(() => this.listed().map((spot) => String(spot.id)));
  readonly closedText = computed(() => this.spots().find((spot) => spot.id === this.spotId())?.stand_name ?? '');

  protected currentId(): string {
    return String(this.spotId() ?? '');
  }

  protected override bestMatch(): string {
    return String(bestGate(this.typed(), this.listed())?.id ?? '');
  }

  protected emitChosen(id: string): void {
    const spot = this.spots().find((item) => String(item.id) === id);
    if (spot) {
      this.chosen.emit(spot);
    }
  }
}
