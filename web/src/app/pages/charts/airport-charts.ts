import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Subscription } from 'rxjs';

import { chartFitsRunway, chartRunways } from '../../shared/chart-runways';
import { CHART_SOURCES } from '../../shared/chart-search/philippine-charts';
import { getLinkHost } from '../../shared/link-url';
import { PublicChartListComponent } from '../../shared/public-chart-list/public-chart-list';
import { CHARTS_API, PublicChart, chartCoversAirport, namedChartAirports } from '../../shared/public-charts';
import { PublicFileService } from '../../shared/public-file.service';
import { buildSubmitErrorMessage } from '../../shared/submit-error-utils';
import { formatFileSize } from '../../shared/upload-files';

/** Beside the list there is room for the chart itself from this width; narrower screens open it in a new tab. */
const VIEWER_WIDTH = '(min-width: 901px)';

const byName = (left: PublicChart, right: PublicChart): number =>
  left.chart_name.localeCompare(right.chart_name, undefined, { numeric: true, sensitivity: 'base' });

/**
 * The Charts tab of the Airports page: the charts that cover the airport, with a search and a button per runway, and the
 * chosen PDF beside them. A chart is only fetched when it is chosen: it can be up to 50 MB.
 */
@Component({
  selector: 'app-airport-charts',
  standalone: true,
  imports: [PublicChartListComponent],
  templateUrl: './airport-charts.html',
  styleUrl: './airport-charts.css',
})
export class AirportChartsComponent {
  private readonly files = inject(PublicFileService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly icao = input.required<string>();
  /** Every public chart; null while they are loading. */
  readonly charts = input.required<readonly PublicChart[] | null>();
  readonly loadError = input('');

  readonly chartSources = CHART_SOURCES;
  readonly searchTerm = signal('');
  readonly runway = signal('');
  /** Whether a chosen chart is shown on this page: phones and some browsers cannot show a PDF inside a page. */
  readonly hasViewer = signal(false);

  readonly shownChart = signal<PublicChart | null>(null);
  readonly fileUrl = signal<SafeResourceUrl | null>(null);
  readonly fileError = signal('');
  private objectUrl = '';
  private request?: Subscription;

  readonly airportCharts = computed(() =>
    (this.charts() ?? []).filter((chart) => chartCoversAirport(chart, this.icao())).sort(byName),
  );
  /** The charts that belong to no airport, which no search finds. */
  readonly otherCharts = computed(() =>
    (this.charts() ?? [])
      .filter((chart) => chart.airport_mode !== 'COUNTRY' && namedChartAirports(chart).length === 0)
      .sort(byName),
  );
  readonly runways = computed(() =>
    [...new Set(this.airportCharts().flatMap((chart) => chartRunways(chart.chart_name)))].sort(),
  );
  readonly listedCharts = computed(() => {
    const needle = this.searchTerm().trim().toLowerCase();
    return this.airportCharts().filter(
      (chart) =>
        (!this.runway() || chartFitsRunway(chart.chart_name, this.runway())) &&
        `${chart.chart_name} ${chart.description ?? ''}`.toLowerCase().includes(needle),
    );
  });

  constructor() {
    const wide = window.matchMedia(VIEWER_WIDTH);
    const update = (): void => this.hasViewer.set(wide.matches && navigator.pdfViewerEnabled);
    update();
    wide.addEventListener('change', update);

    effect(() => {
      this.icao();
      untracked(() => {
        this.searchTerm.set('');
        this.runway.set('');
        this.closeChart();
      });
    });

    inject(DestroyRef).onDestroy(() => {
      wide.removeEventListener('change', update);
      this.closeChart();
    });
  }

  /** A link to a web page cannot be shown here: only an uploaded PDF, or a link that is known to be a PDF. */
  opensHere(chart: PublicChart): boolean {
    return !chart.link_url || chart.link_is_pdf;
  }

  describe(chart: PublicChart): string {
    return chart.link_url ? `Link - ${getLinkHost(chart.link_url)}` : `PDF - ${formatFileSize(chart.file_size ?? 0)}`;
  }

  showChart(chart: PublicChart): void {
    this.closeChart();
    this.shownChart.set(chart);
    this.request = this.files.load(`${CHARTS_API}/${chart.id}/file`, 'application/pdf').subscribe({
      next: (blob) => {
        this.objectUrl = URL.createObjectURL(blob);
        // navpanes=0 leaves out the page previews, which take half of the room.
        // Safe to trust: the address is one this page just made, and the browser reads what is behind it as a PDF only.
        this.fileUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(`${this.objectUrl}#navpanes=0`));
      },
      error: (error) =>
        this.fileError.set(
          buildSubmitErrorMessage(error, {
            notFoundMessage: 'This chart is no longer available. Please refresh the page.',
            fallbackMessage: 'Unable to open the chart. Please try again.',
          }),
        ),
    });
  }

  /** The file is already here, so it is opened without fetching it again. */
  openInNewTab(): void {
    const chart = this.shownChart();
    if (chart?.link_url) {
      window.open(chart.link_url, '_blank', 'noopener,noreferrer');
    } else if (this.objectUrl) {
      window.open(this.objectUrl, '_blank');
    }
  }

  private closeChart(): void {
    this.request?.unsubscribe();
    this.shownChart.set(null);
    this.fileUrl.set(null);
    this.fileError.set('');
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = '';
    }
  }
}
