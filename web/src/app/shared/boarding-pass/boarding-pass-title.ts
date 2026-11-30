import { ShuffledDeck } from './shuffled-deck';

/** The titles in the header of the sign-in card, shown in a shuffled order. */
export const cardTitles = new ShuffledDeck<string>(
  ['Crew Check-In', 'Mabuhay', 'Check-In'],
  'ivao_signin_card_title_v1',
);
