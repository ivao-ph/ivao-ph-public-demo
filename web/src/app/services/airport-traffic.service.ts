import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import { environment } from '../../environments/environment';
import { buildSubmitErrorMessage } from '../shared/submit-error-utils';
import { AdminAuthService } from './admin-auth.service';
import { OnlineAtc } from './online-traffic.service';

/** An aircraft on the map, as returned by GET /api/airport-traffic. */
export interface LiveAircraft {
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
}

export interface AirportAtc extends OnlineAtc {
  /** The lines of the controller's ATIS; empty without one. */
  readonly atis: readonly string[];
}

export interface LiveTraffic {
  readonly updatedAt: string;
  /** The viewer logged in with IVAO, but has to do so again before IVAO gives names. */
  readonly ivaoLoginEnded: boolean;
  /** Some names are still on their way from IVAO. */
  readonly namesLoading: boolean;
  readonly aircraft: readonly LiveAircraft[];
  readonly atc: readonly AirportAtc[];
}

/** "RPLL - RPVM", or "-" without a flight plan. */
export function flightRoute({ departure, arrival }: LiveAircraft): string {
  return departure || arrival ? `${departure || '?'} - ${arrival || '?'}` : '-';
}

export const AIRPORT_TRAFFIC_API = `${environment.apiUrl.replace(/\/$/, '')}/airport-traffic`;
const REFRESH_MS = 30 * 1000;
/** How often it looks whether a refresh is due: after a look at another browser tab the next one is not on the beat. */
const CHECK_MS = 5 * 1000;
const UNAVAILABLE_MESSAGE = 'The live IVAO traffic is not available right now. It is tried again every 30 seconds.';

/**
 * The live IVAO traffic within 100 km of an airport (the lounges) or of the whole Philippines (the Airports page). Loaded
 * only between `watch` and `stop`.
 */
@Injectable({ providedIn: 'root' })
export class AirportTrafficService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AdminAuthService);

  /** Null until the first answer for what is watched; the last answer stays while a refresh fails. */
  readonly traffic = signal<LiveTraffic | null>(null);
  readonly error = signal('');

  /** An airport's code, empty for the whole country; null before the first use. */
  private icao: string | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private request?: Subscription;
  private lastLoadAt = 0;
  private readonly onVisible = (): void => this.loadIfDue();

  /** Follows an airport, or the whole country without one, in place of what was followed before. */
  watch(icao = ''): void {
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
      .get<LiveTraffic>(this.icao ? `${AIRPORT_TRAFFIC_API}/${this.icao}` : AIRPORT_TRAFFIC_API, {
        // The log-in is sent along because the names are only for someone logged in.
        headers: this.auth.getAdminApiHeaders(),
      })
      .subscribe({
        next: (traffic) => {
          this.traffic.set(traffic);
          this.error.set('');
          if (traffic.namesLoading) {
            // The next check loads again, so the names do not wait for the next refresh.
            this.lastLoadAt = 0;
          }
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
