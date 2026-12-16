import { newGame, step, replay, rewardTier, KEYS } from '../arcade/engine.mjs';
type Tick = [number, number];
type Round = { score: number; lives: number; caught: number; tick: number; x: number; y: number; survived: boolean; done: boolean };
const inputs: Tick[] = [[0, KEYS.left], [3, KEYS.right]];
const live: Round = step(newGame(234308), KEYS.jump);
const played: Round = replay(234308, inputs);
const tier: { at: number; percent: number } | null = rewardTier(played.score, live.survived);
export { live, played, tier };
