import { Game } from './engine';
import { MONITOR } from './monitor';
import { REVIEW_GAMES } from './review';

// Every game on the home screen, in order. To add one, write a Game (see engine.ts) and list it here.
export const GAMES: Game[] = [MONITOR, ...REVIEW_GAMES];
