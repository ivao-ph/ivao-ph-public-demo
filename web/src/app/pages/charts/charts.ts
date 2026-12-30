import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Location } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';

import { getAuthHeader } from '../../app';
import { AdminAuthService } from '../../services/admin-auth.service';
import { AirportTrafficService, NearbyAircraft, flightRoute } from '../../services/airport-traffic.service';
import { ParkingSearchService } from '../../services/parking-search.service';
import { WeatherService } from '../../services/weather.service';
import { AirportMapComponent } from '../../shared/airport-map/airport-map';
import { AirportMapData, airportMapUrl } from '../../shared/airport-map/airport-map-data';
import { AirportParkingSpot } from '../../shared/airport-parking';
import { AirportPickerComponent } from '../../shared/airport-picker/airport-picker';
import { DATA_MANAGE_MESSAGES } from '../../shared/data-manage-messages';
import { ParkingSearchComponent } from '../../shared/parking-search/parking-search';
import { PHILIPPINE_AIRPORTS } from '../../shared/philippine-airports';
import { CHARTS_API, PublicChart } from '../../shared/public-charts';
import { PublicScenery, SCENERIES_API, SceneryCardComponent } from '../../shared/scenery-card/scenery-card';
import { buildSubmitErrorMessage } from '../../shared/submit-error-utils';
import { formatAltitudeFt, formatOnlineTime } from '../../shared/traffic-format';
import { WeatherComponent } from '../../shared/weather/weather';
import { AirportChartsComponent } from './airport-charts';
import { AIRPORT_VIEWS, AirportView, findAirport, readAirportView } from './airport-page';

const DEFAULT_AIRPORT = 'RPLL';

/**
 * The Airports page: one Philippine airport with its map and live IVAO traffic, charts, weather, NOTAMs, gates and
 * sceneries, each on a tab. The airport and the tab are in the address: /airports?icao=RPLL&view=gates. It has no banner,
 * so the map and the charts get the room. The weather and gates are the components of the lounges, so an airport chosen
 * here is also the one they show.
 */
@Component({
  selector: 'app-charts',
  standalone: true,
  imports: [
    AirportChartsComponent,
    AirportMapComponent,
    AirportPickerComponent,
    ParkingSearchComponent,
    SceneryCardComponent,
    WeatherComponent,
  ],
  templateUrl: './charts.html',
  styleUrl: './charts.css',
})
export class ChartsComponent {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly parking = inject(ParkingSearchService);
  private readonly weather = inject(WeatherService);
  private readonly live = inject(AirportTrafficService);
  private readonly auth = inject(AdminAuthService);

  readonly airports = PHILIPPINE_AIRPORTS;
  readonly allViews = AIRPORT_VIEWS;
  readonly formatOnlineTime = formatOnlineTime;
  readonly route = flightRoute;

  readonly icao = signal(DEFAULT_AIRPORT);
  private readonly chosenView = signal<AirportView>('map');
  readonly airportName = computed(() => this.airports.find((airport) => airport.icao === this.icao())?.name ?? '');

  readonly mapData = signal<AirportMapData | null>(null);
  readonly mapError = signal('');
  readonly focused = signal<{ spotId: number } | { sessionId: number } | null>(null);
  private mapRequest?: Subscription;

  readonly charts = signal<readonly PublicChart[] | null>(null);
  readonly chartsError = signal('');
  private readonly allSceneries = signal<readonly PublicScenery[] | null>(null);
  readonly sceneries = computed(() => (this.allSceneries() ?? []).filter((item) => item.airport_icao === this.icao()));

  readonly spots = this.parking.airportSpots;
  readonly notamCount = computed(() => this.weather.notamCard().data?.notams.length ?? 0);
  readonly traffic = this.live.traffic;
  readonly trafficError = this.live.error;
  readonly ivaoLoginError = signal('');
  readonly aircraft = computed(() => this.traffic()?.aircraft ?? []);
  readonly atc = computed(() => this.traffic()?.atc ?? []);
  readonly atisStations = computed(() => this.atc().filter((atc) => atc.atis.length > 0));

