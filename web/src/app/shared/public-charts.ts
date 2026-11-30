import { environment } from '../../environments/environment';

/**
 * The separate Charts page is switched off: visitors find the charts with the Charts search on the Pilot's Lounge and
 * the ATC Lounge. While off, /charts goes to the Pilot's Lounge and the menu has no Charts link. Set to true to bring
 * the page back.
 */
export const CHARTS_PAGE_ENABLED: boolean = false;

/** The public routes of the charts managed on Data Management > Charts. */
export const CHARTS_API = `${environment.apiUrl.replace(/\/$/, '')}/charts`;

/**
 * Which airports a chart is listed for: one airport (or none), a list of airports, or every Philippine airport.
 * The backend's charts/chart-airports.ts says the same.
 */
export type ChartAirportMode = 'SINGLE' | 'MULTIPLE' | 'COUNTRY';

/** The most airports one chart can list. */
export const MAX_CHART_AIRPORTS = 50;

/** What a chart for every Philippine airport is called. */
export const ALL_PHILIPPINE_AIRPORTS_LABEL = 'All Philippine Airports';

/** A Philippine airport ICAO code: 4 letters starting with RP. */
export const PHILIPPINE_ICAO_PATTERN = /^RP[A-Z]{2}$/;

/** The airport fields of a chart, as both the public and the Data Management API return them. */
export interface ChartAirports {
  airport_mode: ChartAirportMode;
  /** Set for a SINGLE chart only; empty when it belongs to no airport. */
  airport_icao: string | null;
  /** Filled for a MULTIPLE chart only. */
  airport_icaos: string[];
}

/** A chart as the public API returns it: enabled charts only. */
export interface PublicChart extends ChartAirports {
  id: number;
  chart_name: string;
  description: string | null;
  /** The page a link chart opens in a new tab; null for a chart that holds a PDF. */
  link_url: string | null;
  /** The link points to a PDF: it can be downloaded (the server fetches it) as well as opened. */
  link_is_pdf: boolean;
  /** The file fields are null for a link. */
  file_name: string | null;
  file_size: number | null;
}

/** The airports a chart names. Empty for a chart of no airport and for a chart of every Philippine airport. */
export function namedChartAirports(chart: ChartAirports): string[] {
  if (chart.airport_mode === 'COUNTRY') {
    return [];
  }
  if (chart.airport_mode === 'MULTIPLE') {
    return chart.airport_icaos;
  }
  return chart.airport_icao ? [chart.airport_icao] : [];
}

/** Whether a search for an airport finds this chart. */
export function chartCoversAirport(chart: ChartAirports, icao: string): boolean {
  return chart.airport_mode === 'COUNTRY'
    ? PHILIPPINE_ICAO_PATTERN.test(icao)
    : namedChartAirports(chart).includes(icao);
}

/** The id of an airport's heading on the Charts page, so a link can lead to that airport's charts. */
export const airportChartsAnchor = (icao: string): string => `airport-${icao}`;

/** The id of the whole chart list on the Charts page. */
export const CHART_LIST_ANCHOR = 'chart-list';

/** Smoothly scrolls to an element of the page (instantly for people who prefer reduced motion). */
export function scrollToAnchor(anchor: string): void {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.getElementById(anchor)?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
}
