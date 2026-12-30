import { signal, untracked } from '@angular/core';
import * as L from 'leaflet';

import { TILE_ATTRIBUTION, TILE_URL, textElement } from '../leaflet-map';
import { AirportMapData, MapPoint } from './airport-map-data';

const MIN_ZOOM = 7;
const MAX_ZOOM = 19;
/** For an airport without a drawn runway. */
const PLAIN_ZOOM = 15;
/** Below these zoom levels the taxiway letters, and all but the main ones with the small labels, are hidden. */
const FAR_ZOOM = 14;
export const CLOSE_ZOOM = 16;
/** Metres. */
const TAXIWAY_WIDTH = 22;
const TAXILANE_WIDTH = 12;
const CENTRE_LINE_WIDTH = 1.6;
const CENTRE_LINE_DASHES = [30, 20];
const FIT_PADDING: L.PointTuple = [28, 28];

/**
 * An airport drawn over faded OpenStreetMap tiles, without spots or aircraft: what the map of the Airports page and the
 * parking map editor have in common. Styles: airport-map.css and leaflet-map.css.
 */
export class AirportMapView {
  /** The map exists once its box has a size: it can be made while its tab is hidden. */
  readonly map = signal<L.Map | null>(null);
  /** Until the visitor moves the map, it keeps showing the whole airport when its box changes size. */
  movedByVisitor = false;

  private readonly airportLayer = L.layerGroup();
  /** The lines drawn as wide as they really are, with that width in metres. */
  private scaledLines: { line: L.Polyline; width: number; dashed: boolean }[] = [];
  private bounds: L.LatLngBounds | null = null;
  private position: MapPoint | null = null;
  private resizeObserver?: ResizeObserver;

  /** `onZoom` runs each time the drawing is fitted to a zoom level. */
  constructor(private readonly onZoom: (zoom: number) => void) {}

  attach(host: HTMLElement): void {
    this.resizeObserver = new ResizeObserver(() => this.onResize(host));
    this.resizeObserver.observe(host);
  }

  destroy(): void {
    this.resizeObserver?.disconnect();
    untracked(this.map)?.remove();
  }

  draw(data: AirportMapData | null): void {
    const map = untracked(this.map);
    this.airportLayer.clearLayers();
    this.scaledLines = [];
    this.position = data?.position ?? null;
    if (!map || !data) {
      return;
    }

    for (const apron of data.aprons) {
      L.polygon(apron, { className: 'airport-apron', stroke: false, interactive: false }).addTo(this.airportLayer);
    }
    for (const taxiway of data.taxiways) {
      this.addScaledLine(taxiway.line, 'airport-taxiway', taxiway.lane ? TAXILANE_WIDTH : TAXIWAY_WIDTH);
    }
    for (const runway of data.runways) {
      this.addScaledLine(runway.line, 'airport-runway', runway.width);
    }
    for (const runway of data.runways) {
      this.addScaledLine(runway.line, 'airport-centre-line', CENTRE_LINE_WIDTH, true);
    }

    const named = new Set<string>();
    for (const terminal of data.terminals) {
      const shape = L.polygon(terminal.outline, { className: 'airport-terminal', weight: 1.5 }).addTo(
        this.airportLayer,
      );
      if (!terminal.name) {
        continue;
      }
      shape.bindTooltip(textElement('span', terminal.name), { sticky: true });
      const shortName = terminal.name.match(/^Terminal \d$/)?.[0];
      if (shortName && !named.has(shortName)) {
        named.add(shortName);
        this.addLabel(shape.getBounds().getCenter(), shortName, 'terminal', this.airportLayer);
      }
    }
    for (const point of data.holdingPositions) {
      L.circleMarker(point, { className: 'airport-hold', radius: 3, stroke: false, fillOpacity: 1 })
        .bindTooltip('Holding position')
        .addTo(this.airportLayer);
    }
    for (const label of data.taxiwayLabels) {
      this.addLabel(label.at, label.name, label.main ? 'taxiway' : 'taxiway airport-label--small', this.airportLayer);
    }
    for (const label of data.runwayLabels) {
      this.addLabel(label.at, label.name, 'runway', this.airportLayer);
    }

    const runwayPoints: MapPoint[] = data.runways.flatMap((runway) => runway.line);
    this.bounds = runwayPoints.length > 0 ? L.latLngBounds(runwayPoints) : null;
    this.movedByVisitor = false;
    this.fitAirport(map);
    this.scaleToZoom();
  }

