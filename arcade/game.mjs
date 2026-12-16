import { createArt } from './art.mjs';
import { makeAudio } from './audio.mjs';
import { message } from './locale.mjs';
import { DEFAULT_TIERS, KEYS, RATE, ROUND, newGame, rewardTier, step } from './engine.mjs';

const $ = id => document.getElementById(id);
const read = (key,fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key,value) => { try { localStorage.setItem(key,JSON.stringify(value)); } catch { /* Private browsing may disable storage. */ } };
const preferences = { lang:'en', sound:true, music:false, motion:false, measure:false, ...read('koty-arcade-prefs',{}) };
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = $('game');
const art = createArt(canvas);
if ('ResizeObserver' in window) new ResizeObserver(() => art.fit()).observe(canvas);
else window.addEventListener('resize',art.fit);
const audio = makeAudio(preferences);
const text = (key,values) => message(preferences.lang,key,values);
const storeLink = new URL('/','https://arcade.invalid');
storeLink.hash = 'shop';
const utm = {};
const query = new URLSearchParams(location.search);
for (const k of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term']) {
  const v = query.get(k);
  if (v && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/.test(v)) { utm[k]=v;storeLink.searchParams.set(k,v); }
}
const visitId = crypto.randomUUID();
let recordedVisit = false;
let state = 'loading', suspended = null, liveDialog = '', game = null, session = null, result = null, finishError = false;
let countdown = 0, previousCount = 0, lastFrame = 0, carry = 0, frameCount = 0, activeKey = 0, dragKey = 0, lastMask = -1;
let changes = [], high = Math.max(0, Number(read('koty-arcade-best',0)) || 0), rules = DEFAULT_TIERS;
let launch = 0, effectsView = '', dragPointer = null;
const pressed = new Set();
const pointers = new Map();
const chars = { a:KEYS.left,d:KEYS.right,w:KEYS.jump,s:KEYS.drop,arrowleft:KEYS.left,arrowright:KEYS.right,arrowup:KEYS.jump,arrowdown:KEYS.drop };
const isActive = () => state === 'running' || state === 'countdown';

function language() {
  document.documentElement.lang=preferences.lang;
  document.documentElement.dir=preferences.lang==='ar'?'rtl':'ltr';
  $('language').textContent=preferences.lang==='ar'?'English':'العربية';
  for (const element of document.querySelectorAll('[data-i]')) element.textContent=text(element.dataset.i);
  for (const element of document.querySelectorAll('[data-ar]')) element.setAttribute('aria-label',text(element.dataset.ar));
  for (const el of document.querySelectorAll('a.store')) el.href=storeLink.pathname+storeLink.search+storeLink.hash;
  if (liveDialog==='settings') settings();
  else if (liveDialog==='result') showResult(viewingReward);
  else if (liveDialog==='pause') pausePanel();
  else if (liveDialog==='tutorial') tutorial();
  else if (liveDialog==='leaderboard') showBoard();
  paintHud();
}
function savePrefs() { write('koty-arcade-prefs',preferences); }
function setBest(score) { if (score > high) { high=score;write('koty-arcade-best',high); } }
function requestSignal(milliseconds) {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(milliseconds);
  const controller=new AbortController();
  setTimeout(()=>controller.abort(),milliseconds);
  return controller.signal;
}
async function api(action,body,timeout=7000) {
  const response=await fetch('/api/scoop-quest?action='+encodeURIComponent(action),{
    ...(body ? { method:'POST',headers:{ 'Content-Type':'application/json' },body:JSON.stringify(body) } : {}),
    signal:requestSignal(timeout)
  });
  const data=await response.json();
  if (!response.ok) throw new Error(data.error??'Arcade service unavailable');
  return data;
}
function visit() {
  if (!preferences.measure || recordedVisit) return;
  recordedVisit=true;
  api('event',{ event:'visit',eventId:visitId,consent:true,utm }).catch(()=>{recordedVisit=false;});
}
function trackShop() {
  if (!preferences.measure) return;
  fetch('/api/scoop-quest?action=event',{ method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,
    body:JSON.stringify({ event:'shop',eventId:crypto.randomUUID(),consent:true,utm }) }).catch(()=>{});
}
for (const link of document.querySelectorAll('.store')) link.addEventListener('click',trackShop);

