import { Component, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';

import { PlaceholderBannerComponent } from '../../placeholders/banner/placeholder-banner';
import { AirportSectionsComponent } from '../../shared/airport-sections/airport-sections';
import { AirportView } from '../../shared/airport-sections/airport-views';

/** The public page for controllers. Its tabs are shared with the Pilot's Lounge. */
@Component({
  selector: 'app-atc-lounge',
  standalone: true,
  imports: [PlaceholderBannerComponent, AirportSectionsComponent],
  templateUrl: './atc-lounge.html',
})
export class AtcLoungeComponent {
  private readonly title = inject(Title);

  readonly views: readonly AirportView[] = ['online', 'weather', 'notams', 'charts', 'airport'];

  constructor() {
    this.title.setTitle('IVAO Philippines - ATC Lounge');
  }
}
