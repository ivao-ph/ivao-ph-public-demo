/** What the Leaflet maps of the website have in common (styles: leaflet-map.css). */

export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';

/** Leaflet reads a text as HTML, so names, notes and callsigns are handed over as elements holding plain text. */
export function textElement(tag: 'dd' | 'div' | 'dt' | 'span' | 'strong', text: string): HTMLElement {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}
