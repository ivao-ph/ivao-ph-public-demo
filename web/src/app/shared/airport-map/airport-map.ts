import {
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import * as L from 'leaflet';

import { NearbyAircraft, flightRoute } from '../../services/airport-traffic.service';
import { AirportParkingSpot, isSimulatorSource } from '../airport-parking';
import { textElement } from '../leaflet-map';
import { parkingPopupContent } from '../parking-search/parking-popup';
import { formatAltitudeFt } from '../traffic-format';
import { AirportMapData } from './airport-map-data';
import { AirportMapView, CLOSE_ZOOM } from './airport-map-view';

const SPOT_ZOOM = 18;

const PLANE_SHAPE =
  'M12 1.5c-.9 0-1.5 1-1.5 2.4v5L2 14v2.2l8.5-2.6v5L8 20.5V22l4-1 4 1v-1.5l-2.5-1.9v-5L22 16.2V14l-8.5-5.1v-5' +
  'C13.5 2.5 12.9 1.5 12 1.5z';
const SVG = 'http://www.w3.org/2000/svg';

interface AircraftMarker {
  readonly marker: L.Marker;
  /** What the icon shows; it is only drawn again when this changes. */
  look: string;
}

/**
 * The map of the Airports page: the airport drawn over faded OpenStreetMap tiles, with its parking spots and the live IVAO
 * aircraft. Each aircraft keeps its marker between refreshes, so an open popup stays open. Styles: airport-map.css and
 * leaflet-map.css; colors: --c-airport-* in styles-theme.css.
 */
@Component({
  selector: 'app-airport-map',
  standalone: true,
  templateUrl: './airport-map.html',
  styleUrls: ['../leaflet-map.css', './airport-map.css'],
})
export class AirportMapComponent implements OnDestroy {
  /** Null while it is loading. */
  readonly data = input.required<AirportMapData | null>();
  readonly spots = input.required<readonly AirportParkingSpot[]>();
  readonly aircraft = input.required<readonly NearbyAircraft[]>();
  /** The spot or aircraft to go to, as a new object each time one is chosen. */
  readonly focused = input<{ spotId: number } | { sessionId: number } | null>(null);

  readonly showGates = signal(true);
  readonly showAircraft = signal(true);
  readonly isFullScreen = signal(false);
  readonly canGoFullScreen = document.fullscreenEnabled;
  readonly hasSimulatorSpots = computed(() => this.spots().some((spot) => isSimulatorSource(spot.source)));

  private readonly box = viewChild.required<ElementRef<HTMLDivElement>>('box');
  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');
  private readonly view = new AirportMapView((zoom) => this.sizeSpots(zoom));
  private readonly map = this.view.map;
  private readonly gateLayer = L.layerGroup();
  private readonly aircraftLayer = L.layerGroup();
  private readonly spotMarkers = new Map<number, L.CircleMarker>();
  private readonly aircraftMarkers = new Map<number, AircraftMarker>();
  private readonly onFullScreenChange = (): void =>
    this.isFullScreen.set(document.fullscreenElement === this.box().nativeElement);

  constructor() {
    afterNextRender(() => {
      this.view.attach(this.host().nativeElement);
      document.addEventListener('fullscreenchange', this.onFullScreenChange);
    });

    effect(() => {
      const data = this.data();
      if (this.map()) {
        untracked(() => this.view.draw(data));
      }
    });
    effect(() => {
      const spots = this.spots();
      if (this.map()) {
        untracked(() => this.drawSpots(spots));
      }
    });
    effect(() => {
      const aircraft = this.aircraft();
      if (this.map()) {
        untracked(() => this.drawAircraft(aircraft));
      }
    });
    effect(() => this.toggleLayer(this.gateLayer, this.showGates()));
    effect(() => this.toggleLayer(this.aircraftLayer, this.showAircraft()));
    effect(() => {
      const focused = this.focused();
      if (focused && this.map()) {
        untracked(() => this.goTo(focused));
      }
    });
  }

  ngOnDestroy(): void {
    document.removeEventListener('fullscreenchange', this.onFullScreenChange);
    this.view.destroy();
  }

  toggleFullScreen(): void {
    const change = this.isFullScreen() ? document.exitFullscreen() : this.box().nativeElement.requestFullscreen();
    // The browser may refuse; the map then stays as it is.
    change.catch(() => undefined);
  }

  private toggleLayer(layer: L.LayerGroup, isShown: boolean): void {
    const map = this.map();
    if (map) {
      if (isShown) {
        layer.addTo(map);
      } else {
        layer.remove();
      }
    }
  }

  private drawSpots(spots: readonly AirportParkingSpot[]): void {
    this.gateLayer.clearLayers();
    this.spotMarkers.clear();
    for (const spot of spots) {
      const marker = L.circleMarker([spot.latitude, spot.longitude], {
        radius: 5,
        weight: 2,
        fillOpacity: 1,
        className: isSimulatorSource(spot.source) ? 'airport-spot airport-spot--simulator' : 'airport-spot',
      })
        .bindTooltip(textElement('span', spot.stand_name ?? ''))
        .bindPopup(parkingPopupContent(spot))
        .addTo(this.gateLayer);
      this.spotMarkers.set(spot.id, marker);
      this.view.addLabel(marker.getLatLng(), spot.stand_name ?? '', 'spot', this.gateLayer);
    }
    this.view.scaleToZoom();
  }

  private drawAircraft(aircraft: readonly NearbyAircraft[]): void {
    const present = new Set(aircraft.map((item) => item.sessionId));
    for (const [sessionId, { marker }] of this.aircraftMarkers) {
      if (!present.has(sessionId)) {
        marker.remove();
        this.aircraftLayer.removeLayer(marker);
        this.aircraftMarkers.delete(sessionId);
      }
    }

    for (const item of aircraft) {
      const look = [item.callsign, item.heading, item.onGround].join('|');
      const known = this.aircraftMarkers.get(item.sessionId);
      if (known) {
        known.marker.setLatLng([item.latitude, item.longitude]);
        known.marker.setPopupContent(this.aircraftPopup(item));
        if (known.look !== look) {
          known.look = look;
          known.marker.setIcon(this.aircraftIcon(item));
        }
        continue;
      }

      const marker = L.marker([item.latitude, item.longitude], {
        icon: this.aircraftIcon(item),
        alt: `Aircraft ${item.callsign}`,
      })
        .bindPopup(this.aircraftPopup(item))
        .addTo(this.aircraftLayer);
      this.aircraftMarkers.set(item.sessionId, { marker, look });
    }
  }

  private aircraftIcon(item: NearbyAircraft): L.DivIcon {
    const content = document.createElement('div');
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '26');
    svg.setAttribute('height', '26');
    svg.style.transform = `rotate(${item.heading}deg)`;
    const shape = document.createElementNS(SVG, 'path');
    shape.setAttribute('d', PLANE_SHAPE);
    svg.append(shape);
    content.append(svg, textElement('span', item.callsign));
    return L.divIcon({
      className: item.onGround ? 'airport-aircraft airport-aircraft--parked' : 'airport-aircraft',
      html: content,
      iconSize: [26, 26],
      popupAnchor: [0, -12],
    });
  }

  private aircraftPopup(item: NearbyAircraft): HTMLElement {
    const content = document.createElement('div');
    const details = document.createElement('dl');
    details.className = 'airport-popup';
    const rows = [
      ['Pilot', item.name || item.vid],
      ['Aircraft', item.aircraft || 'No flight plan'],
      ['From - To', flightRoute(item)],
      ['Altitude', item.onGround ? 'On ground' : formatAltitudeFt(item.altitudeFt)],
      ['Speed', item.groundSpeedKt === null ? '-' : `${item.groundSpeedKt} kt`],
    ];
    for (const [name, value] of rows) {
      details.append(textElement('dt', name), textElement('dd', value));
    }
    content.append(textElement('strong', item.callsign), details);
    return content;
  }

  private goTo(target: { spotId: number } | { sessionId: number }): void {
    const map = this.map();
    const isSpot = 'spotId' in target;
    const marker = isSpot ? this.spotMarkers.get(target.spotId) : this.aircraftMarkers.get(target.sessionId)?.marker;
    if (!map || !marker) {
      return;
    }

    // A hidden layer has no popup to open.
    if (isSpot) {
      this.showGates.set(true);
      this.gateLayer.addTo(map);
    } else {
      this.showAircraft.set(true);
      this.aircraftLayer.addTo(map);
    }
    this.view.movedByVisitor = true;
    map.setView(marker.getLatLng(), isSpot ? SPOT_ZOOM : map.getZoom());
    marker.openPopup();
    this.box().nativeElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  private sizeSpots(zoom: number): void {
    const radius = zoom < CLOSE_ZOOM ? 2.5 : zoom < CLOSE_ZOOM + 1 ? 4 : 6;
    this.spotMarkers.forEach((marker) => marker.setRadius(radius));
  }
}
