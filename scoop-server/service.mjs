import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { replay, rewardTier, DEFAULT_TIERS, RATE } from '../arcade/engine.mjs';

export const rules = {
  tiers: DEFAULT_TIERS, expiryHours: 72, minimum: 10000, maximum: 7500, cap: 100,
  budget: 300000, opens: null, closes: null, disabled: false
};
const DAY = 86_400_000;
const CAMPAIGN = 'scoop-quest-v1';
const CHANNELS = new Set(['tiktok', 'facebook', 'instagram', 'youtube', 'google', 'qr', 'email', 'other', 'direct']);
const UTMS = ['utm_source','utm_medium','utm_campaign','utm_content','utm_term'];
const sessionShape = /^[a-f0-9]{32}$/;
const codeShape = /^KQ-[A-F0-9]{24}$/;
const orderShape = /^[a-f0-9-]{36}$/;
const trafficShape = /^[a-f0-9-]{36}$/;
const own = (object, key) => Object.hasOwn(object, key);
export const initialState = () => ({ version: 1, rules: structuredClone(rules), sessions: {}, coupons: {}, traffic: {}, limits: {}, leaderboard: [], analytics: {}, orders: {} });

export class GameError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new GameError(status,message); };
const integer = (v,min,max) => Number.isInteger(v) && v>=min && v<=max;
const trafficLabel = (value) => typeof value === 'string' && /^[a-z0-9][a-z0-9_.-]{0,39}$/i.test(value) ? value.toLowerCase() : '';
const bucketLabel = (value) => ['__proto__','constructor','prototype'].includes(value) ? '' : value;
export function campaignUTM(input) {
  input = input && typeof input === 'object' ? input : {};
  return Object.fromEntries(UTMS.flatMap(key => {
    const value = bucketLabel(trafficLabel(input[key]));
    return value ? [[key,value]] : [];
  }));
}
function channel(utm) {
  const source = utm.utm_source;
  const alias = { fb:'facebook', ig:'instagram', tt:'tiktok' };
  const resolved = own(alias, source) ? alias[source] : source;
  return CHANNELS.has(resolved) ? resolved : resolved ? 'other' : 'direct';
}
function stats(state, attribution) {
  const label = channel(attribution);
  const campaign = attribution.utm_campaign ?? '';
  const key = label + (campaign ? '/' + campaign : '');
  const bucket = own(state.analytics,key) ? key : Object.keys(state.analytics).length < 120 ? key : 'other';
  return state.analytics[bucket] ??= { channel: label, campaign, visits:0, starts:0, completed:0, wins:0, losses:0, score:0, duration:0, issued:0, redeemed:0, shop:0, demoOrders:0, paidOrders:0, paidRevenue:0, demoDiscountCost:0, discountCost:0 };
}
function limit(state, key, amount, now) {
  const period = Math.floor(now / 600_000);
  const entry = state.limits[key];
  if (entry?.period === period && entry.count >= amount) fail(429, 'Please wait before trying again.');
  state.limits[key] = { period, count: entry?.period === period ? entry.count + 1 : 1 };
}
function clean(state, now) {
  const period = Math.floor(now / 600_000);
  for (const [k,v] of Object.entries(state.limits)) if (v.period < period - 1) delete state.limits[k];
  for (const [k,v] of Object.entries(state.sessions)) if (v.expires + DAY < now) delete state.sessions[k];
  for (const [k,v] of Object.entries(state.traffic)) if (v.at + DAY < now) delete state.traffic[k];
  for (const [k,v] of Object.entries(state.orders)) if (v.at + 7 * DAY < now) delete state.orders[k];
}
function validRules(input) {
  if (!input || !Array.isArray(input.tiers) || input.tiers.length !== 2 ||
    !input.tiers.every(t => t && integer(t.at,10,10000) && integer(t.percent,1,60)) ||
    input.tiers[1].at <= input.tiers[0].at || input.tiers[1].percent <= input.tiers[0].percent ||
    !integer(input.expiryHours,1,336) || !integer(input.minimum,0,1_000_000) ||
    !integer(input.maximum,1,1_000_000) || !integer(input.cap,1,10000) ||
    !integer(input.budget,1,100_000_000) || typeof input.disabled !== 'boolean' ||
    ![input.opens,input.closes].every(value => value === null || integer(value,0,8_000_000_000_000)) ||
    (input.opens !== null && input.closes !== null && input.opens >= input.closes)) fail(400,'Invalid campaign settings.');
  return Object.fromEntries(Object.keys(rules).map(k => [k,input[k]]));
}
function secureEqual(a,b) {
  const x = Buffer.from(a ?? ''), y = Buffer.from(b ?? '');
  return x.length === y.length && timingSafeEqual(x,y);
}
function couponView(c) {
  return c ? { code:c.code, percent:c.percent, expires:c.expires, minimum:c.minimum, maximum:c.maximum, sandbox:true } : null;
}
function couponDiscount(c, subtotal) { return Math.min(Math.floor(subtotal * c.percent / 100), c.maximum); }

