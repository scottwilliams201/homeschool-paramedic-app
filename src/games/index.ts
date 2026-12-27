import { Game } from './engine';
import { MED_GAMES } from './meds';
import { MONITOR } from './monitor';

// Every game on the home screen, in order. To add one, write a Game (see engine.ts) and list it here.
export const GAMES: Game[] = [MONITOR, ...MED_GAMES];