function setState(next) {
  state=next;
  document.body.dataset.phase=next;
  $('pause').disabled=!isActive();
  $('ready').hidden=next!=='menu';
  $('loading').hidden=!['loading','connecting'].includes(next);
  $('loading').querySelector('strong').textContent=text(next==='connecting'?'validating':'loading');
  $('countdown').hidden=next!=='countdown';
  if (next==='menu') $('game-hint').textContent=text('controls');
  $('play').disabled=['loading','connecting'].includes(state);
  $('tutorial').disabled=['loading','connecting'].includes(state);
}
function add(tag, value='', className='') {
  const node=document.createElement(tag);node.textContent=value;
  if (className) node.className=className;
  return node;
}
function button(key,callback,type='primary') {
  const node=add('button',text(key),'button '+type);
  node.type='button';node.addEventListener('click',callback);return node;
}
function panel(kind,title,...children) {
  liveDialog=kind;
  const heading=add('h2',title);heading.id='panel-title';
  $('dialog').setAttribute('aria-labelledby',heading.id);
  $('dialog-content').replaceChildren(heading,...children);
  if (!$('dialog').open) $('dialog').showModal();
}
function closePanel() {
  liveDialog='';
  if ($('dialog').open) $('dialog').close();
}
const actions=(...children)=>{const node=add('div','','dialog-actions');node.append(...children);return node;};
function shopButton(coupon) {
  const url=new URL(storeLink);
  if (coupon?.sandbox) url.searchParams.set('scoop_coupon',coupon.code);
  const link=add('a',text('shop'),'button secondary');link.href=url.pathname+url.search+url.hash;
  link.addEventListener('click',trackShop);
  return link;
}
function menu() {
  launch++;
  closePanel();
  audio.stop();
  clearInput();
  game=null;
  setState('menu');
  paintHud();
  $('play').focus({preventScroll:true});
}
function clearInput() {
  pressed.clear();pointers.clear();activeKey=dragKey=0;dragPointer=null;
  document.querySelectorAll('.direction').forEach(node=>node.setAttribute('aria-pressed','false'));
}
function pausePanel() {
  panel('pause',text('paused'),add('p',text('pauseText')),
    actions(button('resume',resume),button('restart',()=>start(game?.training),'secondary'),button('settings',settings,'text-button'),button('exit',menu,'text-button')));
}
function pause(show=true) {
  if (!isActive()) return;
  suspended=state;
  clearInput();
  audio.stop();
  setState('paused');
  if (show) pausePanel();
}
function resume() {
  if (state!=='paused' || !suspended) return;
  closePanel();
  clearInput();
  setState(suspended);
  if (suspended==='running') audio.play();
  suspended=null;carry=0;lastFrame=performance.now();
  $('cabinet').focus({preventScroll:true});
}
function dismiss() {
  const kind=liveDialog;
  closePanel();
  if (kind==='pause') resume();
  else if (kind==='settings' && state==='paused') pausePanel();
  else if (kind==='result') menu();
}
$('close').addEventListener('click',dismiss);
$('dialog').addEventListener('cancel',event=>{event.preventDefault();dismiss();});

