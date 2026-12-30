import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Subscription, forkJoin } from 'rxjs';

import { environment } from '../../environments/environment';
import { getAuthHeader } from '../app';
import {
  Airline,
  AirportParkingSpot,
  AirportTerminal,
  airlineLabel,
  parkingSourceLabel,
  standTypeLabel,
  standUseLabel,
} from '../shared/airport-parking';
import { DATA_MANAGE_MESSAGES } from '../shared/data-manage-messages';
import { buildSubmitErrorMessage } from '../shared/submit-error-utils';

const AIRPORT_PARKING_API = `${environment.apiUrl.replace(/\/$/, '')}/airport-parking`;

/**
 * The parking spots and terminals of the chosen airport, and what is searched in them. It is kept here, so both lounges show
 * the same airline and search text. The API returns the enabled spots only, with the simulator
 * (X-Plane) ones just where real-world data is missing.
 */
@Injectable({ providedIn: 'root' })
export class ParkingSearchService {
  private readonly http = inject(HttpClient);
  private request?: Subscription;

  /** Waited for only while there is nothing to show: a later load refreshes what is already shown. */
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  private readonly allSpots = signal<AirportParkingSpot[]>([]);
  private readonly allTerminals = signal<AirportTerminal[]>([]);
  /** Empty while no airport is chosen. */
  readonly shownIcao = signal('');
  private readonly chosenAirline = signal('');
  readonly searchTerm = signal('');

  /** The spots of the airport searched, by stand name. */
  readonly airportSpots = computed(() =>
    this.allSpots()
      .filter((spot) => spot.airport_icao === this.shownIcao())
      .sort((left, right) =>
        (left.stand_name ?? '').localeCompare(right.stand_name ?? '', undefined, { numeric: true }),
      ),
  );

  readonly airportTerminals = computed(() =>
    this.allTerminals().filter((terminal) => terminal.airport_icao === this.shownIcao()),
  );

  /** The airlines at the airport's terminals and spots, by name: the choices of the Airline list. */
  readonly airportAirlines = computed<Airline[]>(() => {
    const airlines = new Map<string, Airline>();
    const listed = [
      ...this.airportTerminals().map((terminal) => terminal.airlines),
      ...this.airportSpots().map((spot) => spot.shown_airlines),
    ];
    for (const airline of listed.flat()) {
      airlines.set(airline.code, airline);
    }
    return [...airlines.values()].sort((left, right) => airlineLabel(left).localeCompare(airlineLabel(right)));
  });

  /** The code of the airline chosen; empty for all airlines, also once a reload no longer has the chosen one. */
  readonly selectedAirline = computed(() => {
    const code = this.chosenAirline();
    return this.airportAirlines().some((airline) => airline.code === code) ? code : '';
  });

  /** The terminals with the airlines to list: all of them, or only the one chosen, at the terminals it uses. */
  readonly shownTerminals = computed<AirportTerminal[]>(() => {
    const code = this.selectedAirline();
    return code
      ? this.airportTerminals()
          .map((terminal) => ({ ...terminal, airlines: terminal.airlines.filter((airline) => airline.code === code) }))
          .filter((terminal) => terminal.airlines.length > 0)
      : this.airportTerminals();
  });

  /** The spots on the map: those of the airport, or those of the airline chosen. */
  readonly airlineSpots = computed(() => {
    const code = this.selectedAirline();
    return code
      ? this.airportSpots().filter((spot) => spot.shown_airlines.some((airline) => airline.code === code))
      : this.airportSpots();
  });

  /** The listed spots: those on the map that match the search box. */
  readonly listedSpots = computed(() => {
    const needle = this.searchTerm().trim().toLowerCase();
    if (!needle) {
      return this.airlineSpots();
    }

    return this.airlineSpots().filter((spot) =>
      [
        spot.stand_name,
        spot.terminal_name,
        standTypeLabel(spot.stand_type),
        standUseLabel(spot.shown_use),
        ...spot.shown_airlines.map(airlineLabel),
        parkingSourceLabel(spot.source),
        spot.note,
      ]
        .map((part) => (part ?? '').toLowerCase())
        .join(' ')
        .includes(needle),
    );
  });

  /** Reads the spots and terminals. The Airport tab calls this each time it is opened, so changes made by staff appear. */
  load(): void {
    this.request?.unsubscribe();
    this.errorMessage.set('');
    this.isLoading.set(this.allSpots().length === 0);
    const options = { headers: new HttpHeaders({ Authorization: getAuthHeader() }) };
    this.request = forkJoin({
      spots: this.http.get<AirportParkingSpot[]>(AIRPORT_PARKING_API, options),
      terminals: this.http.get<AirportTerminal[]>(`${AIRPORT_PARKING_API}/terminals`, options),
    }).subscribe({
      next: ({ spots, terminals }) => {
        this.allSpots.set(Array.isArray(spots) ? spots : []);
        this.allTerminals.set(Array.isArray(terminals) ? terminals : []);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.errorMessage.set(
          buildSubmitErrorMessage(error, { fallbackMessage: DATA_MANAGE_MESSAGES.unableToLoad('parking spots') }),
        );
        this.isLoading.set(false);
      },
    });
  }

  /** Shows an airport (none when empty); nothing changes when it is already the one shown. */
  showAirport(icao: string): void {
    if (this.shownIcao() !== icao) {
      this.shownIcao.set(icao);
      this.searchTerm.set('');
      this.chosenAirline.set('');
    }
  }

  selectAirline(code: string): void {
    this.chosenAirline.set(code);
  }
}