export function service({ database, secret, adminSecret, sandbox = false, now = Date.now, random = randomBytes, priceCart }) {
  function hash(str) { return createHmac('sha256',secret).update(str).digest('hex'); }
  function enabled(config, time) {
    return sandbox && !config.disabled && (config.opens === null || time>=config.opens) &&
      (config.closes === null || time<config.closes);
  }
  function session(state, body) {
    if (typeof body.id !== 'string' || !sessionShape.test(body.id)) fail(400,'Invalid session.');
    const row = state.sessions[body.id];
    if (!row || typeof body.token !== 'string' || !secureEqual(hash('session:' + body.id),body.token)) fail(404,'Session not found.');
    return row;
  }
  function coupon(state, body, time, usedBy) {
    if (typeof body.code !== 'string' || !codeShape.test(body.code)) fail(400,'Invalid coupon.');
    const row = state.coupons[body.code];
    if (!row || row.expires <= time || !enabled(state.rules,time)) fail(422,'Coupon unavailable or expired.');
    if (row.used && row.used !== usedBy) fail(409,'This coupon was already used.');
    return row;
  }
  async function handle(action, body = {}, context = {}) {
    const time = now();
    const ip = hash('rate:' + (context.ip ?? 'unknown')).slice(0,24);
    const admin = Boolean(adminSecret && secureEqual(context.bearer,adminSecret));
    if (action === 'status' || action === 'leaderboard' || action === 'admin') {
      if (action === 'admin' && !admin) fail(401,'Owner access required.');
      const state = await database.read();
      if (action === 'leaderboard') return { rows:state.leaderboard };
      if (action === 'admin') return { rules:state.rules, analytics:state.analytics, sandbox, issued:Object.keys(state.coupons).length };
      return { tiers:state.rules.tiers, rewardsEnabled:enabled(state.rules,time), sandbox, campaign:CAMPAIGN };
    }
    if (!['start','finish','event','quote','redeem','settings'].includes(action)) fail(404,'Unknown action.');
    if (action === 'settings' && !admin) fail(401,'Owner access required.');
    if (['quote','redeem'].includes(action) && !sandbox) fail(403,'Production rewards are disabled.');
    const utm = campaignUTM(body.utm);
    return database.transact(state => {
      clean(state,time);
      if (action === 'settings') {
        state.rules = validRules(body.rules);
        return { rules:state.rules };
      }
      if (action === 'event') {
        if (body.consent !== true || typeof body.eventId !== 'string' || !trafficShape.test(body.eventId) ||
            !['visit','shop'].includes(body.event)) fail(400,'Invalid measurement event.');
        if (state.traffic[body.eventId]) return { recorded:false };
        limit(state,'event:'+ip,32,time);
        state.traffic[body.eventId] = { at:time };
        const row = stats(state,utm);
        if (body.event === 'visit') row.visits++;
        else row.shop++;
        return { recorded:true };
      }
      if (action === 'start') {
        limit(state,'start:'+ip,12,time);
        if (Object.keys(state.sessions).length >= 12000) fail(503,'The arcade is busy. Try again shortly.');
        const id = random(16).toString('hex');
        const seed = random(4).readUInt32BE(0) || 1;
        const consent = body.consent === true;
        const row = { id, seed, created:time, expires:time+300000, utm:consent ? utm : {}, consent, finished:null };
        state.sessions[id] = row;
        if (consent) stats(state,row.utm).starts++;
        return { id, seed, token:hash('session:'+id), expires:row.expires, tiers:state.rules.tiers };
      }
      if (action === 'finish') {
        const row = session(state,body);
        if (row.finished) return row.finished;
        if (row.expires <= time) fail(410,'Game session expired.');
        let game;
        try { game = replay(row.seed,body.inputs); } catch { fail(400,'Invalid game replay.'); }
        const duration = Math.round(game.tick / RATE * 1000);
        if (time + 350 < row.created + duration + 3000) fail(422,'Round ended too early.');
        const won = rewardTier(game.score,game.survived,state.rules.tiers);
        let issued = null;
        if (won && enabled(state.rules,time)) {
          const values = Object.values(state.coupons);
          const reserved = values.reduce((n,c) => n + (c.used ? c.discount : c.expires > time ? c.maximum : 0),0);
          if (values.length < state.rules.cap && reserved + state.rules.maximum <= state.rules.budget) {
            const code = 'KQ-' + random(12).toString('hex').toUpperCase();
            issued = { code, percent:won.percent, expires:time+state.rules.expiryHours*3600000, minimum:state.rules.minimum, maximum:state.rules.maximum, session:row.id, used:null };
            state.coupons[code] = issued;
          }
        }
        if (row.consent) {
          const analytics = stats(state,row.utm);
          analytics.completed++;
          analytics[won ? 'wins' : 'losses']++;
          analytics.score += game.score;
          analytics.duration += duration;
          if (issued) analytics.issued++;
        }
        if (game.survived && game.score > 0) {
          state.leaderboard = [...state.leaderboard,{ name:'Cone ' + row.id.slice(0,5).toUpperCase(), score:game.score, date:new Date(time).toISOString().slice(0,10) }]
            .sort((a,b) => b.score-a.score).slice(0,20);
        }
        row.finished = { score:game.score, lives:game.lives, survived:game.survived, tier:won, coupon:couponView(issued), mode:sandbox?'sandbox':'disabled' };
        return row.finished;
      }
      limit(state,'checkout:'+ip,40,time);
      const orderId = action === 'redeem' && typeof body.orderId === 'string' && orderShape.test(body.orderId) ? body.orderId : null;
      if (action === 'redeem' && !orderId) fail(400,'A checkout request ID is required.');
      if (orderId && state.orders[orderId]) {
        const previous = state.orders[orderId];
        if (previous.code !== body.code) fail(409,'This order was already priced.');
        return previous.result;
      }
      const row = coupon(state,body,time,orderId);
      const totals = priceCart(body.items,body.city);
      if (totals.subtotal < row.minimum) fail(422,'This basket is below the coupon minimum.');
      const discount = couponDiscount(row,totals.subtotal);
      const result = { totals:{ ...totals, discount, total:totals.total-discount }, percent:row.percent, expires:row.expires, sandbox:true };
      if (action === 'redeem') {
        row.used = orderId;
        row.discount = discount;
        const owner = state.sessions[row.session];
        if (owner?.consent) {
          const analytics = stats(state,owner.utm);
          analytics.redeemed++;
          analytics.demoOrders++;
          analytics.demoDiscountCost += discount;
        }
        state.orders[orderId] = { at:time, code:row.code, result };
      }
      return result;
    });
  }
  return { handle };
}