function settings() {
  if (isActive()) pause(false);
  const list=add('div');
  for (const [option,label] of [['sound','sound'],['music','music'],['motion','motion'],['measure','measure']]) {
    const row=add('label','','setting'), box=document.createElement('input');
    box.type='checkbox';box.checked=Boolean(preferences[option]);
    box.addEventListener('change',()=>{
      preferences[option]=box.checked;savePrefs();audio.unlock();
      if (option==='sound') audio.effect('catch');
      if (option==='measure') visit();
    });
    row.append(add('span',text(label)),box);list.append(row);
  }
  panel('settings',text('settings'),list,add('p',text('privacy'),'fine'),
    actions(button(state==='paused'?'resume':'close',state==='paused'?resume:dismiss,'secondary')));
}
function tutorial() {
  const items=add('ul');
  for(const key of ['tutorialMove','tutorialScore','tutorialPowers']) items.append(add('li',text(key)));
  const [first,second]=rules;
  panel('tutorial',text('tutorialTitle'),items,add('p',text('rules',{first:first.at,fp:first.percent,second:second.at,sp:second.percent})),
    actions(button('practice',()=>start(true)),button('play',()=>start(false),'secondary')));
}
async function showBoard() {
  const rows=add('div',text('verification'));
  panel('leaderboard',text('leaderboard'),add('p',text('localBest')+' · '+high,'notice'),rows);
  try {
    const board=await api('leaderboard');
    if (!board.rows.length) { rows.textContent=text('emptyBoard');return; }
    rows.textContent='';
    board.rows.forEach((entry,index)=>{
      const row=add('div','','board-row');
      row.append(add('span',(index+1)+'. '+entry.name),add('strong',String(entry.score)));
      rows.append(row);
    });
  } catch { rows.textContent=text('unavailableBoard'); }
}
function showResult(reward=false) {
  viewingReward=reward;
  if (state!=='finished' || !game) return;
  if (game.training) {
    panel('result',text('practiceDone'),add('p',text('practiceSummary',{n:game.caught})),actions(button('play',()=>start(false)),button('practice',()=>start(true),'secondary'),button('exit',menu,'text-button')));
    return;
  }
  const tier=result?result.tier:rewardTier(game.score,game.survived,rules);
  const title=tier?'victory':game.survived?'survived':'defeat';
  const detail=add('p',text(tier?'victorySummary':game.survived?'survivedSummary':'defeatSummary',{p:tier?.percent}));
  const score=add('div',String(result?.score??game.score)+' PT','result');
  const status=add('p',text(result?'verified':session&&!finishError?'verification':'offline'),'notice');
  const children=[score,detail,status];
  if (finishError && session) children.push(actions(button('retryVerify',()=>{finishError=false;showResult();void verify();},'text-button')));
  if (tier && reward) {
    const coupon=result?.coupon;
    children.push(add('div',tier.percent+'%','result'));
    if (!coupon) children.push(add('p',text(result?.mode==='sandbox'?'unavailable':'offTerms')));
    if (coupon) {
      const code=add('p',coupon.code,'code'), info=add('p',text('expires')+' · '+new Date(coupon.expires).toLocaleString(preferences.lang==='ar'?'ar-EG':'en-EG'));
      const note=add('p','','notice');
      children.push(code,info,add('p',text('terms',{min:coupon.minimum/100,max:coupon.maximum/100})),note);
      const copy=button('copy',async()=>{try{await navigator.clipboard.writeText(coupon.code);note.textContent=text('copied');}catch{note.textContent=text('copyFail');}});
      children.push(actions(copy,shopButton(coupon),button('restart',()=>start(false),'text-button')));
    } else children.push(actions(shopButton(),button('restart',()=>start(false)),button('exit',menu,'text-button')));
    panel('result',text('rewards'),...children);
  } else {
    const buttons=[];
    if (tier) buttons.push(button('rewards',()=>showResult(true)));
    buttons.push(button('restart',()=>start(false),tier?'secondary':'primary'));
    buttons.push(button('exit',menu,'text-button'));
    panel('result',text(title),...children,actions(...buttons));
  }
}
let viewingReward=false;
function reveal() {
  setState('finished');
  audio.stop();
  clearInput();
  setBest(game.training?0:game.score);
  viewingReward=false;
  audio.effect(game.survived?'victory':'defeat');
  showResult();
  if (session&&!game.training) void verify();
}
async function verify() {
  const stamp=launch;
  try {
    const outcome=await api('finish',{id:session.id,token:session.token,inputs:changes});
    if (launch!==stamp) return;
    result=outcome;
    setBest(outcome.score);
  } catch {
    if (launch!==stamp) return;
    finishError=true;
  }
  if (liveDialog==='result') showResult(viewingReward);
}
async function start(training=false) {
  const stamp=++launch;
  closePanel();audio.unlock();audio.stop();clearInput();art.reset();
  setState('connecting');
  game=null;session=null;result=null;finishError=false;changes=[];lastMask=-1;carry=0;
  let seed=crypto.getRandomValues(new Uint32Array(1))[0];
  if (!training) {
    try {
      const started=await api('start',{consent:preferences.measure,utm},4600);
      if (launch!==stamp) return;
      session=started;seed=started.seed;rules=started.tiers;
    } catch { if (launch!==stamp) return; }
  }
  game=newGame(seed,training);
  countdown=3000;previousCount=3;
  $('countdown').textContent='3';$('game-hint').textContent=text(training?'practiceGoal':'controls');
  setState('countdown');
  paintHud();
  audio.effect('countdown');
  $('cabinet').focus({preventScroll:true});
}
function currentMask() {
  const mask=activeKey|[...pointers.values()].reduce((value,key)=>value|key,0);
  if (dragPointer===null) return mask;
  const distance=dragKey-game.x;
  const direction=Math.abs(distance)<8?0:distance<0?KEYS.left:KEYS.right;
  return (mask & ~(KEYS.left | KEYS.right)) | direction;
}
function paintHud() {
  const score=game?.score??0, lives=game?.lives??3, time=Math.max(0,Math.ceil(((game?.training?420:ROUND)-(game?.tick??0))/RATE));
  $('score').textContent=String(score).padStart(3,'0');
  $('best').textContent=String(high).padStart(3,'0');
  $('time').textContent='0:'+String(time).padStart(2,'0');
  $('hearts').textContent=Array.from({length:3},(_,i)=>i<lives?'◆':'◇').join(' ');
  $('hearts').setAttribute('aria-label',lives+' '+text('lives'));
  const next=rules.find(rule=>score<rule.at)?.at??rules.at(-1).at;
  $('meter').style.width=(Math.min(1,score/next)*100)+'%';
  const tags=game?[game.combo>=5?text('combo')+' '+game.combo:null,game.shield?text('ice'):null,game.cherry?text('double'):null,game.snow?text('slow'):null].filter(Boolean):[];
  const combined=tags.join('|');
  if (combined!==effectsView) {effectsView=combined;$('effects').replaceChildren(...tags.map(tag=>add('span',tag)));}
}
function frame(time) {
  const delta=Math.max(0,Math.min(250,time-(lastFrame||time)));
  lastFrame=time;frameCount++;
  if (state==='countdown') {
    countdown-=delta;
    const n=Math.ceil(countdown/1000);
    if (n<=0) {setState('running');audio.effect('start');audio.play();}
    else if (n!==previousCount) {previousCount=n;$('countdown').textContent=String(n);audio.effect('countdown');}
  }
  if (state==='running') {
    carry+=delta;
    while (carry>=1000/RATE && state==='running') {
      const mask=currentMask();
      if(mask!==lastMask) {changes.push([game.tick,mask]);lastMask=mask;}
      step(game,mask);carry-=1000/RATE;
      if(game.events.length) {
        art.fx(game.events,preferences.motion||motion.matches);
        for(const e of game.events) audio.effect(e.kind==='golden'?'gold':e.event);
        if (game.training && game.caught>0) $('game-hint').textContent=text('practiceGot');
      }
      if (game.done) reveal();
    }
    paintHud();
  }
  if (frameCount%2===0 || state==='running') art.paint(game,frameCount,preferences.motion||motion.matches);
  requestAnimationFrame(frame);
}
function keyUpdate() { activeKey=[...pressed].reduce((mask,key)=>mask|chars[key],0); }
window.addEventListener('keydown',event=>{
  const key=event.key.toLowerCase();
  if ((key==='escape'||key==='p')&&isActive()) {event.preventDefault();pause();return;}
  if (!isActive() || !Object.hasOwn(chars,key)) return;
  event.preventDefault();pressed.add(key);keyUpdate();
});
window.addEventListener('keyup',event=>{pressed.delete(event.key.toLowerCase());keyUpdate();});
window.addEventListener('blur',()=>{ if (isActive()) pause();else clearInput(); });
document.addEventListener('visibilitychange',()=>{if(document.hidden&&isActive())pause();});
const deck = document.querySelector('.game-deck');
function preventPlayfieldLongPress(event) {
  // Android may start a native long-press gesture even when pointerdown was canceled.
  if (isActive() && event.cancelable) event.preventDefault();
}
for (const surface of [canvas, deck]) {
  surface.addEventListener('touchstart',preventPlayfieldLongPress,{passive:false});
}
$('cabinet').addEventListener('contextmenu',event=>{
  if (isActive() || canvas.contains(event.target) || deck.contains(event.target)) event.preventDefault();
});

