import {
  AirportParkingSpot,
  airlinesSourceLabel,
  parkingSourceLabel,
  standTypeLabel,
  standUseLabel,
} from '../airport-parking';
import { textElement } from '../leaflet-map';

const AIRLINES_IN_A_POPUP = 8;

/** What a map says about a parking spot when it is chosen. */
export function parkingPopupContent(spot: AirportParkingSpot): HTMLElement {
  const content = document.createElement('div');
  const simulated = (isSimulated: boolean) => (isSimulated ? ' (simulator data)' : '');
  const airlines = spot.shown_airlines.map((airline) => airline.code);
  const lines = [
    [spot.terminal_name, standTypeLabel(spot.stand_type)].filter(Boolean).join(', '),
    spot.shown_use && `Use: ${standUseLabel(spot.shown_use)}${simulated(spot.use_is_simulated)}`,
    spot.shown_size && `Aircraft size: ${spot.shown_size}${simulated(spot.size_is_simulated)}`,
    // A long list would cover the map: the table has it in full.
    airlines.length > 0 &&
      `Airlines ${airlinesSourceLabel(spot.airlines_source)}: ${airlines.slice(0, AIRLINES_IN_A_POPUP).join(', ')}` +
        (airlines.length > AIRLINES_IN_A_POPUP ? ` and ${airlines.length - AIRLINES_IN_A_POPUP} more` : ''),
    `Source: ${parkingSourceLabel(spot.source)}`,
    spot.note,
  ];

  content.append(textElement('strong', spot.stand_name ?? ''));
  for (const line of lines) {
    if (line) {
      content.append(textElement('div', line));
    }
  }
  return content;
}
