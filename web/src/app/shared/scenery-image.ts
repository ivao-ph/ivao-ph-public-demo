/**
 * How a scenery picture that fills its 16:9 frame was adjusted (Data Management > Sceneries, shown on the Sceneries
 * page). The picture is never cut: it is placed with `object-position` and zoomed with `transform`, so it always covers
 * the whole frame. The backend checks the same limits (`data-management/sceneries/scenery-image.ts`).
 */
export interface SceneryImagePosition {
  /** The part shown: 0 is the picture's left edge, 100 its right edge. */
  image_focus_x: number;
  /** The part shown: 0 is the picture's top edge, 100 its bottom edge. */
  image_focus_y: number;
  /** 1 just fills the frame. */
  image_zoom: number;
}

export const CENTERED_SCENERY_IMAGE: Readonly<SceneryImagePosition> = {
  image_focus_x: 50,
  image_focus_y: 50,
  image_zoom: 1,
};

export const MAX_SCENERY_IMAGE_ZOOM = 3;

/**
 * The styles of the `<img>` (width and height of the frame, `object-fit: cover`, in a frame that hides what sticks out):
 * `position` is both its `object-position` and its `transform-origin`, `transform` its zoom.
 */
export function sceneryImageStyle({ image_focus_x, image_focus_y, image_zoom }: SceneryImagePosition): {
  position: string;
  transform: string;
} {
  return { position: `${image_focus_x}% ${image_focus_y}%`, transform: `scale(${image_zoom})` };
}
