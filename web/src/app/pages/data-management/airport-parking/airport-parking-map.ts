import { HttpClient } from '@angular/common/http';
import {
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import * as L from 'leaflet';

import { AirportMapData, MapPoint, airportMapUrl } from '../../../shared/airport-map/airport-map-data';
import { AirportMapView, CLOSE_ZOOM } from '../../../shared/airport-map/airport-map-view';
import { isSimulatorSource } from '../../../shared/airport-parking';
import { textElement } from '../../../shared/leaflet-map';
import { ParkingMapEditor } from './airport-parking-map-editor';
import { roundPlace } from './airport-parking-moves';
import { ParkingRow } from './airport-parking-row';

/** The size of the area that takes a click or a drag; the drawn dot in it is smaller. */
const SPOT_SIZE = 26;
/** A press moved less than this many pixels is a click, not a selection box. */
const BOX_START = 5;

interface SpotMarker {
  readonly marker: L.Marker;
  readonly dot: HTMLElement;
  readonly name: HTMLElement;
  /** As last loaded: the marker outlives a reload of the list. */
  spot: ParkingRow;
}

/** What the selected spots are changed to. */
export type BulkChange = { is_active: boolean } | { terminal_name: string };

/**
 * The map editor of Data Management > Airport Parking: every spot of the airport, also those the public does not see. It
 * only reports what the user did; the page saves. Styles: airport-parking-map.css over those of the public airport map.
 */
@Component({
  selector: 'app-airport-parking-map',
  standalone: true,
  templateUrl: './airport-parking-map.html',
  styleUrls: [
    '../../../shared/leaflet-map.css',
    '../../../shared/map-frame.css',
    '../../../shared/airport-map/airport-map.css',
    './airport-parking-map.css',
  ],
})
export class AirportParkingMapComponent implements OnDestroy {
  readonly terminals = input.required<readonly string[]>();
  readonly spotChosen = output<ParkingRow>();
  readonly placeChosen = output<MapPoint>();
  readonly movesSaved = output<void>();
  readonly bulkChosen = output<BulkChange>();

  readonly editor = inject(ParkingMapEditor);
  readonly showDisabled = signal(true);
  readonly showHidden = signal(true);
  readonly mapError = signal('');

  readonly message = computed(() => {
    const selected = this.editor.selected().size;
    const moved = this.editor.moves().size;
    if (this.editor.tool() === 'select') {
      return selected ? `${count(selected)} selected` : 'Drag a box around spots, or click them one by one.';
    }
    if (moved) {
      return `${count(moved)} moved, not saved yet`;
    }
    switch (this.editor.tool()) {
      case 'move':
        return 'Drag a spot to its right place. Nothing changes until you save.';
      case 'add':
        return 'Click the place of the new spot.';
      default:
        return 'Click a spot to edit or delete it.';
    }
  });

  private readonly http = inject(HttpClient);
  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');
  private readonly view = new AirportMapView((zoom) => this.sizeSpots(zoom));
  private readonly map = this.view.map;
  private readonly data = signal<AirportMapData | null>(null);
  private readonly spotLayer = L.layerGroup();
  private readonly trailLayer = L.layerGroup();
  private readonly markers = new Map<number, SpotMarker>();

  /** The spots drawn. A moved one always is, so no unsaved change is out of sight. */
  private readonly shownSpots = computed(() => {
    const moves = this.editor.moves();
    const showDisabled = this.showDisabled();
    const showHidden = this.showHidden();
    return this.editor
      .spots()
      .filter((spot) => moves.has(spot.id) || ((showDisabled || spot.is_active) && (showHidden || !spot.is_covered)));
  });

  /** The spots drawn in blue (real-world) and red (simulator). A disabled spot is grey, so it is in neither. */
  readonly blueSpots = computed(() =>
    this.shownSpots().filter((spot) => spot.is_active && !isSimulatorSource(spot.source)),
  );
  readonly redSpots = computed(() =>
    this.shownSpots().filter((spot) => spot.is_active && isSimulatorSource(spot.source)),
  );

  constructor() {
    afterNextRender(() => {
      const host = this.host().nativeElement;
      this.view.attach(host);
      host.addEventListener('pointerdown', (event) => this.startBox(event));
    });

    effect((onCleanup) => {
      const icao = this.editor.icao();
      this.data.set(null);
      this.mapError.set('');
      const request = this.http.get<AirportMapData>(airportMapUrl(icao)).subscribe({
        next: (data) => this.data.set(data),
        error: () => this.mapError.set('The airport map could not be loaded. Please refresh the page.'),
      });
      onCleanup(() => request.unsubscribe());
    });
    effect(() => {
      const map = this.map();
      if (map) {
        this.spotLayer.addTo(map);
        this.trailLayer.addTo(map);
        map.on('click', ({ latlng }) => {
          if (this.editor.tool() === 'add') {
            this.placeChosen.emit(roundPlace(latlng));
          }
        });
      }
    });
    effect(() => {
      const data = this.data();
      if (this.map()) {
        untracked(() => this.view.draw(data));
      }
    });
    effect(() => {
      const map = this.map();
      if (!map) {
        return;
      }
      // Selecting draws a box where the other tools drag the map.
      if (this.editor.tool() === 'select') {
        map.dragging.disable();
        map.boxZoom.disable();
      } else {
        map.dragging.enable();
        map.boxZoom.enable();
      }
    });
    effect(() => {
      const spots = this.shownSpots();
      const moves = this.editor.moves();
      const selected = this.editor.selected();
      const canMove = this.editor.tool() === 'move' && !this.editor.isSaving();
      // Without the airport drawn the map has no position yet, and Leaflet cannot place anything.
      if (this.map() && this.data()) {
        untracked(() => this.drawSpots(spots, moves, selected, canMove));
      }
    });
  }

  ngOnDestroy(): void {
    this.view.destroy();
  }

  toggleDisabled(): void {
    this.showDisabled.update((shown) => !shown);
    this.deselectUnseen();
  }

  toggleHidden(): void {
    this.showHidden.update((shown) => !shown);
    this.deselectUnseen();
  }

  /** Adds the spots to the selection, as a box does: blue and red can both be selected. */
  selectAll(spots: readonly ParkingRow[]): void {
    this.editor.select([...this.editor.selected(), ...spots.map((spot) => spot.id)]);
  }

  chooseTerminal(select: HTMLSelectElement): void {
    const terminal = select.value;
    select.selectedIndex = 0;
    this.bulkChosen.emit({ terminal_name: terminal === 'none' ? '' : terminal.slice('name:'.length) });
  }

  /** A change to the selection must never reach a spot that is not on screen. */
  private deselectUnseen(): void {
    const seen = new Set(this.shownSpots().map((spot) => spot.id));
    this.editor.select([...this.editor.selected()].filter((id) => seen.has(id)));
  }

  private drawSpots(
    spots: readonly ParkingRow[],
    moves: ReadonlyMap<number, MapPoint>,
    selected: ReadonlySet<number>,
    canMove: boolean,
  ): void {
    const shown = new Set(spots.map((spot) => spot.id));
    for (const [id, { marker }] of this.markers) {
      if (!shown.has(id)) {
        this.spotLayer.removeLayer(marker);
        this.markers.delete(id);
      }
    }

    this.trailLayer.clearLayers();
    for (const spot of spots) {
      const saved: MapPoint = [spot.latitude, spot.longitude];
      const place = moves.get(spot.id) ?? saved;
      const item = this.markers.get(spot.id) ?? this.addMarker(spot, place);
      item.spot = spot;
      item.name.textContent = spot.stand_name ?? '';
      item.marker.setTooltipContent(textElement('span', spot.stand_name ?? `Unnamed spot #${spot.id}`));
      item.marker.setLatLng(place);
      item.dot.className = [
        'dot',
        isSimulatorSource(spot.source) && 'dot--simulator',
        !spot.is_active && 'dot--disabled',
        spot.is_covered && 'dot--hidden',
        moves.has(spot.id) && 'dot--moved',
        selected.has(spot.id) && 'dot--selected',
      ]
        .filter(Boolean)
        .join(' ');
      if (canMove) {
        item.marker.dragging?.enable();
      } else {
        item.marker.dragging?.disable();
      }
      if (moves.has(spot.id)) {
        L.polyline([saved, place], {
          className: 'parking-trail',
          weight: 2,
          dashArray: '4 4',
          interactive: false,
        }).addTo(this.trailLayer);
      }
    }
    this.view.scaleToZoom();
  }

  private addMarker(spot: ParkingRow, place: MapPoint): SpotMarker {
    const content = document.createElement('div');
    content.className = 'parking-spot';
    const dot = document.createElement('span');
    const name = textElement('span', '');
    name.className = 'parking-spot__name';
    content.append(dot, name);
    const marker = L.marker(place, {
      icon: L.divIcon({ className: '', html: content, iconSize: [SPOT_SIZE, SPOT_SIZE] }),
      // The table is the way to edit without a mouse; hundreds of tab stops would be no help.
      keyboard: false,
    }).bindTooltip('');
    const item: SpotMarker = { marker, dot, name, spot };
    marker.on('click', () => {
      if (this.editor.tool() === 'edit') {
        this.spotChosen.emit(item.spot);
      } else if (this.editor.tool() === 'select') {
        this.editor.toggleSelected(item.spot.id);
      }
    });
    marker.on('dragstart', () => marker.closeTooltip());
    marker.on('dragend', () => this.editor.move(item.spot, roundPlace(marker.getLatLng())));
    marker.addTo(this.spotLayer);
    this.markers.set(spot.id, item);
    return item;
  }

  /**
   * The Select tool: dragging draws a box, which adds the spots in it to the selection. It may start on a spot, as they
   * can stand close together; a press without a drag stays a click on that spot.
   */
  private startBox(event: PointerEvent): void {
    const map = this.map();
    const isOnControl = (event.target as Element).closest('.leaflet-control');
    if (!map || this.editor.tool() !== 'select' || event.button !== 0 || !event.isPrimary || isOnControl) {
      return;
    }

    const host = this.host().nativeElement;
    const from = map.mouseEventToContainerPoint(event);
    const box = document.createElement('div');
    box.className = 'parking-box';

    const listening = new AbortController();
    const listen = (type: 'pointermove' | 'pointerup' | 'pointercancel', run: (moved: PointerEvent) => void): void =>
      host.addEventListener(type, (moved) => moved.pointerId === event.pointerId && run(moved), {
        signal: listening.signal,
      });
    const end = (): void => {
      listening.abort();
      box.remove();
    };
    listen('pointermove', (moved) => {
      const to = map.mouseEventToContainerPoint(moved);
      if (!box.isConnected) {
        if (from.distanceTo(to) < BOX_START) {
          return;
        }
        host.append(box);
        // From here on the release belongs to the map, also outside it, and is no click on a spot.
        host.setPointerCapture(event.pointerId);
      }
      box.style.left = `${Math.min(from.x, to.x)}px`;
      box.style.top = `${Math.min(from.y, to.y)}px`;
      box.style.width = `${Math.abs(from.x - to.x)}px`;
      box.style.height = `${Math.abs(from.y - to.y)}px`;
    });
    listen('pointercancel', end);
    listen('pointerup', (moved) => {
      const isBox = box.isConnected;
      end();
      if (!isBox) {
        return;
      }
      const bounds = L.bounds([from, map.mouseEventToContainerPoint(moved)]);
      const boxed = [...this.markers]
        .filter(([, { marker }]) => bounds.contains(map.latLngToContainerPoint(marker.getLatLng())))
        .map(([id]) => id);
      if (boxed.length > 0) {
        this.editor.select([...this.editor.selected(), ...boxed]);
      }
    });
  }

  private sizeSpots(zoom: number): void {
    const size = zoom < CLOSE_ZOOM - 1 ? 8 : zoom < CLOSE_ZOOM + 0.5 ? 11 : 15;
    this.host().nativeElement.style.setProperty('--dot-size', `${size}px`);
  }
}

function count(spots: number): string {
  return `${spots} ${spots === 1 ? 'spot' : 'spots'}`;
}
