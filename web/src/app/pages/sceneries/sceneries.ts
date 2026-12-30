import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';

import { getAuthHeader } from '../../app';
import { PlaceholderBannerComponent } from '../../placeholders/banner/placeholder-banner';
import { DATA_MANAGE_MESSAGES } from '../../shared/data-manage-messages';
import { PopupMessageComponent } from '../../shared/popup/popup-message';
import { PublicScenery, SCENERIES_API, SceneryCardComponent } from '../../shared/scenery-card/scenery-card';
import { buildSubmitErrorMessage } from '../../shared/submit-error-utils';

/**
 * Public list of the recommended airport sceneries managed on Data Management > Sceneries, by airport. The website keeps
 * no scenery files: each button opens the site the scenery of that flight simulator is downloaded from, in a new tab.
 */
@Component({
  selector: 'app-sceneries',
  standalone: true,
  imports: [SceneryCardComponent, PopupMessageComponent, PlaceholderBannerComponent],
  template: `
    <section class="page-shell">
      <div class="form-shell">
        <app-placeholder-banner title="Sceneries" subheading="IVAO PHILIPPINES"></app-placeholder-banner>

        <div class="dashboard-header">
          <p>
            Airport sceneries recommended by IVAO Philippines. Choose your flight simulator to open the website the
            scenery is downloaded from.
          </p>
        </div>

        <app-popup-message type="error" [message]="errorMessage()" />

        @if (isLoading()) {
          <p class="universal-helper-text-gray" role="status">{{ messages.loading('Sceneries') }}...</p>
        } @else if (!errorMessage() && sceneries().length === 0) {
          <p class="universal-helper-text-gray">{{ messages.noRecords('Sceneries') }}</p>
        }

        <ul class="file-list">
          @for (scenery of sceneries(); track scenery.id) {
            <li appSceneryCard [scenery]="scenery"></li>
          }
        </ul>
      </div>
    </section>
  `,
})
export class SceneriesComponent implements OnInit {
  private readonly title = inject(Title);
  private readonly http = inject(HttpClient);

  readonly messages = DATA_MANAGE_MESSAGES;
  readonly sceneries = signal<PublicScenery[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');

  constructor() {
    this.title.setTitle('IVAO Philippines - Sceneries');
  }

  ngOnInit(): void {
    this.http
      .get<PublicScenery[]>(SCENERIES_API, { headers: new HttpHeaders({ Authorization: getAuthHeader() }) })
      .subscribe({
        next: (rows) => {
          this.sceneries.set(Array.isArray(rows) ? rows : []);
          this.isLoading.set(false);
        },
        error: (error) => {
          this.errorMessage.set(
            buildSubmitErrorMessage(error, { fallbackMessage: DATA_MANAGE_MESSAGES.unableToLoad('sceneries') }),
          );
          this.isLoading.set(false);
        },
      });
  }
}
