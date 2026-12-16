export const WIDTH = 360;
export const HEIGHT = 480;
export const RATE = 30;
export const ROUND = 45 * RATE;
export const FLOOR = 427;
export const KEYS = Object.freeze({ left: 1, right: 2, jump: 4, drop: 8 });
export const TYPES = Object.freeze({
  strawberry: { points: 10, color: '#f58bad' }, chocolate: { points: 10, color: '#c28060' },
  vanilla: { points: 10, color: '#ffe6a4' }, golden: { points: 30, color: '#ffd361' },
  shield: { color: '#80deed' }, cherry: { color: '#f1577d' }, snow: { color: '#9be8d8' },
  sun: { hazard: true, color: '#ffcb62' }, fire: { hazard: true, color: '#fe785f' },
  heat: { hazard: true, color: '#f780a6' }
});
export const DEFAULT_TIERS = Object.freeze([{ at: 180, percent: 10 }, { at: 280, percent: 15 }]);
export const rewardTier = (score, survived, tiers = DEFAULT_TIERS) =>
  survived ? tiers.reduce((best, tier) => score >= tier.at && (!best || tier.at > best.at) ? tier : best, null) : null;

export function newGame(seed, training = false) {
  return {
    seed: seed >>> 0 || 1, training, tick: 0, x: WIDTH / 2, y: FLOOR, vx: 0, vy: 0,
    score: 0, lives: 3, combo: 0, bestCombo: 0, caught: 0, hits: 0,
    shield: 0, cherry: 0, snow: 0, hurt: 0, next: 9, serial: 0, drops: [],
    events: [], done: false, survived: false, previousMask: 0
  };
}
const scoopTypes = ['strawberry', 'chocolate', 'vanilla'];
const hazards = ['sun', 'fire', 'heat'];
const powers = ['shield', 'cherry', 'snow'];
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

function random(game) {
  let n = game.seed;
  n ^= n << 13;
  n ^= n >>> 17;
  n ^= n << 5;
  game.seed = n >>> 0;
  return game.seed % 10000;
}

function drop(game) {
  const id = game.serial++;
  const roll = random(game);
  const phase = game.tick / ROUND;
  let kind = scoopTypes[id % 3];
  if (game.training) kind = ['strawberry', 'chocolate', 'vanilla', 'golden', 'shield', 'sun', 'cherry', 'snow'][id % 8];
  else if (id === 4 || id % 13 === 4) kind = powers[Math.floor(id / 13) % 3];
  else if (id > 3 && roll < 1750 + phase * 2050) kind = hazards[id % 3];
  else if (roll > 8850 || id === 2) kind = 'golden';
  const x = game.training ? [86, 264, 168, 321, 139, 211, 59, 298][id % 8] : 24 + random(game) % 312;
  game.drops.push({ id, x, startX: x, y: -12, kind, speed: 5.4 + phase * 4.5 + random(game) % 17 / 10 });
  game.next += game.training ? 30 : Math.max(15, Math.round(28 - phase * 11 + random(game) % 7));
}

function contact(game, item) {
  const type = TYPES[item.kind];
  if (type.hazard) {
    if (game.hurt > 0) return;
    game.hurt = 29;
    if (game.shield > 0) {
      game.shield = 0;
      game.events.push({ ...item, event: 'block' });
      return;
    }
    game.lives--;
    game.hits++;
    game.combo = 0;
    game.events.push({ ...item, event: 'hit' });
    return;
  }
  if (!type.points) {
    game[item.kind] = { shield: 240, cherry: 180, snow: 180 }[item.kind];
    game.events.push({ ...item, event: 'power' });
    return;
  }
  game.caught++;
  game.combo++;
  game.bestCombo = Math.max(game.bestCombo, game.combo);
  const multiplier = Math.min(3, 1 + Math.floor((game.combo - 1) / 5));
  const points = type.points * multiplier * (game.cherry > 0 ? 2 : 1);
  game.score += points;
  game.events.push({ ...item, event: 'catch', points, multiplier });
}

export function step(game, mask = 0) {
  if (game.done) return game;
  game.events = [];
  game.tick++;
  for (const timer of ['shield', 'cherry', 'snow', 'hurt']) if (game[timer] > 0) game[timer]--;
  const direction = Number(Boolean(mask & KEYS.right)) - Number(Boolean(mask & KEYS.left));
  game.vx = direction ? clamp(game.vx + direction * 2.35, -8.4, 8.4) : game.vx * .62;
  game.x = clamp(game.x + game.vx, 15, WIDTH - 15);
  if (game.y === FLOOR && (mask & KEYS.jump) && !(game.previousMask & KEYS.jump)) game.vy = -9.8;
  game.vy += mask & KEYS.drop ? 2.5 : 1.35;
  game.y = Math.min(FLOOR, game.y + game.vy);
  if (game.y === FLOOR) game.vy = 0;
  game.previousMask = mask;
  if (game.tick >= game.next) drop(game);
  game.drops = game.drops.filter(item => {
    const hazard = TYPES[item.kind].hazard;
    item.y += item.speed * (hazard && game.snow ? .45 : 1);
    if (item.kind === 'fire' || item.kind === 'heat') {
      const swing = ((Math.floor(item.y) + item.id * 3) % 64 + 64) % 64;
      item.x = clamp(item.startX + 18 - Math.abs(swing - 32) * 1.1, 15, WIDTH - 15);
    }
    const collision = Math.abs(item.x - game.x) < (item.kind === 'heat' ? 31 : 25) &&
      item.y >= game.y - 20 && item.y <= game.y + 8;
    if (collision && game.lives > 0) {
      contact(game, item);
      return false;
    }
    if (item.y <= HEIGHT + 14) return true;
    if (TYPES[item.kind].points) game.combo = 0;
    return false;
  });
  if (game.lives === 0 || game.tick >= (game.training ? 420 : ROUND)) {
    game.done = true;
    game.survived = game.lives > 0;
  }
  return game;
}

export function replay(seed, changes) {
  if (!Array.isArray(changes) || changes.length > 460) throw new Error('Invalid input replay');
  let lastTick = -1;
  for (const change of changes) {
    if (!Array.isArray(change) || change.length !== 2 || !Number.isInteger(change[0]) ||
        change[0] <= lastTick || change[0] >= ROUND || !Number.isInteger(change[1]) ||
        change[1] < 0 || change[1] > 15) throw new Error('Invalid input replay');
    lastTick = change[0];
  }
  const game = newGame(seed);
  let mask = 0;
  let index = 0;
  while (!game.done) {
    if (changes[index]?.[0] === game.tick) {
      mask = changes[index][1];
      index++;
    }
    step(game, mask);
  }
  if (index !== changes.length) throw new Error('Replay continues after the round ended');
  return game;
}
