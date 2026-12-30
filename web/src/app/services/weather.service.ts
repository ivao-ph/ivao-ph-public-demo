import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, WritableSignal, computed, inject, signal } from '@angular/core';

import { environment } from '../../environments/environment';
import { getAuthHeader } from '../app';
import { buildSubmitErrorMessage } from '../shared/submit-error-utils';

/** A report from the closest airport that publishes one, shown when the airport asked for has none. */
export interface NearbyReport {
  readonly icao: string;
  readonly name: string;
  readonly distanceKm: number;
  /** Compass direction from the airport asked for, e.g. "NE". */
  readonly direction: string;
  readonly report: string;
}

/** The latest METAR or TAF of one airport, as returned by GET /api/weather/:icao/metar and /taf. */
export interface AirportReport {
  readonly icao: string;
  /** Null when the airport publishes none. */
  readonly report: string | null;
  readonly nearest: NearbyReport | null;
}

/** The model forecast of one airport, as returned by GET /api/weather/:icao/model. */
export interface AirportModelForecast {
  readonly icao: string;
  readonly forecast: ModelForecast | null;
}

/** One NOTAM, as returned by GET /api/weather/:icao/notam. Times are UTC ISO 8601. */
export interface Notam {
  readonly number: string;
  /** N = new, R = replacement, C = cancellation. */
  readonly type: string;
  readonly status: 'active' | 'upcoming';
  readonly from: string;
  /** Null when no end time is published. */
  readonly to: string | null;
  /** "EST" (estimated end) or "PERM" (permanent), when marked so. */
  readonly estPerm: string | null;
  readonly text: string;
  readonly qCode: string | null;
}

/** The NOTAMs of one airport, as returned by GET /api/weather/:icao/notam. */
export interface AirportNotams {
  readonly icao: string;
  readonly notams: readonly Notam[];
}

/** One weather card: it shows its own loading or error state while the others may already be showing data. */
export interface WeatherCard<T> {
  readonly status: 'loading' | 'loaded' | 'error';
  readonly data: T | null;
  readonly error: string;
}

export const loadingCard = <T>(): WeatherCard<T> => ({ status: 'loading', data: null, error: '' });

/** One hourly step of the ECMWF model forecast (UTC). A value is null when the model gives none. */
export interface ModelForecastHour {
  readonly time: string;
  readonly tempC: number | null;
  readonly dewpointC: number | null;
  readonly qnhHpa: number | null;
  readonly windDirection: number | null;
  readonly windKt: number | null;
  readonly gustKt: number | null;
  readonly cloudCoverPct: number | null;
  readonly precipMm: number | null;
}

/** ECMWF model data for the airport's position. Model values, not an official forecast. */
export interface ModelForecast {
  readonly model: string;
  readonly hours: readonly ModelForecastHour[];
}

const WEATHER_API = `${environment.apiUrl.replace(/\/$/, '')}/weather`;
const ICAO_PATTERN = /^[A-Z]{4}$/;
const WEATHER_UNAVAILABLE_MESSAGE = 'The weather is not available right now. Please try again in a few moments.';
const PLAIN_ENGLISH_KEY = 'ivao_notam_plain_english_v1';

function readPlainEnglish(): boolean {
  try {
    return localStorage.getItem(PLAIN_ENGLISH_KEY) === 'true';
  } catch {
    // Storage unavailable: start with the NOTAMs as written.
    return false;
  }
}

/**
 * The Weather & NOTAMs lookup, shared by every page that shows it (Pilot's Lounge and ATC Lounge): the airport typed,
 * the cards loaded, the "Plain English" switch and the pasted NOTAM on one page are the ones shown on the other.
 */
@Injectable({ providedIn: 'root' })
export class WeatherService {
  private readonly http = inject(HttpClient);