  addLabel(at: L.LatLngExpression, text: string, kind: string, layer: L.LayerGroup): void {
    L.marker(at, {
      pane: 'airport-labels',
      interactive: false,
      keyboard: false,
      icon: L.divIcon({
        className: `airport-label airport-label--${kind}`,
        html: textElement('span', text),
        iconSize: [0, 0],
      }),
    }).addTo(layer);
  }

  /** Runways and taxiways keep their real width, and small labels only show when there is room for them. */
  scaleToZoom(): void {
    const map = untracked(this.map);
    const zoom = map?.getZoom();
    if (!map || zoom === undefined) {
      return;
    }

    const latitude = (map.getCenter().lat * Math.PI) / 180;
    const metresPerPixel = (156543.03 * Math.cos(latitude)) / 2 ** zoom;
    for (const { line, width, dashed } of this.scaledLines) {
      line.setStyle(
        dashed
          ? {
              weight: Math.max(width / metresPerPixel, 0.6),
              dashArray: CENTRE_LINE_DASHES.map((metres) => metres / metresPerPixel).join(' '),
            }
          : { weight: Math.max(width / metresPerPixel, 1.2) },
      );
    }

    const { classList } = map.getContainer();
    classList.toggle('airport-far', zoom < FAR_ZOOM);
    classList.toggle('airport-middle', zoom < CLOSE_ZOOM);
    classList.toggle('airport-no-spot-names', zoom < CLOSE_ZOOM + 1);
    this.onZoom(zoom);
  }

  private onResize(host: HTMLElement): void {
    if (!host.clientWidth || !host.clientHeight) {
      return;
    }

    const map = untracked(this.map);
    if (map) {
      map.invalidateSize({ animate: false });
      if (!this.movedByVisitor) {
        this.fitAirport(map);
      }
      return;
    }
    this.map.set(this.createMap(host));
  }

  private createMap(host: HTMLElement): L.Map {
    const map = L.map(host, {
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      zoomSnap: 0.25,
      zoomControl: false,
      // Leaflet fails when the map is removed (another page opened) in the middle of a zoom animation.
      zoomAnimation: false,
    });
    L.control.zoom({ position: 'bottomleft' }).addTo(map);
    L.tileLayer(TILE_URL, { maxZoom: MAX_ZOOM, attribution: TILE_ATTRIBUTION }).addTo(map);
    // Labels lie above the drawn shapes and under the aircraft.
    map.createPane('airport-labels').style.zIndex = '590';
    this.airportLayer.addTo(map);

    map.on('zoomend', () => this.scaleToZoom());
    const moved = (): void => {
      this.movedByVisitor = true;
    };
    map.on('dragstart', moved);
    for (const event of ['wheel', 'dblclick', 'keydown', 'touchmove'] as const) {
      host.addEventListener(event, moved, { passive: true });
    }
    map.getContainer().querySelector('.leaflet-control-zoom')?.addEventListener('click', moved);
    return map;
  }

  private fitAirport(map: L.Map): void {
    if (this.bounds) {
      map.fitBounds(this.bounds, { padding: FIT_PADDING, animate: false });
    } else if (this.position) {
      map.setView(this.position, PLAIN_ZOOM, { animate: false });
    }
  }

  private addScaledLine(points: MapPoint[], className: string, width: number, dashed = false): void {
    const line = L.polyline(points, { className, interactive: false, lineCap: dashed ? 'butt' : 'round' });
    line.addTo(this.airportLayer);
    this.scaledLines.push({ line, width, dashed });
  }
}
