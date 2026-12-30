import { Location } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { getAuthHeader } from '../auth-header';
import { AirportTrafficService } from '../../services/airport-traffic.service';
import { ParkingSearchService } from '../../services/parking-search.service';
import { SelectedAirportService } from '../../services/selected-airport.service';
import { WeatherService } from '../../services/weather.service';
import { AirportChartsComponent } from '../airport-charts/airport-charts';
import { AirportPickerComponent } from '../airport-picker/airport-picker';
import { AirportTabComponent } from '../airport-tab/airport-tab';
import { DATA_MANAGE_MESSAGES } from '../data-manage-messages';
import { OnlineTrafficComponent } from '../online-traffic/online-traffic';
import { PHILIPPINE_AIRPORTS } from '../philippine-airports';
import { CHARTS_API, PublicChart } from '../public-charts';
import { SceneryListComponent } from '../scenery-list/scenery-list';
import { buildSubmitErrorMessage } from '../submit-error-utils';
import { WeatherComponent } from '../weather/weather';
import { AIRPORT_VIEW_LABELS, AirportView, findAirport, readAirportView } from './airport-views';

/** What a tab shows of an airport, for the message while none is chosen. The other tabs then show everything. */
const NEEDS_AIRPORT: Partial<Record<AirportView, string>> = {
  weather: 'weather',
  notams: 'NOTAMs',
  airport: 'gates, terminals and map',
};

/**
 * The tabs of the Pilot's Lounge and the ATC Lounge with the airport field beside them. The tab and the airport are in the
 * address: /pilots-lounge?icao=RPLL&view=weather. The airport is shared with the other lounge and the Airports page.
 */
@Component({
  selector: 'app-airport-sections',
  standalone: true,
  imports: [
    AirportChartsComponent,
    AirportPickerComponent,
    AirportTabComponent,
    OnlineTrafficComponent,
    SceneryListComponent,
    WeatherComponent,
  ],
  templateUrl: './airport-sections.html',
  styleUrls: ['../airport-head.css', './airport-sections.css'],
})
export class AirportSectionsComponent {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly selected = inject(SelectedAirportService);
  private readonly parking = inject(ParkingSearchService);
  private readonly weather = inject(WeatherService);
  private readonly live = inject(AirportTrafficService);

  /** The page's own address, for example "/pilots-lounge". */
  readonly page = input.required<string>();
  /** The tabs in order. */
  readonly views = input.required<readonly AirportView[]>();
  readonly defaultView = input.required<AirportView>();

  readonly labels = AIRPORT_VIEW_LABELS;
  readonly icao = this.selected.icao;
  /** The tab in the address; null for the page's default one. */
  private readonly chosenView = signal<string | null>(null);
  readonly view = computed(() => readAirportView(this.chosenView(), this.views()) ?? this.defaultView());
  /** What the tab would show; empty when it can be shown. */
  readonly missing = computed(() => (this.icao() ? '' : (NEEDS_AIRPORT[this.view()] ?? '')));

  readonly charts = signal<readonly PublicChart[] | null>(null);
  readonly chartsError = signal('');
  private chartsRequested = false;
  readonly notamCount = computed(() => this.weather.notamCard().data?.notams.length ?? 0);
  readonly atisStations = computed(() => (this.live.traffic()?.atc ?? []).filter((atc) => atc.atis.length > 0));

  constructor() {
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        const icao = findAirport(params.get('icao') ?? '', PHILIPPINE_AIRPORTS);
        if (icao) {
          this.icao.set(icao);
        }
        this.chosenView.set(params.get('view'));
      });

    effect(() => {
      const icao = this.icao();
      untracked(() => {
        this.parking.showAirport(icao);
        this.weather.showAirport(icao);
      });
    });
    effect(() => {
      const icao = this.icao();
      const view = this.view();
      untracked(() => this.loadFor(view, icao));
    });
    // On a narrow screen the tabs scroll sideways: the open one is brought into view.
    effect(() => {
      const view = this.view();
      requestAnimationFrame(() => {
        const tab = this.host.nativeElement.querySelector<HTMLElement>(`#tab-${view}`);
        const tabs = tab?.parentElement;
        if (tab && tabs) {
          tabs.scrollLeft = tab.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2;
        }
      });
    });
    inject(DestroyRef).onDestroy(() => this.live.stop());
  }

  openView(view: AirportView): void {
    this.chosenView.set(view);
    this.updateAddress();
  }

  chooseAirport(icao: string): void {
    this.icao.set(icao);
    this.updateAddress();
  }

  /** The arrow keys go through the tabs, as is usual for a tab list. */
  onTabKey(event: KeyboardEvent): void {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) {
      return;
    }
    event.preventDefault();
    const views = this.views();
    const next = views[(views.indexOf(this.view()) + step + views.length) % views.length];
    this.openView(next);
    this.host.nativeElement.querySelector<HTMLElement>(`#tab-${next}`)?.focus();
  }

  /** Without a navigation, which would scroll the page to its top. */
  private updateAddress(): void {
    const queryParams = { icao: this.icao() || null, view: this.view() };
    this.location.replaceState(this.router.serializeUrl(this.router.createUrlTree([this.page()], { queryParams })));
  }

  /** What a tab needs is loaded once it is opened. The NOTAMs are always loaded: their number is on the tab. */
  private loadFor(view: AirportView, icao: string): void {
    if (icao && (view === 'airport' || view === 'weather')) {
      this.live.watch(icao);
    } else {
      this.live.stop();
    }
    if (view === 'weather') {
      this.weather.showReports();
    }
    if (view === 'charts' && !this.chartsRequested) {
      this.chartsRequested = true;
      this.loadCharts();
    }
  }

  private loadCharts(): void {
    this.http
      .get<PublicChart[]>(CHARTS_API, { headers: new HttpHeaders({ Authorization: getAuthHeader() }) })
      .subscribe({
        next: (rows) => this.charts.set(Array.isArray(rows) ? rows : []),
        error: (error) =>
          this.chartsError.set(
            buildSubmitErrorMessage(error, { fallbackMessage: DATA_MANAGE_MESSAGES.unableToLoad('charts') }),
          ),
      });
  }
}
