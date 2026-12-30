import { Component, Input, inject, signal } from '@angular/core';

import { FileActionsComponent } from '../file-actions/file-actions';
import { getLinkHost } from '../link-url';
import { PopupMessageComponent } from '../popup/popup-message';
import { CHARTS_API, PublicChart, chartAirportsText } from '../public-charts';
import { PublicFileService } from '../public-file.service';
import { buildSubmitErrorMessage } from '../submit-error-utils';
import { formatFileSize } from '../upload-files';

/**
 * The cards of some charts, each with its View and Download buttons (styles: styles-file-list.css). The Charts tab of the
 * lounges lists charts with this.
 */
@Component({
  selector: 'app-public-chart-list',
  standalone: true,
  imports: [PopupMessageComponent, FileActionsComponent],
  template: `
    <app-popup-message type="error" [message]="errorMessage()" (closed)="errorMessage.set('')" />

    <ul class="file-list">
      @for (chart of charts; track chart.id) {
        <li class="file-item">
          <div class="file-item__text">
            <h3 class="charts-chart">
              @if (chart.link_url) {
                <a [href]="chart.link_url" target="_blank" rel="noopener noreferrer">{{ chart.chart_name }}</a>
              } @else {
                <a
                  href="#"
                  (click)="$event.preventDefault(); open(chart, 'view')"
                  [attr.aria-disabled]="busyId() === chart.id"
                  >{{ chart.chart_name }}</a
                >
              }
            </h3>
            @if (showAirports && airportsText(chart)) {
              <p>{{ airportsText(chart) }}</p>
            }
            @if (chart.description) {
              <p>{{ chart.description }}</p>
            }
            <p>{{ describe(chart) }}</p>
          </div>
          <app-file-actions
            label="chart"
            [canDownload]="!chart.link_url || chart.link_is_pdf"
            [busy]="busyId() === chart.id"
            (view)="open(chart, 'view')"
            (download)="open(chart, 'download')"
          ></app-file-actions>
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
    }

    .charts-chart {
      margin: 0 0 0.25rem;
      font-size: 1.1rem;
    }

    .charts-chart a {
      color: var(--c-brand-ink);
      text-decoration: none;
    }

    .charts-chart a:hover,
    .charts-chart a:focus-visible {
      text-decoration: underline;
    }

    /* Inside the search results the section's paragraph spacing must not spread the card's lines apart. */
    .file-item__text p {
      margin: 0;
    }
  `,
})
export class PublicChartListComponent {
  private readonly publicFiles = inject(PublicFileService);

  @Input({ required: true }) charts: readonly PublicChart[] = [];

  /** Names the airports of each chart, for a list of more than one airport. */
  @Input() showAirports = false;

  readonly airportsText = chartAirportsText;
  readonly errorMessage = signal('');
  /** The chart whose file is being fetched (its buttons are disabled meanwhile). */
  readonly busyId = signal<number | null>(null);

  /** "PDF - 1.2 MB", or "Link - example.com" for a chart that points to a page. */
  describe(chart: PublicChart): string {
    return chart.link_url ? `Link - ${getLinkHost(chart.link_url)}` : `PDF - ${formatFileSize(chart.file_size ?? 0)}`;
  }

  /**
   * A link opens in a new tab; only a link to a PDF can also be downloaded (the server fetches it). A file is shown in a
   * new tab or saved (see PublicFileService for why it is fetched instead of linked).
   */
  open(chart: PublicChart, mode: 'view' | 'download'): void {
    const isLink = !!chart.link_url;
    if (isLink && mode === 'view') {
      window.open(chart.link_url!, '_blank', 'noopener,noreferrer');
      return;
    }
    if (isLink && !chart.link_is_pdf) {
      return;
    }

    const fileName = isLink ? `${chart.chart_name}.pdf` : chart.file_name;
    if (!fileName || this.busyId() !== null) {
      return;
    }

    this.busyId.set(chart.id);
    this.errorMessage.set('');
    this.publicFiles.open(`${CHARTS_API}/${chart.id}/file`, fileName, 'application/pdf', mode).subscribe({
      next: () => this.busyId.set(null),
      error: (error) => {
        this.errorMessage.set(
          buildSubmitErrorMessage(error, {
            notFoundMessage: isLink
              ? 'This PDF could not be downloaded from the website it is on. Please use View to open it instead.'
              : 'This chart is no longer available. Please refresh the page.',
            fallbackMessage: 'Unable to open the chart. Please try again.',
          }),
        );
        this.busyId.set(null);
      },
    });
  }
}
