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

import { LiveAircraft } from '../../services/airport-traffic.service';
import { AircraftLayer } from '../aircraft-layer';
import { AirportParkingSpot, isSimulatorSource } from '../airport-parking';
import { textElement } from '../leaflet-map';
import { AirportMapData } from './airport-map-data';
import { AirportMapView, CLOSE_ZOOM } from './airport-map-view';
import { parkingPopupContent } from './parking-popup';

const SPOT_ZOOM = 18;

/**
 * The map of the lounges' Airport tab: the airport drawn over faded OpenStreetMap tiles, with its parking spots and the
 * live IVAO aircraft. Styles: airport-map.css, map-frame.css, aircraft-layer.css and leaflet-map.css; colors:
 * --c-airport-* in styles-theme.css.
 */
@Component({
  selector: 'app-airport-map',
  standalone: true,
  templateUrl: './airport-map.html',
  styleUrls: ['../leaflet-map.css', '../map-frame.css', '../aircraft-layer.css', './airport-map.css'],
})
export class AirportMapComponent implements OnDestroy {
  /** Null while it is loading. */
  readonly data = input.required<AirportMapData | null>();
  readonly spots = input.required<readonly AirportParkingSpot[]>();
  readonly aircraft = input.required<readonly LiveAircraft[]>();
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
  private readonly aircraftLayer = new AircraftLayer();
  private readonly spotMarkers = new Map<number, L.CircleMarker>();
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
        untracked(() => this.aircraftLayer.draw(aircraft));
      }
    });
    effect(() => this.toggleLayer(this.gateLayer, this.showGates()));
    effect(() => this.toggleLayer(this.aircraftLayer.group, this.showAircraft()));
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

  private goTo(target: { spotId: number } | { sessionId: number }): void {
    const map = this.map();
    const isSpot = 'spotId' in target;
    const marker = isSpot ? this.spotMarkers.get(target.spotId) : this.aircraftLayer.markerOf(target.sessionId);
    if (!map || !marker) {
      return;
    }

    // A hidden layer has no popup to open.
    if (isSpot) {
      this.showGates.set(true);
      this.gateLayer.addTo(map);
    } else {
      this.showAircraft.set(true);
      this.aircraftLayer.group.addTo(map);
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
