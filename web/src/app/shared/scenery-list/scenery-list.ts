import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';

import { getAuthHeader } from '../auth-header';
import { DATA_MANAGE_MESSAGES } from '../data-manage-messages';
import { philippineAirportName } from '../philippine-airports';
import { PublicScenery, SCENERIES_API, SceneryCardComponent } from '../scenery-card/scenery-card';
import { buildSubmitErrorMessage } from '../submit-error-utils';
import { TablePagination, TablePaginationComponent } from '../table-pagination/table-pagination';

/**
 * The FS Sceneries tab of the Pilot's Lounge: the recommended sceneries managed on Data Management > Sceneries, all of them
 * or those of the chosen airport. The website keeps no scenery files: each button opens the site the scenery of that flight
 * simulator is downloaded from, in a new tab.
 */
@Component({
  selector: 'app-scenery-list',
  standalone: true,
  imports: [SceneryCardComponent, TablePaginationComponent],
  template: `
    <div class="scenery-bar">
      @if (icao()) {
        <p>
          Sceneries of <strong>{{ icao() }} - {{ airportName() }}</strong>
        </p>
        <button type="button" class="universal-button universal-button--primary" (click)="allRequested.emit()">
          All Philippine Sceneries
        </button>
      } @else {
        <p>
          Airport sceneries recommended by IVAO Philippines. Choose your flight simulator to open the website the
          scenery is downloaded from.
        </p>
      }
    </div>

    @if (errorMessage()) {
      <p class="status-box error" role="alert">{{ errorMessage() }}</p>
    } @else if (!sceneries()) {
      <p class="status-box" role="status">{{ messages.loading('Sceneries') }}...</p>
    } @else if (listed().length === 0) {
      <p class="status-box">
        {{ icao() ? 'No sceneries are listed for ' + icao() + '.' : messages.noRecords('Sceneries') }}
      </p>
    } @else {
      <app-table-pagination [pager]="pager" />
      <ul class="file-list">
        @for (scenery of pager.slice(listed()); track scenery.id) {
          <li appSceneryCard [scenery]="scenery"></li>
        }
      </ul>
      @if (pager.pageCount > 1) {
        <app-table-pagination [pager]="pager" />
      }
    }
  `,
  styles: `
    .scenery-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      /* As high as with the button, so the list does not move when an airport is chosen. */
      min-height: 2.6rem;
      margin-bottom: 1rem;
    }

    .scenery-bar p {
      margin: 0;
      color: var(--c-slate-600);
    }
  `,
})
export class SceneryListComponent implements OnInit {
  private readonly http = inject(HttpClient);

  /** Empty for the sceneries of every airport. */
  readonly icao = input.required<string>();
  /** "All Philippine Sceneries" was clicked. */
  readonly allRequested = output<void>();

  readonly messages = DATA_MANAGE_MESSAGES;
  readonly pager = new TablePagination(10);
  /** Null while they are loading. */
  readonly sceneries = signal<readonly PublicScenery[] | null>(null);
  readonly errorMessage = signal('');
  readonly airportName = computed(() => philippineAirportName(this.icao()));
  readonly listed = computed(() =>
    (this.sceneries() ?? []).filter((scenery) => !this.icao() || scenery.airport_icao === this.icao()),
  );

  ngOnInit(): void {
    this.http
      .get<PublicScenery[]>(SCENERIES_API, { headers: new HttpHeaders({ Authorization: getAuthHeader() }) })
      .subscribe({
        next: (rows) => this.sceneries.set(Array.isArray(rows) ? rows : []),
        error: (error) =>
          this.errorMessage.set(
            buildSubmitErrorMessage(error, { fallbackMessage: DATA_MANAGE_MESSAGES.unableToLoad('sceneries') }),
          ),
      });
  }
}
