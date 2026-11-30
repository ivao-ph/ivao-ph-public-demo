import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Component, Injector, OnInit, afterNextRender, computed, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';

import { getAuthHeader } from '../../app';
import { PlaceholderBannerComponent } from '../../placeholders/banner/placeholder-banner';
import { ChartSearchComponent } from '../../shared/chart-search/chart-search';
import { DATA_MANAGE_MESSAGES } from '../../shared/data-manage-messages';
import { PHILIPPINE_AIRPORTS } from '../../shared/philippine-airports';
import { PublicChartListComponent } from '../../shared/public-chart-list/public-chart-list';
import {
  ALL_PHILIPPINE_AIRPORTS_LABEL,
  CHARTS_API,
  CHART_LIST_ANCHOR,
  PublicChart,
  airportChartsAnchor,
  namedChartAirports,
  scrollToAnchor,
} from '../../shared/public-charts';
import { buildSubmitErrorMessage } from '../../shared/submit-error-utils';
import { PopupMessageComponent } from '../../shared/popup/popup-message';

/** One heading of the list and its charts: an airport, every Philippine airport, or the charts without an airport. */
interface ChartSection {
  /** '' for a heading that is not one airport. */
  icao: string;
  /** The airport's name when it is a known Philippine airport; the whole heading when there is no ICAO code. */
  name: string;
  charts: PublicChart[];
}

/**
 * Public Charts page: the Charts search, then the charts managed on Data Management > Charts: those of every Philippine
 * airport first, then by airport (a chart of several airports is listed under each), then the rest.
 */
@Component({
  selector: 'app-charts',
  standalone: true,
  imports: [PopupMessageComponent, PlaceholderBannerComponent, ChartSearchComponent, PublicChartListComponent],
  template: `
    <section class="page-shell">
      <div class="form-shell">
        <app-placeholder-banner title="Charts" subheading="IVAO PHILIPPINES"></app-placeholder-banner>

        <div class="dashboard-header">
          <p>Airport charts of the Philippines, shared by IVAO Philippines.</p>
        </div>

        <app-popup-message type="error" [message]="errorMessage()" />

        <app-chart-search class="home-content" [onChartsPage]="true"></app-chart-search>

        @if (isLoading()) {
          <p class="universal-helper-text-gray" role="status">{{ messages.loading('Charts') }}...</p>
        } @else if (!errorMessage() && sections().length === 0) {
          <p class="universal-helper-text-gray">{{ messages.noRecords('Charts') }}</p>
        }

        <div class="charts-list" [id]="chartListAnchor">
          @for (section of sections(); track section.icao || section.name) {
            <h2 class="charts-airport" [attr.id]="section.icao ? airportChartsAnchor(section.icao) : null">
              @if (section.icao) {
                {{ section.icao }}
                @if (section.name) {
                  <span class="charts-airport__name">- {{ section.name }}</span>
                }
              } @else {
                {{ section.name }}
              }
            </h2>

            <app-public-chart-list [charts]="section.charts"></app-public-chart-list>
          }
        </div>
      </div>
    </section>
  `,
  styles: `
    .charts-airport {
      margin: 1.5rem 0 0.75rem;
      color: var(--c-brand-ink);
      font-size: 1.3rem;
    }

    /* Keeps what is scrolled to clear of the floating header. */
    .charts-list,
    .charts-airport {
      scroll-margin-top: 5rem;
    }

    .charts-airport__name {
      font-weight: 400;
    }
  `,
})
export class ChartsComponent implements OnInit {
  private readonly title = inject(Title);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);

  readonly messages = DATA_MANAGE_MESSAGES;
  readonly airportChartsAnchor = airportChartsAnchor;
  readonly chartListAnchor = CHART_LIST_ANCHOR;

  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  private readonly charts = signal<PublicChart[]>([]);

  readonly sections = computed<ChartSection[]>(() => {
    const countryWide: PublicChart[] = [];
    const withoutAirport: PublicChart[] = [];
    const byAirport = new Map<string, PublicChart[]>();

    for (const chart of this.charts()) {
      if (chart.airport_mode === 'COUNTRY') {
        countryWide.push(chart);
        continue;
      }

      const icaos = namedChartAirports(chart);
      if (icaos.length === 0) {
        withoutAirport.push(chart);
      }
      for (const icao of icaos) {
        byAirport.set(icao, [...(byAirport.get(icao) ?? []), chart]);
      }
    }

    const airports = [...byAirport.keys()].sort().map((icao) => ({
      icao,
      name: PHILIPPINE_AIRPORTS.find((airport) => airport.icao === icao)?.name ?? '',
      charts: byAirport.get(icao)!,
    }));

    return [
      { icao: '', name: ALL_PHILIPPINE_AIRPORTS_LABEL, charts: countryWide },
      ...airports,
      { icao: '', name: 'Other Charts', charts: withoutAirport },
    ]
      .filter((section) => section.charts.length > 0)
      .map((section) => ({
        ...section,
        charts: [...section.charts].sort((left, right) =>
          left.chart_name.localeCompare(right.chart_name, undefined, { numeric: true, sensitivity: 'base' }),
        ),
      }));
  });

  constructor() {
    this.title.setTitle('IVAO Philippines - Charts');
  }

  ngOnInit(): void {
    this.http
      .get<PublicChart[]>(CHARTS_API, { headers: new HttpHeaders({ Authorization: getAuthHeader() }) })
      .subscribe({
        next: (rows) => {
          this.charts.set(Array.isArray(rows) ? rows : []);
          this.isLoading.set(false);
          this.scrollToLinkedAirport();
        },
        error: (error) => {
          this.errorMessage.set(
            buildSubmitErrorMessage(error, { fallbackMessage: DATA_MANAGE_MESSAGES.unableToLoad('charts') }),
          );
          this.isLoading.set(false);
        },
      });
  }

  /** A link to one airport's charts (/charts#airport-RPLL) is scrolled to here: the list loads after the page. */
  private scrollToLinkedAirport(): void {
    const anchor = this.route.snapshot.fragment;
    if (anchor) {
      afterNextRender(() => scrollToAnchor(anchor), { injector: this.injector });
    }
  }
}