  /** The tabs that can be opened. Gates and Scenery are greyed out when the airport has none, so no tab ever moves. */
  readonly views = computed(() =>
    AIRPORT_VIEWS.filter(
      ({ id }) => (id !== 'gates' || this.spots().length > 0) && (id !== 'scenery' || this.sceneries().length > 0),
    ),
  );
  /** The tab shown: the map in place of one that this airport does not have. */
  readonly view = computed(() => {
    const chosen = this.chosenView();
    const stillLoading =
      (chosen === 'gates' && this.parking.isLoading()) || (chosen === 'scenery' && this.allSceneries() === null);
    return stillLoading || this.views().some(({ id }) => id === chosen) ? chosen : 'map';
  });
  /** The map is made when it is first shown and then kept, so it is where it was left after a look at another tab. */
  readonly mapOpened = signal(false);

  constructor() {
    inject(Title).setTitle('IVAO Philippines - Airports');

    const route = inject(ActivatedRoute);
    route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      // Links from before the page had tabs lead to an airport's heading: /charts#airport-RPLL.
      const oldAnchor = route.snapshot.fragment?.match(/^airport-([A-Z]{4})$/)?.[1];
      const requested = params.get('icao') ?? oldAnchor ?? '';
      this.icao.set(findAirport(requested, this.airports) ?? DEFAULT_AIRPORT);
      this.chosenView.set(readAirportView(params.get('view')) ?? (oldAnchor ? 'charts' : 'map'));
    });

    effect(() => {
      const icao = this.icao();
      untracked(() => {
        this.parking.showAirport(icao);
        this.weather.showAirport(icao);
        this.focused.set(null);
        this.loadMap(icao);
      });
    });
    effect(() => {
      const isMap = this.view() === 'map';
      if (isMap) {
        this.mapOpened.set(true);
      }
      if (isMap || this.view() === 'weather') {
        this.live.watch(this.icao());
      } else {
        this.live.stop();
      }
    });

    this.parking.load();
    this.loadLists();
    inject(DestroyRef).onDestroy(() => {
      this.live.stop();
      this.mapRequest?.unsubscribe();
    });
  }

  /** The tab goes into the address without a navigation, which would scroll the page to its top. */
  openView(view: AirportView): void {
    this.chosenView.set(view);
    this.location.replaceState(
      this.router.serializeUrl(this.router.createUrlTree(['/airports'], { queryParams: { icao: this.icao(), view } })),
    );
  }

  /** The arrow keys go through the tabs, as is usual for a tab list. */
  onTabKey(event: KeyboardEvent): void {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) {
      return;
    }
    event.preventDefault();
    const ids = this.views().map(({ id }) => id);
    const next = ids[(ids.indexOf(this.view()) + step + ids.length) % ids.length];
    this.openView(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  showSpot(spot: AirportParkingSpot): void {
    this.openView('map');
    this.focused.set({ spotId: spot.id });
  }

  showAircraft(aircraft: NearbyAircraft): void {
    this.focused.set({ sessionId: aircraft.sessionId });
  }

  /** Leaves for IVAO's log-in page and comes back to this airport's map. */
  logInWithIvao(): void {
    this.ivaoLoginError.set('');
    this.auth.startIvaoLogin(null, `/airports?icao=${this.icao()}&view=map`).subscribe({
      error: (error) =>
        this.ivaoLoginError.set(
          buildSubmitErrorMessage(error, { fallbackMessage: 'IVAO is not available right now. Please try again.' }),
        ),
    });
  }

  altitude(aircraft: NearbyAircraft): string {
    return aircraft.onGround ? 'On ground' : formatAltitudeFt(aircraft.altitudeFt);
  }

  openAirport(icao: string): void {
    if (icao !== this.icao()) {
      this.router.navigate(['/airports'], { queryParams: { icao, view: this.chosenView() } });
    }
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

  private loadLists(): void {
    const options = { headers: new HttpHeaders({ Authorization: getAuthHeader() }) };
    this.http.get<PublicChart[]>(CHARTS_API, options).subscribe({
      next: (rows) => this.charts.set(Array.isArray(rows) ? rows : []),
      error: (error) =>
        this.chartsError.set(
          buildSubmitErrorMessage(error, { fallbackMessage: DATA_MANAGE_MESSAGES.unableToLoad('charts') }),
        ),
    });
    // The Sceneries page tells about a problem; here the tab is just not offered.
    this.http.get<PublicScenery[]>(SCENERIES_API, options).subscribe({
      next: (rows) => this.allSceneries.set(Array.isArray(rows) ? rows : []),
      error: () => this.allSceneries.set([]),
    });
  }
}
