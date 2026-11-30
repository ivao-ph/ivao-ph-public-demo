import { ShuffledDeck } from './shuffled-deck';

/**
 * The ways the strip of the sign-in card is cut off (each is drawn in boarding-pass.css):
 * `drop` falls straight down, `swing` stays held by its left corner and `takeoff` comes loose and flies away.
 */
export type CutEffect = 'drop' | 'swing' | 'takeoff';

/** The cut effects, taken in a shuffled order. */
export const cutEffects = new ShuffledDeck<CutEffect>(['drop', 'swing', 'takeoff'], 'ivao_signin_card_cut_v1');
