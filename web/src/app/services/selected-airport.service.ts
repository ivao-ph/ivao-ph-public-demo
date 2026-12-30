import { Injectable, signal } from '@angular/core';

/**
 * The airport chosen on the Pilot's Lounge, the ATC Lounge or the Airports page: the three pages share it. Empty until one
 * is chosen. Kept while the website is open; it is also in the address of the page, but not saved in the browser.
 */
@Injectable({ providedIn: 'root' })
export class SelectedAirportService {
  readonly icao = signal('');
}
