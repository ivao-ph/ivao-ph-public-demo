import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';

import { AuthImageDirective } from '../../../shared/auth-image';
import {
  CENTERED_SCENERY_IMAGE,
  MAX_SCENERY_IMAGE_ZOOM,
  SceneryImagePosition,
  sceneryImageStyle,
} from '../../../shared/scenery-image';

/** How far one arrow key press moves the picture, as a share of the frame. */
const KEY_STEP = 0.02;
const ZOOM_KEY_STEP = 0.1;

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * The 16:9 preview of a scenery picture. While the picture fills the frame (`fill`) it can be moved (drag or arrow keys)
 * and zoomed (slider, + and - keys); otherwise the whole picture is shown.
 */
@Component({
  selector: 'app-scenery-image-adjuster',
  standalone: true,
  imports: [AuthImageDirective],
  templateUrl: './scenery-image-adjuster.html',
  styleUrl: './scenery-image-adjuster.css',
})
export class SceneryImageAdjusterComponent {
  /** A picture chosen on this device ('' to show the saved one). */
  @Input() src = '';
  /** The API address of the saved picture. */
  @Input() savedSrc = '';
  @Input() fill = true;
  @Input() disabled = false;
  @Input() focusX = CENTERED_SCENERY_IMAGE.image_focus_x;
  @Input() focusY = CENTERED_SCENERY_IMAGE.image_focus_y;
  @Input() zoom = CENTERED_SCENERY_IMAGE.image_zoom;

  @Output() readonly positionChange = new EventEmitter<SceneryImagePosition>();

  @ViewChild('picture') private readonly picture?: ElementRef<HTMLImageElement>;

  readonly maxZoom = MAX_SCENERY_IMAGE_ZOOM;
  private drag: { pointerId: number; x: number; y: number; focusX: number; focusY: number } | null = null;

  get style(): { position: string; transform: string } | null {
    return this.fill
      ? sceneryImageStyle({ image_focus_x: this.focusX, image_focus_y: this.focusY, image_zoom: this.zoom })
      : null;
  }

  get isCentered(): boolean {
    return (
      this.focusX === CENTERED_SCENERY_IMAGE.image_focus_x &&
      this.focusY === CENTERED_SCENERY_IMAGE.image_focus_y &&
      this.zoom === CENTERED_SCENERY_IMAGE.image_zoom
    );
  }

  setZoom(zoom: number): void {
    this.emit(this.focusX, this.focusY, Math.min(this.maxZoom, Math.max(1, zoom)));
  }

  reset(): void {
    const { image_focus_x, image_focus_y, image_zoom } = CENTERED_SCENERY_IMAGE;
    this.emit(image_focus_x, image_focus_y, image_zoom);
  }

  startDrag(event: PointerEvent, frame: HTMLElement): void {
    if (!this.fill || this.disabled || event.button !== 0) {
      return;
    }

    event.preventDefault();
    frame.focus();
    frame.setPointerCapture(event.pointerId);
    this.drag = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      focusX: this.focusX,
      focusY: this.focusY,
    };
  }

  moveDrag(event: PointerEvent, frame: HTMLElement): void {
    if (this.disabled || this.drag?.pointerId !== event.pointerId) {
      return;
    }

    this.move(frame, this.drag, event.clientX - this.drag.x, event.clientY - this.drag.y);
  }

  endDrag(): void {
    this.drag = null;
  }

  onKey(event: KeyboardEvent, frame: HTMLElement): void {
    if (!this.fill || this.disabled) {
      return;
    }

    // The picture moves the way the arrow points, as when it is dragged.
    const x = frame.clientWidth * KEY_STEP;
    const y = frame.clientHeight * KEY_STEP;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-x, 0],
      ArrowRight: [x, 0],
      ArrowUp: [0, -y],
      ArrowDown: [0, y],
    };
    const zooms: Record<string, number> = { '+': ZOOM_KEY_STEP, '=': ZOOM_KEY_STEP, '-': -ZOOM_KEY_STEP };

    if (moves[event.key]) {
      event.preventDefault();
      this.move(frame, { focusX: this.focusX, focusY: this.focusY }, ...moves[event.key]);
    } else if (zooms[event.key]) {
      event.preventDefault();
      this.setZoom(this.zoom + zooms[event.key]);
    }
  }

  /** Moves the picture by that many screen pixels from where `from` had it, keeping the frame filled. */
  private move(frame: HTMLElement, from: { focusX: number; focusY: number }, dx: number, dy: number): void {
    const image = this.picture?.nativeElement;
    if (!image?.naturalWidth) {
      return;
    }

    const { clientWidth, clientHeight } = frame;
    const scale = Math.max(clientWidth / image.naturalWidth, clientHeight / image.naturalHeight) * this.zoom;
    // How much of the picture is outside the frame: all it can move. Moving it right shows more of its left side.
    const focus = (start: number, delta: number, hidden: number) =>
      hidden > 0.5 ? Math.min(100, Math.max(0, start - (delta / hidden) * 100)) : start;

    this.emit(
      focus(from.focusX, dx, image.naturalWidth * scale - clientWidth),
      focus(from.focusY, dy, image.naturalHeight * scale - clientHeight),
      this.zoom,
    );
  }

  private emit(x: number, y: number, zoom: number): void {
    if (!this.disabled) {
      this.positionChange.emit({ image_focus_x: round(x), image_focus_y: round(y), image_zoom: round(zoom) });
    }
  }
}
