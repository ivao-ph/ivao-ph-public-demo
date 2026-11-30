import { Component, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';

import { PlaceholderBannerComponent } from '../../placeholders/banner/placeholder-banner';
import { ChartSearchComponent } from '../../shared/chart-search/chart-search';
import { OnlineTrafficComponent } from '../../shared/online-traffic/online-traffic';
import { ParkingSearchComponent } from '../../shared/parking-search/parking-search';
import { WeatherComponent } from '../../shared/weather/weather';

/** The public page for controllers. Its sections are shared components, styled by styles-info-sections.css. */
@Component({
  selector: 'app-atc-lounge',
  standalone: true,
  imports: [
    PlaceholderBannerComponent,
    OnlineTrafficComponent,
    ChartSearchComponent,
    WeatherComponent,
    ParkingSearchComponent,
  ],
  templateUrl: './atc-lounge.html',
})
export class AtcLoungeComponent {
  private readonly title = inject(Title);

  constructor() {
    this.title.setTitle('IVAO Philippines - ATC Lounge');
  }
}