for (const node of document.querySelectorAll('[data-mask]')) {
  node.addEventListener('pointerdown',event=>{
    if(!isActive())return;
    event.preventDefault();node.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId,Number(node.dataset.mask));node.setAttribute('aria-pressed','true');
  });
  for (const name of ['pointerup','pointercancel','lostpointercapture']) node.addEventListener(name,event=>{
    pointers.delete(event.pointerId);node.setAttribute('aria-pressed','false');
  });
}
function drag(event) {
  if (event.pointerId===dragPointer) dragKey=art.gameX(event.clientX);
}
canvas.addEventListener('pointerdown',event=>{
  if (!isActive() || dragPointer!==null) return;
  canvas.setPointerCapture(event.pointerId);
  dragPointer=event.pointerId;
  drag(event);
});
canvas.addEventListener('pointermove',drag);
for (const name of ['pointerup','pointercancel','lostpointercapture']) {
  canvas.addEventListener(name,event=>{ if (event.pointerId===dragPointer) dragPointer=null; });
}
$('pause').addEventListener('click',()=>pause());
$('play').addEventListener('click',()=>start(false));
$('tutorial').addEventListener('click',tutorial);
$('leaderboard').addEventListener('click',showBoard);
$('settings').addEventListener('click',settings);
$('language').addEventListener('click',()=>{
  preferences.lang=preferences.lang==='ar'?'en':'ar';savePrefs();language();
});
language();
art.fit();
art.paint(null,0,preferences.motion||motion.matches);
setState('menu');
requestAnimationFrame(frame);
api('status',null,3500).then(data=>{
  if(data.tiers?.length===2&&!game) rules=data.tiers;
  if(data.rewardsEnabled) {
    const el=document.querySelector('.offer');
    el.dataset.i='sandbox';el.textContent=text('sandbox');
  }
}).catch(()=>{});
visit();
