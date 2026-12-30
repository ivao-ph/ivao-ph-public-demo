import { CommonModule, DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  ATC_COLUMNS,
  AtcColumn,
  OnlinePilot,
  OnlineTrafficService,
  PILOT_COLUMNS,
  PilotColumn,
  SortState,
} from '../../services/online-traffic.service';
import { controllersOf, pilotsOf } from './online-filter';
import { formatAltitudeFt, formatOnlineTime } from '../traffic-format';

/**
 * The "Online Pilots" and "Online Air Traffic Controllers" sections, shown by Home and the ATC Lounge. The data
 * comes from the shared OnlineTrafficService, so the pages always show the same lists.
 */
@Component({
  selector: 'app-online-traffic',
  standalone: true,
  imports: [CommonModule, DatePipe, RouterLink],
  templateUrl: './online-traffic.html',
  styles: ':host { display: block; }',
})
export class OnlineTrafficComponent {
  private readonly traffic = inject(OnlineTrafficService);

  /** Lists only the flights and the controllers of this airport; everyone when empty. */
  readonly icao = input('');

  readonly pilotsLoaded = this.traffic.pilotsLoaded;
  readonly pilotsError = this.traffic.pilotsError;
  readonly pilotsUpdatedAt = this.traffic.pilotsUpdatedAt;
  readonly shownPilots = computed(() => pilotsOf(this.traffic.sortedPilots(), this.icao()));
  readonly pilotSort = this.traffic.pilotSort;
  readonly pilotColumns = PILOT_COLUMNS;

  readonly atcLoaded = this.traffic.atcLoaded;
  readonly atcError = this.traffic.atcError;
  readonly atcUpdatedAt = this.traffic.atcUpdatedAt;
  readonly shownAtcGroups = computed(() => controllersOf(this.traffic.sortedAtcGroups(), this.icao()));
  readonly atcSort = this.traffic.atcSort;
  readonly atcColumns = ATC_COLUMNS;
  readonly formatOnlineTime = formatOnlineTime;

  constructor() {
    const release = this.traffic.acquire();
    inject(DestroyRef).onDestroy(release);
  }

  toggleSortPilots(column: PilotColumn): void {
    this.traffic.toggleSortPilots(column);
  }

  toggleSortAtc(column: AtcColumn): void {
    this.traffic.toggleSortAtc(column);
  }

  /** "↑" or "↓" on the sorted column, nothing on the others. */
  sortIndicator(sort: SortState<string> | null, column: string): string {
    return sort?.column === column ? (sort.direction === 'asc' ? '↑' : '↓') : '';
  }

  /** The aria-sort value of a column header. */
  ariaSort(sort: SortState<string> | null, column: string): 'ascending' | 'descending' | 'none' {
    return sort?.column === column ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none';
  }

  /** "FL340" from the transition altitude up, "2,500 ft" below it and "On ground" while parked or taxiing. */
  formatAltitude(pilot: OnlinePilot): string {
    if (pilot.onGround) {
      return pilot.groundAirport ? `On ground at ${pilot.groundAirport}` : 'On ground';
    }
    return formatAltitudeFt(pilot.altitudeFt);
  }
}