  /** The lookup starts empty: no code typed, nothing loaded, no message. */
  readonly icao = signal('');
  readonly error = signal('');
  /** The airport the cards below belong to; empty until a lookup starts. */
  readonly shownIcao = signal('');
  readonly metarCard = signal<WeatherCard<AirportReport>>(loadingCard());
  readonly tafCard = signal<WeatherCard<AirportReport>>(loadingCard());
  readonly modelCard = signal<WeatherCard<AirportModelForecast>>(loadingCard());
  readonly notamCard = signal<WeatherCard<AirportNotams>>(loadingCard());
  /** The NOTAMs already in force and the ones that start later, shown as two separate lists. */
  readonly activeNotams = computed(() => this.notamCard().data?.notams.filter((n) => n.status === 'active') ?? []);
  readonly upcomingNotams = computed(() => this.notamCard().data?.notams.filter((n) => n.status === 'upcoming') ?? []);
  /** True while the METAR, TAF or model forecast is loading ("Reload weather" stays disabled). */
  readonly reportsLoading = computed(
    () =>
      this.shownIcao() !== '' &&
      [this.metarCard(), this.tafCard(), this.modelCard()].some((card) => card.status === 'loading'),
  );
  /** True while the NOTAMs are loading ("Reload NOTAMs" stays disabled). */
  readonly notamsLoading = computed(() => this.shownIcao() !== '' && this.notamCard().status === 'loading');
  /** True while any of the cards is still loading (the lookup button stays disabled). */
  readonly loading = computed(() => this.reportsLoading() || this.notamsLoading());
  /** Whether the listed NOTAMs are shown decoded. Off at first, and remembered in this browser. */
  readonly plainEnglish = signal(readPlainEnglish());
  /** Whether the "Paste a NOTAM" box is open. */
  readonly pasting = signal(false);
  /** What is in that box. Kept only while the site is open: never sent or saved. */
  readonly pasted = signal('');

  setPlainEnglish(on: boolean): void {
    this.plainEnglish.set(on);
    try {
      localStorage.setItem(PLAIN_ENGLISH_KEY, String(on));
    } catch {
      // Storage unavailable: the choice applies until the page is reloaded.
    }
  }

  /** Keeps the code to letters (ICAO codes have no digits or spaces), in capitals, at most 4 of them. */
  setIcaoFromInput(input: HTMLInputElement): void {
    const icao = input.value
      .replace(/[^A-Za-z]/g, '')
      .toUpperCase()
      .slice(0, 4);
    input.value = icao;
    this.icao.set(icao);
  }

  /** Loads the METAR, TAF, model forecast and NOTAMs of the typed airport; each card appears as soon as its data does. */
  fetch(): void {
    const icao = this.icao();
    this.shownIcao.set('');
    // Asking for an airport leads back to its reports.
    this.pasting.set(false);

    if (!ICAO_PATTERN.test(icao)) {
      this.error.set('Enter a 4-letter airport ICAO code, for example RPLL.');
      return;
    }

    this.error.set('');
    this.metarCard.set(loadingCard());
    this.tafCard.set(loadingCard());
    this.modelCard.set(loadingCard());
    this.notamCard.set(loadingCard());
    this.shownIcao.set(icao);

    this.loadReports(icao);
    this.loadNotams(icao);
  }

  /** Looks up the airport chosen on the Airports page; nothing is loaded again when it is already the one shown. */
  showAirport(icao: string): void {
    if (this.shownIcao() !== icao) {
      this.icao.set(icao);
      this.fetch();
    }
  }

  /** Loads the METAR, TAF and model forecast of the airport shown again; the NOTAMs stay as they are. */
  reloadReports(): void {
    const icao = this.shownIcao();
    if (icao && !this.reportsLoading()) {
      this.loadReports(icao);
    }
  }

  /** Loads the NOTAMs of the airport shown again; the weather stays as it is. */
  reloadNotams(): void {
    const icao = this.shownIcao();
    if (icao && !this.notamsLoading()) {
      this.loadNotams(icao);
    }
  }

  private loadReports(icao: string): void {
    this.loadCard<AirportReport>(icao, 'metar', this.metarCard);
    this.loadCard<AirportReport>(icao, 'taf', this.tafCard);
    this.loadCard<AirportModelForecast>(icao, 'model', this.modelCard);
  }

  private loadNotams(icao: string): void {
    this.loadCard<AirportNotams>(icao, 'notam', this.notamCard);
  }

  private loadCard<T>(
    icao: string,
    part: 'metar' | 'taf' | 'model' | 'notam',
    card: WritableSignal<WeatherCard<T>>,
  ): void {
    // On a reload the data already shown stays on screen until the answer arrives, so the page does not jump.
    card.update((current) => ({ status: 'loading', data: current.data, error: '' }));
    this.http
      .get<T>(`${WEATHER_API}/${icao}/${part}`, { headers: new HttpHeaders({ Authorization: getAuthHeader() }) })
      .subscribe({
        next: (data) => {
          // A newer lookup for another airport may have started meanwhile; its cards must not be overwritten.
          if (this.shownIcao() === icao) {
            card.set({ status: 'loaded', data, error: '' });
          }
        },
        error: (error: HttpErrorResponse) => {
          if (this.shownIcao() === icao) {
            card.set({
              status: 'error',
              data: null,
              error:
                error.status === 503
                  ? WEATHER_UNAVAILABLE_MESSAGE
                  : buildSubmitErrorMessage(error, { fallbackMessage: WEATHER_UNAVAILABLE_MESSAGE }),
            });
          }
        },
      });
  }
}
