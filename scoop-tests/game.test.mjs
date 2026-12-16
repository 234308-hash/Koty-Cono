import assert from 'node:assert/strict';
import test from 'node:test';
import { newGame, step, rewardTier, replay, KEYS, FLOOR, ROUND } from '../arcade/engine.mjs';
import { service, initialState, rules } from '../scoop-server/service.mjs';
import store from '../store.js';

function dropAt(game,kind,x=game.x) {
  game.drops=[{ id:0,x,startX:x,y:game.y-22,kind,speed:5 }];
  game.next=99999;
  step(game);
}
function bot(seed) {
  const g=newGame(seed), inputs=[];
  let mask=0;
  while(!g.done){
    if(g.tick%3===0){
      const catchable=g.drops.filter(d=>d.y<421 && !['sun','fire','heat'].includes(d.kind)).sort((a,b)=>b.y-a.y)[0];
      const hazard=g.drops.find(d=>['sun','fire','heat'].includes(d.kind)&&d.y>365&&d.y<438&&Math.abs(d.x-g.x)<42);
      const goal=hazard&&!g.shield?Math.max(18,Math.min(342,hazard.x+(hazard.x>=g.x?-55:55))):catchable?.x??g.x;
      const next=Math.abs(goal-g.x)<9?0:goal>g.x?KEYS.right:KEYS.left;
      if(next!==mask){mask=next;inputs.push([g.tick,mask]);}
    }
    step(g,mask);
  }
  return { g,inputs };
}

test('movement is bounded; jumping changes height; falls and catches happen on fixed ticks',()=>{
  const game=newGame(71);
  for(let i=0;i<35;i++)step(game,KEYS.right);
  assert.equal(game.x,345);
  step(game,KEYS.jump);
  assert.ok(game.y<FLOOR);
  for(let i=0;i<11;i++)step(game,KEYS.drop);
  assert.equal(game.y,FLOOR);
  dropAt(game,'strawberry');
  assert.equal(game.score,10);
  assert.equal(game.caught,1);
  const spawned=newGame(82);
  for(let i=0;i<13;i++)step(spawned);
  assert.ok(spawned.drops[0].y>-12);
});
test('combo, golden, cherry, snow, shield, damage, three lives and final defeat',()=>{
  const g=newGame(42);
  for(let i=0;i<5;i++)dropAt(g,'vanilla');
  dropAt(g,'cherry');dropAt(g,'golden');
  assert.equal(g.score,170);
  dropAt(g,'shield');dropAt(g,'sun');
  assert.equal(g.lives,3);assert.equal(g.shield,0);
  dropAt(g,'snow');assert.ok(g.snow>0);
  g.hurt=0;dropAt(g,'fire');assert.equal(g.lives,2);assert.equal(g.combo,0);
  g.hurt=0;dropAt(g,'heat');g.hurt=0;dropAt(g,'sun');
  assert.equal(g.lives,0);assert.ok(g.done);assert.equal(g.survived,false);
});
test('round limit, tiers and deterministic seeded replays',()=>{
  const {g,inputs}=bot(42);
  assert.deepEqual(replay(42,inputs),g);
  assert.ok(g.survived);assert.equal(g.tick,ROUND);assert.ok(g.score>=280);
  assert.equal(rewardTier(179,true),null);
  assert.equal(rewardTier(180,true).percent,10);
  assert.equal(rewardTier(280,true).percent,15);
  assert.equal(rewardTier(300,false),null);
  assert.throws(()=>replay(42,[[1,1],[1,2]]),/Invalid/);
  assert.throws(()=>replay(42,[[1,16]]),/Invalid/);
});

