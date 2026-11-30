import { loadPicture } from './profile-photo';

/**
 * Makes a picture that is over an upload's size limit small enough, in the browser: it is redrawn as a JPEG, first with
 * less quality and then, while that is not enough, with fewer pixels.
 */

/** The longest side (px) of a reduced picture: sharp on a large screen, and small enough for a phone's canvas. */
const MAX_SIDE = 3840;
/** The JPEG qualities tried at each size, best first. */
const QUALITIES = [0.9, 0.82, 0.74];
/** Each further size is this share of the one before. */
const SIDE_STEP = 0.8;

export const IMAGE_SHRINK_FAILED_MESSAGE = 'The image could not be read or reduced. Choose another file.';

/** The picture as a `.jpg` file of at most `maxBytes`, or null when the browser cannot read or redraw it. */
export async function shrinkImage(file: File, maxBytes: number): Promise<File | null> {
  const image = await loadPicture(file);
  if (!image) {
    return null;
  }

  try {
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    for (let side = Math.min(longest, MAX_SIDE); side >= 1; side = Math.floor(side * SIDE_STEP)) {
      const canvas = drawScaled(image, side / longest);
      if (!canvas) {
        return null;
      }
      for (const quality of QUALITIES) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (!blob) {
          return null;
        }
        if (blob.size <= maxBytes) {
          const name = `${file.name.replace(/\.[^.]*$/, '')}.jpg`;
          return new File([blob], name, { type: 'image/jpeg' });
        }
      }
    }
    return null;
  } finally {
    URL.revokeObjectURL(image.src);
  }
}

function drawScaled(image: HTMLImageElement, scale: number): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) {
    return null;
  }

  // JPEG has no transparency: a see-through PNG or WebP gets a white background instead of a black one.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  return canvas;
}
