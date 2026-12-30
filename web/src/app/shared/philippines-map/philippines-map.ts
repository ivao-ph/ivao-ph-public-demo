import { Location } from '@angular/common';
import {
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import * as L from 'leaflet';

import { LiveAircraft } from '../../services/airport-traffic.service';
import { AircraftLayer } from '../aircraft-layer';
import { MapPoint } from '../airport-map/airport-map-data';
import { TILE_ATTRIBUTION, TILE_URL, textElement } from '../leaflet-map';
import { PHILIPPINE_AIRPORTS, PhilippineAirport, isInternationalAirport } from '../philippine-airports';
import { FlightRoute, routeLines } from './route-line';

const MIN_ZOOM = 4;
const MAX_ZOOM = 13;
/** From here on the small airports show their code too. */
const NAMES_ZOOM = 7.5;
const AIRPORT_ZOOM = 8;
/** A route that needs a smaller zoom than this to fit is not fitted: the Philippines would be lost from sight. */
const MIN_ROUTE_ZOOM = 5;
const MAX_ROUTE_ZOOM = 9;
const FIT_PADDING: L.PointTuple = [28, 28];
const PHILIPPINES: L.LatLngBoundsLiteral = [
  [4.7, 116.8],
  [20.9, 126.8],
];

/** The pages that an airport's popup leads to. */
const LOUNGES = [
  { path: '/pilots-lounge', label: "Open in the Pilot's Lounge" },
  { path: '/atc-lounge', label: 'Open in the ATC Lounge' },
];

/**
 * The map of the Airports page: every Philippine airport and the live IVAO aircraft over faded OpenStreetMap tiles, with the
 * route of the chosen flight. Styles: philippines-map.css, map-frame.css, aircraft-layer.css and leaflet-map.css.
 */
@Component({
  selector: 'app-philippines-map',
  standalone: true,
  templateUrl: './philippines-map.html',
  styleUrls: ['../leaflet-map.css', '../map-frame.css', '../aircraft-layer.css', './philippines-map.css'],
})
export class PhilippinesMapComponent implements OnDestroy {
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  readonly aircraft = input.required<readonly LiveAircraft[]>();
  /** The chosen airport; empty for none. */
  readonly icao = input.required<string>();
  /** The session of the chosen flight; null for none. */
  readonly flight = input.required<number | null>();
  /** The route of the chosen flight, once it is known. */
  readonly route = input.required<FlightRoute | null>();
  readonly airportChosen = output<string>();
  readonly flightChosen = output<number | null>();

  readonly showAircraft = signal(true);
  readonly isFullScreen = signal(false);
  readonly canGoFullScreen = document.fullscreenEnabled;

  private readonly box = viewChild.required<ElementRef<HTMLDivElement>>('box');
  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');
  /** The map exists once its box has a size. */
  private readonly map = signal<L.Map | null>(null);
  private readonly airportMarkers = new Map<string, L.Marker>();
  private readonly aircraftLayer = new AircraftLayer((sessionId, isOpen) => this.onAircraftPopup(sessionId, isOpen));
  private readonly routeLayer = L.layerGroup();
  /** The flight whose route was brought into view: that is done once, not at each refresh. */
  private fittedFlight: number | null = null;
  private resizeObserver?: ResizeObserver;
  private isDestroyed = false;
  private readonly onFullScreenChange = (): void =>
    this.isFullScreen.set(document.fullscreenElement === this.box().nativeElement);

  constructor() {
    afterNextRender(() => {
      const host = this.host().nativeElement;
      this.resizeObserver = new ResizeObserver(() => this.onResize(host));
      this.resizeObserver.observe(host);
      document.addEventListener('fullscreenchange', this.onFullScreenChange);
    });

    effect(() => {
      const icao = this.icao();
      if (this.map()) {
        untracked(() => this.showAirport(icao));
      }
    });
    effect(() => {
      const aircraft = this.aircraft();
      if (this.map()) {
        untracked(() => this.aircraftLayer.draw(aircraft));
      }
    });
    effect(() => {
      const map = this.map();
      if (map && this.showAircraft()) {
        this.aircraftLayer.group.addTo(map);
      } else {
        this.aircraftLayer.group.remove();
      }
    });
    effect(() => {
      const flight = this.flight();
      if (this.map()) {
        untracked(() => this.showFlight(flight));
      }
    });
    effect(() => {
      // Also at each refresh: the line ends at the aircraft.
      const aircraft = this.aircraft();
      const route = this.route();
      if (this.map()) {
        untracked(() => this.drawRoute(route, aircraft));
      }
    });
  }

  ngOnDestroy(): void {
    this.isDestroyed = true;
    this.resizeObserver?.disconnect();
    document.removeEventListener('fullscreenchange', this.onFullScreenChange);
    this.map()?.remove();
  }

  toggleFullScreen(): void {
    const change = this.isFullScreen() ? document.exitFullscreen() : this.box().nativeElement.requestFullscreen();
    // The browser may refuse; the map then stays as it is.
    change.catch(() => undefined);
  }

  private onResize(host: HTMLElement): void {
    if (!host.clientWidth || !host.clientHeight) {
      return;
    }
    const map = untracked(this.map);
    if (map) {
      map.invalidateSize({ animate: false });
    } else {
      this.map.set(this.createMap(host));
    }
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
    const showNames = (): void => {
      map.getContainer().classList.toggle('country-far', map.getZoom() < NAMES_ZOOM);
    };
    map.on('zoomend', showNames);
    map.fitBounds(PHILIPPINES, { animate: false });
    showNames();
    L.control.zoom({ position: 'bottomleft' }).addTo(map);
    L.tileLayer(TILE_URL, { maxZoom: MAX_ZOOM, attribution: TILE_ATTRIBUTION }).addTo(map);
    // Airports lie above the route and under the aircraft.
    map.createPane('country-airports').style.zIndex = '590';
    this.routeLayer.addTo(map);
    for (const airport of PHILIPPINE_AIRPORTS) {
      this.airportMarkers.set(airport.icao, this.createAirport(airport).addTo(map));
    }
    return map;
  }

  private createAirport(airport: PhilippineAirport): L.Marker {
    const isLarge = isInternationalAirport(airport);
    const content = document.createElement('div');
    content.append(document.createElement('i'), textElement('span', airport.icao));
    return L.marker([airport.latitude, airport.longitude], {
      pane: 'country-airports',
      // A hundred stops for the Tab key: the airport field is the way there without a mouse.
      keyboard: false,
      title: `${airport.icao} - ${airport.name}`,
      zIndexOffset: isLarge ? 1000 : 0,
      icon: L.divIcon({
        className: isLarge ? 'country-airport country-airport--large' : 'country-airport',
        html: content,
        iconSize: [20, 20],
      }),
    }).on('click', () => {
      if (this.icao() === airport.icao) {
        this.openAirportPopup(airport.icao);
      } else {
        this.airportChosen.emit(airport.icao);
      }
    });
  }

  private showAirport(icao: string): void {
    const map = this.map()!;
    for (const [code, marker] of this.airportMarkers) {
      marker.getElement()?.classList.toggle('country-airport--chosen', code === icao);
    }
    const marker = this.airportMarkers.get(icao);
    if (marker) {
      map.setView(marker.getLatLng(), Math.max(map.getZoom(), AIRPORT_ZOOM), { animate: false });
      this.openAirportPopup(icao);
    } else {
      map.closePopup();
      map.fitBounds(PHILIPPINES, { animate: false });
    }
  }

  private openAirportPopup(icao: string): void {
    const marker = this.airportMarkers.get(icao);
    const airport = PHILIPPINE_AIRPORTS.find((item) => item.icao === icao);
    if (!marker || !airport) {
      return;
    }
    const content = document.createElement('div');
    content.className = 'country-popup';
    content.append(textElement('strong', `${icao} - ${airport.name}`));
    for (const { path, label } of LOUNGES) {
      const target = this.router.createUrlTree([path], { queryParams: { icao, view: 'airport' } });
      const link = document.createElement('a');
      link.textContent = label;
      link.href = this.location.prepareExternalUrl(this.router.serializeUrl(target));
      link.addEventListener('click', (event) => {
        // A click with a key held down opens a new tab, as for any other link.
        if (!event.ctrlKey && !event.metaKey && !event.shiftKey) {
          event.preventDefault();
          this.router.navigateByUrl(target);
        }
      });
      content.append(link);
    }
    L.popup({ offset: [0, -4] })
      .setLatLng(marker.getLatLng())
      .setContent(content)
      .openOn(this.map()!);
  }

  private showFlight(sessionId: number | null): void {
    if (sessionId === null) {
      this.fittedFlight = null;
      const open = this.aircraft().find((item) => this.aircraftLayer.markerOf(item.sessionId)?.isPopupOpen());
      if (open) {
        this.aircraftLayer.markerOf(open.sessionId)?.closePopup();
      }
      return;
    }
    const map = this.map()!;
    const marker = this.aircraftLayer.markerOf(sessionId);
    if (!marker) {
      return;
    }
    // A hidden layer has no popup to open.
    this.showAircraft.set(true);
    this.aircraftLayer.group.addTo(map);
    if (!marker.isPopupOpen()) {
      if (!map.getBounds().contains(marker.getLatLng())) {
        map.setView(marker.getLatLng(), map.getZoom(), { animate: false });
      }
      marker.openPopup();
    }
  }

  /** The popup and the route of a flight go together. */
  private onAircraftPopup(sessionId: number, isOpen: boolean): void {
    if (this.isDestroyed) {
      return;
    }
    if (isOpen && this.flight() !== sessionId) {
      this.flightChosen.emit(sessionId);
    } else if (!isOpen && this.flight() === sessionId) {
      this.flightChosen.emit(null);
    }
  }

  private drawRoute(route: FlightRoute | null, aircraft: readonly LiveAircraft[]): void {
    this.routeLayer.clearLayers();
    const item = aircraft.find(({ sessionId }) => sessionId === route?.sessionId);
    if (!route || !item) {
      return;
    }

    const { flown, direct } = routeLines(route, [item.latitude, item.longitude]);
    const addLine = (points: MapPoint[], className: string, options: L.PolylineOptions): void => {
      L.polyline(points, { className, interactive: false, ...options }).addTo(this.routeLayer);
    };
    if (flown.length > 1) {
      addLine(flown, 'route-line route-line--case', { weight: 6 });
      addLine(flown, 'route-line', { weight: 3 });
    }
    for (const line of direct) {
      addLine(line, 'route-line', { weight: 3, dashArray: '3 8' });
    }

    if (this.fittedFlight !== route.sessionId) {
      this.fittedFlight = route.sessionId;
      this.fitRoute([...flown, ...direct.flat()]);
      // Keeps the open popup inside the map that has just moved.
      this.aircraftLayer.markerOf(route.sessionId)?.getPopup()?.update();
    }
  }

  private fitRoute(points: MapPoint[]): void {
    const map = this.map()!;
    if (points.length < 2) {
      return;
    }
    const bounds = L.latLngBounds(points);
    const zoom = map.getBoundsZoom(bounds, false, L.point(FIT_PADDING).multiplyBy(2));
    if (zoom >= MIN_ROUTE_ZOOM && !(map.getBounds().contains(bounds) && zoom - map.getZoom() < 1)) {
      map.fitBounds(bounds, { padding: FIT_PADDING, maxZoom: MAX_ROUTE_ZOOM, animate: false });
    }
  }
}
