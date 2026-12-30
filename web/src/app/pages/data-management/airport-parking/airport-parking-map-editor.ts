import { Injectable, computed, inject, signal } from '@angular/core';

import { MapPoint } from '../../../shared/airport-map/airport-map-data';
import { PopupService } from '../../../shared/popup/popup.service';
import { SpotMoves, keepExisting, withMove, withoutMove } from './airport-parking-moves';
import { ParkingRow } from './airport-parking-row';

export const MAP_TOOLS = [
  { id: 'edit', label: 'Edit' },
  { id: 'move', label: 'Move' },
  { id: 'add', label: 'Add' },
  { id: 'select', label: 'Select' },
] as const;
export type MapTool = (typeof MAP_TOOLS)[number]['id'];

const DEFAULT_AIRPORT = 'RPLL';

/**
 * What the map editor of the Airport Parking page is doing: its airport, the chosen tool, the unsaved moves and the
 * selected spots. Provided by the page, which loads and saves; the map draws from it.
 */
@Injectable()
export class ParkingMapEditor {
  private readonly popups = inject(PopupService);
  private readonly allSpots = signal<readonly ParkingRow[]>([]);

  readonly icao = signal(DEFAULT_AIRPORT);
  readonly tool = signal<MapTool>('edit');
  readonly moves = signal<SpotMoves>(new Map());
  readonly selected = signal<ReadonlySet<number>>(new Set());
  readonly isSaving = signal(false);

  readonly spots = computed(() => this.allSpots().filter((spot) => spot.airport_icao === this.icao()));
  readonly hasMoves = computed(() => this.moves().size > 0);

  /** Takes a freshly loaded list. Unsaved moves and the selection stay, but for spots that are gone. */
  setSpots(spots: readonly ParkingRow[]): void {
    this.allSpots.set(spots);
    this.moves.update((moves) => keepExisting(moves, spots));
    const listed = new Set(this.spots().map((spot) => spot.id));
    this.select([...this.selected()].filter((id) => listed.has(id)));
  }

  setTool(tool: MapTool): void {
    this.tool.set(tool);
    this.select([]);
  }

  /** Shows another airport, unless the user wants to keep the unsaved moves. */
  async openAirport(icao: string): Promise<void> {
    if (icao !== this.icao() && (await this.confirmDiscard())) {
      this.select([]);
      this.icao.set(icao);
    }
  }

  move(spot: ParkingRow, place: MapPoint): void {
    this.moves.update((moves) => withMove(moves, spot, place));
  }

  forgetMove(id: number): void {
    this.moves.update((moves) => withoutMove(moves, id));
  }

  discardMoves(): void {
    this.moves.set(new Map());
  }

  select(ids: Iterable<number>): void {
    this.selected.set(new Set(ids));
  }

  toggleSelected(id: number): void {
    const next = new Set(this.selected());
    if (!next.delete(id)) {
      next.add(id);
    }
    this.selected.set(next);
  }

  /** True when there are no unsaved moves, or the user agreed to lose them (they are then gone). */
  async confirmDiscard(): Promise<boolean> {
    const count = this.moves().size;
    if (count === 0) {
      return true;
    }
    const discard = await this.popups.ask({
      title: 'Unsaved Moves',
      message: `${count === 1 ? '1 moved parking spot is' : `${count} moved parking spots are`} not saved yet. Discard?`,
      confirmLabel: 'Discard',
      danger: true,
    });
    if (discard) {
      this.discardMoves();
    }
    return discard;
  }
}
