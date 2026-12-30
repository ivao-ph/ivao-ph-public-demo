import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';

import { AirportTrafficService } from '../../services/airport-traffic.service';
import { ParkingSearchService } from '../../services/parking-search.service';
import { AirportMapComponent } from '../airport-map/airport-map';
import { AirportMapData, airportMapUrl } from '../airport-map/airport-map-data';
import {
  AirportParkingSpot,
  airlineLabel,
  airlinesSourceLabel,
  isSimulatorSource,
  parkingSourceLabel,
  standTypeLabel,
  standUseLabel,
} from '../airport-parking';
import { DATA_MANAGE_MESSAGES } from '../data-manage-messages';
import { GatePickerComponent } from '../gate-picker/gate-picker';
import { LiveTrafficNoteComponent } from '../live-traffic-note/live-traffic-note';
import { TablePagination, TablePaginationComponent } from '../table-pagination/table-pagination';

/** A spot with more airlines than this shows their number, which opens the list. */
const AIRLINES_IN_A_CELL = 6;
/** The notes of single airports, by ICAO code, shown above their terminals. */
const AIRPORT_NOTES: Readonly<Record<string, string>> = {
  // \u00a0 (a space that does not break) keeps "Terminal 3" on one line.
  RPLL: 'Virtual airlines, and airlines that are not listed here, can park at Terminal\u00a03.',
};

/**
 * The Airport tab of the lounges: the gate search and the airlines by terminal on the left, the airport's map on the right
 * and the table of its stands below. The spots are managed on Data Management > Airport Parking and the terminals on Data
 * Management > Airport Terminals. The airline and the search text come from the shared ParkingSearchService, so both
 * lounges show the same. The page follows the live traffic (AirportTrafficService) while the tab is open.
 */
@Component({
  selector: 'app-airport-tab',
  standalone: true,
  imports: [AirportMapComponent, GatePickerComponent, LiveTrafficNoteComponent, TablePaginationComponent],
  templateUrl: './airport-tab.html',
  styleUrl: './airport-tab.css',
})
export class AirportTabComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly parking = inject(ParkingSearchService);
  private readonly live = inject(AirportTrafficService);

  readonly icao = input.required<string>();
  /** Where IVAO's log-in page leads back to. */
  readonly returnPath = input.required<string>();

  readonly messages = DATA_MANAGE_MESSAGES;
  readonly standTypeLabel = standTypeLabel;
  readonly sourceLabel = parkingSourceLabel;
  readonly useLabel = standUseLabel;
  readonly airlineLabel = airlineLabel;
  readonly airlinesSourceLabel = airlinesSourceLabel;
  readonly isSimulator = isSimulatorSource;
  readonly airlinesInACell = AIRLINES_IN_A_CELL;
  /** The terminal lists start open, except on a phone, where they would push the map far down. */
  readonly expandTerminals = window.matchMedia('(min-width: 601px)').matches;
  /** 10 rows a page, so the table under the map stays short. */
  readonly pager = new TablePagination(10);

  readonly mapData = signal<AirportMapData | null>(null);
  readonly mapError = signal('');
  private mapRequest?: Subscription;
  /** The spot last gone to, as a new object each time. */
  private readonly focused = signal<{ spotId: number } | null>(null);
  /** Null once the chosen airline no longer shows the spot. */
  readonly focusedSpot = computed(() => {
    const focused = this.focused();
    return this.spots().some((spot) => spot.id === focused?.spotId) ? focused : null;
  });

  readonly isLoading = this.parking.isLoading;
  readonly errorMessage = this.parking.errorMessage;
  readonly searchTerm = this.parking.searchTerm;
  readonly selectedAirline = this.parking.selectedAirline;
  readonly airlines = this.parking.airportAirlines;
  readonly terminals = this.parking.shownTerminals;
  readonly hasTerminals = computed(() => this.parking.airportTerminals().length > 0);
  readonly hasSpots = computed(() => this.parking.airportSpots().length > 0);
  /** The spots of the airport, or of the airline chosen. */
  readonly spots = this.parking.airlineSpots;
  readonly listedSpots = this.parking.listedSpots;
  readonly aircraft = computed(() => this.live.traffic()?.aircraft ?? []);
  readonly airportNote = computed(() => AIRPORT_NOTES[this.icao()] ?? '');
  readonly noGatesText = computed(() =>
    this.isLoading() ? 'Loading...' : this.errorMessage() ? 'Not available' : 'No gates',
  );

  constructor() {
    effect(() => {
      const icao = this.icao();
      untracked(() => {
        this.focused.set(null);
        this.pager.goTo(0);
        this.loadMap(icao);
      });
    });
    inject(DestroyRef).onDestroy(() => this.mapRequest?.unsubscribe());
  }

  ngOnInit(): void {
    this.parking.load();
  }

  selectAirline(code: string): void {
    this.parking.selectAirline(code);
    this.focused.set(null);
    this.pager.goTo(0);
  }

  showSpot(spot: AirportParkingSpot): void {
    this.focused.set({ spotId: spot.id });
  }

  private loadMap(icao: string): void {
    this.mapRequest?.unsubscribe();
    this.mapData.set(null);
    this.mapError.set('');
    this.mapRequest = this.http.get<AirportMapData>(airportMapUrl(icao)).subscribe({
      next: (data) => this.mapData.set(data),
      error: () => this.mapError.set('The airport map could not be loaded. Please refresh the page.'),
    });
  }
}
