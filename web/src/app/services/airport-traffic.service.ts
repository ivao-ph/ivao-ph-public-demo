import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import { environment } from '../../environments/environment';
import { buildSubmitErrorMessage } from '../shared/submit-error-utils';
import { AdminAuthService } from './admin-auth.service';
import { OnlineAtc } from './online-traffic.service';

/** An aircraft within 100 km of the airport, as returned by GET /api/airport-traffic/:icao. */
export interface NearbyAircraft {
  /** The IVAO session: the same for as long as the pilot is connected. */
  readonly sessionId: number;
  readonly vid: string;
  /** The name, only for someone logged in; null when not known, then the VID is shown. */
  readonly name: string | null;
  readonly callsign: string;
  /** Empty, like the airports, when no flight plan is filed. */
  readonly aircraft: string;
  readonly departure: string;
  readonly arrival: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly heading: number;
  readonly altitudeFt: number | null;
  readonly groundSpeedKt: number | null;
  readonly onGround: boolean;
  readonly distanceKm: number;
}

export interface AirportAtc extends OnlineAtc {
  /** The lines of the controller's ATIS; empty without one. */
  readonly atis: readonly string[];
}

export interface AirportTraffic {
  readonly icao: string;
  readonly updatedAt: string;
  /** The viewer logged in with IVAO, but has to do so again before IVAO gives names. */
  readonly ivaoLoginEnded: boolean;
  readonly aircraft: readonly NearbyAircraft[];
  readonly atc: readonly AirportAtc[];
}

/** "RPLL - RPVM", or "-" without a flight plan. */
export function flightRoute({ departure, arrival }: NearbyAircraft): string {
  return departure || arrival ? `${departure || '?'} - ${arrival || '?'}` : '-';
}

const AIRPORT_TRAFFIC_API = `${environment.apiUrl.replace(/\/$/, '')}/airport-traffic`;
const REFRESH_MS = 30 * 1000;
/** How often it looks whether a refresh is due: after a look at another browser tab the next one is not on the beat. */
const CHECK_MS = 5 * 1000;
const UNAVAILABLE_MESSAGE = 'The live IVAO traffic is not available right now. It is tried again every 30 seconds.';

/** The live IVAO traffic of the airport on the Airports page. Loaded only between `watch` and `stop`. */
@Injectable({ providedIn: 'root' })
export class AirportTrafficService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AdminAuthService);

  /** Null until the first answer for an airport; the last answer stays while a refresh fails. */
  readonly traffic = signal<AirportTraffic | null>(null);
  readonly error = signal('');

  private icao = '';
  private timer: ReturnType<typeof setInterval> | undefined;
  private request?: Subscription;
  private lastLoadAt = 0;
  private readonly onVisible = (): void => this.loadIfDue();

  /** Follows one airport, in place of the one before. */
  watch(icao: string): void {
    if (icao !== this.icao) {
      this.request?.unsubscribe();
      this.icao = icao;
      this.lastLoadAt = 0;
      this.traffic.set(null);
      this.error.set('');
    }
    if (this.timer === undefined) {
      this.timer = setInterval(() => this.loadIfDue(), CHECK_MS);
      document.addEventListener('visibilitychange', this.onVisible);
    }
    this.loadIfDue();
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    document.removeEventListener('visibilitychange', this.onVisible);
  }

  /** Nothing is loaded while the browser tab is hidden: showing it again loads at once when the data is old. */
  private loadIfDue(): void {
    // Half a check of slack: a timer that fires a moment early must not put the refresh off to the next check.
    if (document.hidden || Date.now() - this.lastLoadAt < REFRESH_MS - CHECK_MS / 2) {
      return;
    }

    this.lastLoadAt = Date.now();
    this.request?.unsubscribe();
    this.request = this.http
      .get<AirportTraffic>(`${AIRPORT_TRAFFIC_API}/${this.icao}`, {
        // The log-in is sent along because the names are only for someone logged in.
        headers: this.auth.getAdminApiHeaders(),
      })
      .subscribe({
        next: (traffic) => {
          this.traffic.set(traffic);
          this.error.set('');
        },
        error: (error: HttpErrorResponse) =>
          this.error.set(
            error.status === 503
              ? UNAVAILABLE_MESSAGE
              : buildSubmitErrorMessage(error, { fallbackMessage: UNAVAILABLE_MESSAGE }),
          ),
      });
  }
}
