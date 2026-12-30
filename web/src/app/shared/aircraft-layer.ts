import * as L from 'leaflet';

import { LiveAircraft, flightRoute } from '../services/airport-traffic.service';
import { textElement } from './leaflet-map';
import { formatAltitudeFt } from './traffic-format';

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
 * The live IVAO aircraft on a map. Each keeps its marker between refreshes, so an open popup stays open. Styles:
 * aircraft-layer.css.
 */
export class AircraftLayer {
  readonly group = L.layerGroup();
  private readonly markers = new Map<number, AircraftMarker>();

  /** `onPopup` hears of a popup that opened or closed. */
  constructor(private readonly onPopup?: (sessionId: number, isOpen: boolean) => void) {}

  markerOf(sessionId: number): L.Marker | undefined {
    return this.markers.get(sessionId)?.marker;
  }

  draw(aircraft: readonly LiveAircraft[]): void {
    const present = new Set(aircraft.map((item) => item.sessionId));
    for (const [sessionId, { marker }] of this.markers) {
      if (!present.has(sessionId)) {
        marker.remove();
        this.group.removeLayer(marker);
        this.markers.delete(sessionId);
      }
    }

    for (const item of aircraft) {
      const look = [item.callsign, item.heading, item.onGround].join('|');
      const known = this.markers.get(item.sessionId);
      if (known) {
        known.marker.setLatLng([item.latitude, item.longitude]);
        known.marker.setPopupContent(aircraftPopup(item));
        if (known.look !== look) {
          known.look = look;
          known.marker.setIcon(aircraftIcon(item));
        }
        continue;
      }

      const marker = L.marker([item.latitude, item.longitude], {
        icon: aircraftIcon(item),
        alt: `Aircraft ${item.callsign}`,
      })
        .bindPopup(aircraftPopup(item))
        .on('popupopen', () => this.onPopup?.(item.sessionId, true))
        .on('popupclose', () => this.onPopup?.(item.sessionId, false))
        .addTo(this.group);
      this.markers.set(item.sessionId, { marker, look });
    }
  }
}

function aircraftIcon(item: LiveAircraft): L.DivIcon {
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

function aircraftPopup(item: LiveAircraft): HTMLElement {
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