function harness(sandbox=true) {
  let data=initialState(),time=1_800_000_000_000,seq=0,queue=Promise.resolve();
  const database={
    read:async()=>structuredClone(data),
    transact(cb){
      const task=queue.then(()=>{const snapshot=structuredClone(data);const result=cb(snapshot);data=snapshot;return result;});
      queue=task.catch(()=>{});
      return task;
    }
  };
  const game=service({
    database,secret:'test-session',adminSecret:'test-admin',sandbox,now:()=>time,
    random:size=>{const b=Buffer.alloc(size);b.writeUInt32BE(size===4?42:++seq);return b;},
    priceCart:(items,city)=>store.calculate(items,{city})
  });
  return { database, handle:game.handle, travel:ms=>{time+=ms;} };
}
const items=[{id:'vanilla',qty:2,size:'regular',topping:'none'}];
const one='00000000-0000-4000-8000-000000000001',two='00000000-0000-4000-8000-000000000002';
const plays=bot(42).inputs;
test('server validates elapsed time, token and input replay, rejects forged score and ignores client totals',async()=>{
  const h=harness();
  const session=await h.handle('start',{score:999999});
  const body={...session,inputs:plays,score:999999};
  await assert.rejects(h.handle('finish',body),{status:422});
  h.travel(48000);
  await assert.rejects(h.handle('finish',{...body,token:'invalid'}),{status:404});
  await assert.rejects(h.handle('finish',{...body,inputs:[[5,99]]}),{status:400});
  const result=await h.handle('finish',body);
  assert.equal(result.score,bot(42).g.score);
  assert.match(result.coupon.code,/^KQ-[A-F0-9]{24}$/);
  assert.deepEqual(await h.handle('finish',body),result);
  const quote=await h.handle('quote',{code:result.coupon.code,items,city:'Cairo',subtotal:100});
  assert.equal(quote.totals.subtotal,19000);
  assert.equal(quote.totals.discount,2850);
});
test('single-use redemption is atomic, retry-safe, enforces the minimum and rejects expired codes',async()=>{
  const h=harness();
  const s=await h.handle('start',{consent:true,utm:{utm_source:'ig',utm_campaign:'scoop'}});
  h.travel(48000);
  const {coupon}=await h.handle('finish',{...s,inputs:plays});
  const body={code:coupon.code,items,city:'Cairo'};
  await assert.rejects(h.handle('quote',{...body,items:[{...items[0],qty:1}]}),{status:422});
  await assert.rejects(h.handle('quote',{...body,code:'KQ-INVALID'}),{status:400});
  const r=await Promise.allSettled([h.handle('redeem',{...body,orderId:one}),h.handle('redeem',{...body,orderId:two})]);
  assert.equal(r.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(r[1].reason.status,409);
  assert.deepEqual(await h.handle('redeem',{...body,orderId:one}),r[0].value);
  assert.equal((await h.database.read()).analytics['instagram/scoop'].redeemed,1);
  h.travel(73*3600000);
  await assert.rejects(h.handle('quote',body),{status:422});
});
test('production coupons are blocked; consent, admin auth, caps and deduplication',async()=>{
  const h=harness(false);
  await assert.rejects(h.handle('admin'),{status:401});
  await assert.rejects(h.handle('settings',{rules}),{status:401});
  await assert.rejects(h.handle('redeem',{orderId:one}),{status:403});
  await assert.rejects(h.handle('event',{event:'visit',eventId:one}),{status:400});
  await h.handle('event',{event:'visit',eventId:one,consent:true,utm:{utm_source:'tiktok'}});
  await h.handle('event',{event:'visit',eventId:one,consent:true,utm:{utm_source:'tiktok'}});
  const s=await h.handle('start',{});
  h.travel(48000);
  assert.equal((await h.handle('finish',{...s,inputs:plays})).coupon,null);
  const admin=await h.handle('admin',{}, {bearer:'test-admin'});
  assert.equal(admin.analytics.tiktok.visits,1);assert.equal(admin.issued,0);
  assert.equal((await h.handle('leaderboard')).rows.length,1);
  const staging=harness();
  await staging.handle('settings',{rules:{...rules,cap:1}}, {bearer:'test-admin'});
  const sessions=await Promise.all([staging.handle('start'),staging.handle('start')]);
  staging.travel(48000);
  const results=await Promise.all(sessions.map(s=>staging.handle('finish',{...s,inputs:plays})));
  assert.equal(results.filter(r=>r.coupon).length,1);
});
