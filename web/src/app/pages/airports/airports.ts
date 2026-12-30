import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Location } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';

import {
  AIRPORT_TRAFFIC_API,
  AirportTrafficService,
  LiveAircraft,
  flightRoute,
} from '../../services/airport-traffic.service';
import { SelectedAirportService } from '../../services/selected-airport.service';
import { AirportPickerComponent } from '../../shared/airport-picker/airport-picker';
import { findAirport } from '../../shared/airport-sections/airport-views';
import { getAuthHeader } from '../../shared/auth-header';
import { LiveTrafficNoteComponent } from '../../shared/live-traffic-note/live-traffic-note';
import { PHILIPPINE_AIRPORTS } from '../../shared/philippine-airports';
import { PhilippinesMapComponent } from '../../shared/philippines-map/philippines-map';
import { FlightRoute } from '../../shared/philippines-map/route-line';
import { formatAltitudeFt, formatOnlineTime } from '../../shared/traffic-format';

/**
 * The Airports page: the map of all Philippine airports with the live IVAO traffic of the country. The chosen airport is
 * shared with the lounges, which show its charts, weather, NOTAMs and gates, and is in the address: /airports?icao=RPLL.
 * The page has no banner, so the map gets the room.
 */
@Component({
  selector: 'app-airports',
  standalone: true,
  imports: [AirportPickerComponent, LiveTrafficNoteComponent, PhilippinesMapComponent],
  templateUrl: './airports.html',
  styleUrls: ['../../shared/airport-head.css', './airports.css'],
})
export class AirportsComponent {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly live = inject(AirportTrafficService);

  readonly formatOnlineTime = formatOnlineTime;
  readonly route = flightRoute;

  readonly icao = inject(SelectedAirportService).icao;
  readonly returnPath = computed(() => (this.icao() ? `/airports?icao=${this.icao()}` : '/airports'));

  readonly traffic = this.live.traffic;
  readonly trafficError = this.live.error;
  readonly aircraft = computed(() => this.traffic()?.aircraft ?? []);
  readonly atc = computed(() => this.traffic()?.atc ?? []);

  private readonly chosenFlight = signal<number | null>(null);
  /** Null again once the aircraft has left. */
  readonly flight = computed(() => {
    const chosen = this.chosenFlight();
    return this.aircraft().some(({ sessionId }) => sessionId === chosen) ? chosen : null;
  });
  readonly flightRoute = signal<FlightRoute | null>(null);
  readonly routeError = signal('');
  private routeRequest?: Subscription;

  constructor() {
    inject(Title).setTitle('IVAO Philippines - Airports');

    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        const icao = findAirport(params.get('icao') ?? '', PHILIPPINE_AIRPORTS);
        if (icao) {
          this.icao.set(icao);
        }
      });

    effect(() => {
      const flight = this.flight();
      // Read again with each refresh of the traffic, so the path flown grows with the flight.
      this.traffic();
      untracked(() => this.loadRoute(flight));
    });

    this.live.watch();
    inject(DestroyRef).onDestroy(() => {
      this.live.stop();
      this.routeRequest?.unsubscribe();
    });
  }

  /** Without a navigation, which would scroll the page to its top. */
  chooseAirport(icao: string): void {
    this.chosenFlight.set(null);
    this.icao.set(icao);
    this.location.replaceState(this.returnPath());
  }

  chooseFlight(sessionId: number | null): void {
    this.chosenFlight.set(sessionId);
  }

  altitude(aircraft: LiveAircraft): string {
    return aircraft.onGround ? 'On ground' : formatAltitudeFt(aircraft.altitudeFt);
  }

  private loadRoute(sessionId: number | null): void {
    this.routeRequest?.unsubscribe();
    if (this.flightRoute()?.sessionId !== sessionId) {
      this.flightRoute.set(null);
    }
    this.routeError.set('');
    if (sessionId === null) {
      return;
    }
    this.routeRequest = this.http
      .get<FlightRoute>(`${AIRPORT_TRAFFIC_API}/flights/${sessionId}/route`, {
        headers: new HttpHeaders({ Authorization: getAuthHeader() }),
      })
      .subscribe({
        next: (route) => this.flightRoute.set(route),
        // An aircraft that has just left (404) disappears at the next refresh.
        error: (error: HttpErrorResponse) =>
          this.routeError.set(error.status === 404 ? '' : 'The route of this flight is not available right now.'),
      });
  }
}
