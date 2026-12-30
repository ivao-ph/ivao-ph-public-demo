import { AirportParkingSpot } from '../../../shared/airport-parking';

/** A parking spot as the data management API returns it. */
export interface ParkingRow extends AirportParkingSpot {
  /** The spot's own values; the shown_* ones may come from its terminal or a simulator spot. */
  stand_use: string | null;
  aircraft_size: string | null;
  airlines: string | null;
  simulator_airlines: string | null;
  source_ref: string | null;
  is_active: boolean;
  /** A simulator spot the public page leaves out because a real-world spot covers it. */
  is_covered: boolean;
}
