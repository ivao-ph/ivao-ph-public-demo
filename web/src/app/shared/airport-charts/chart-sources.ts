/** A website that publishes Philippine airport charts or airport information; the Charts tab of the lounges links to it. */
export interface ChartSource {
  readonly name: string;
  readonly description: string;
  readonly url: (icao: string) => string;
}

export const CHART_SOURCES: readonly ChartSource[] = [
  {
    name: 'Navigraph',
    description: 'Airport page with a chart preview. Full charts need a Navigraph subscription.',
    url: (icao) => `https://navigraph.com/airport/${icao}`,
  },
  {
    name: 'SkyVector',
    description: 'Airport information, runways and frequencies on a free map.',
    url: (icao) => `https://skyvector.com/airport/${icao}`,
  },
  {
    name: 'CAAP eAIP (official)',
    description: 'The Philippine AIP of the Aeronautical Information Service. Needs a CAAP AIS account.',
    url: () => 'https://ais.caap.gov.ph/aip',
  },
];
