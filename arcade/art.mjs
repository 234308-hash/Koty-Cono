import { WIDTH, HEIGHT, FLOOR, TYPES } from './engine.mjs';

const ink = '#321d43';
const cream = '#fff1d5';
const rose = '#f48ab6';
const gold = '#ffd474';
const mint = '#7edccc';
const frame = (ctx, x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
function polygon(ctx, color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fill();
}
function blocks(ctx, x, y, specs) {
  for (const [dx, dy, w, h, c] of specs) frame(ctx, x + dx, y + dy, w, h, c);
}
function scoop(ctx, x, y, color, chocolate = false) {
  blocks(ctx, x, y, [
    [6,2,18,2,ink],[2,6,26,15,ink],[4,4,22,19,ink],[7,22,17,3,ink],
    [4,10,22,9,color],[6,6,18,15,color],[9,4,12,17,color],[4,17,22,4,chocolate?'#904e43':'#cf6197'],
    [7,20,16,2,color],[8,7,8,2,cream],[6,9,3,3,cream],[20,12,3,2,cream],
    [11,14,2,3,chocolate?'#572e42':'#ffce77'],[16,11,3,2,mint]
  ]);
}
function star(ctx, x, y, color, radius = 8) {
  polygon(ctx, color, [[x,y-radius],[x+2,y-2],[x+radius,y],[x+2,y+2],[x,y+radius],[x-2,y+2],[x-radius,y],[x-2,y-2]]);
}
function cone(ctx, x, y, phase) {
  const stride = phase % 2 === 0 ? -2 : 2;
  blocks(ctx, x, y, [[1,17,7,5,ink],[23,17,7,5,ink],[4,18,4,2,cream],[23,18,4,2,cream],
    [7,18,17,7,ink],[8,24,14,5,ink],[11,29,8,5,ink],[9,19,13,6,'#e3a16a'],[10,24,10,4,'#f8bd7e'],
    [13,28,4,4,'#e29c68'],[10,21,2,2,'#a65b56'],[14,23,2,2,'#a65b56'],[18,21,2,2,'#a65b56'],
    [12,26,2,2,'#a65b56'],[17,26,2,2,'#a65b56'],[10+stride,32,5,3,ink],[16-stride,32,5,3,ink],
    [8+stride,34,7,2,ink],[16-stride,34,7,2,ink],[9+stride,33,5,1,'#f47caa'],[17-stride,33,5,1,'#f47caa']]);
  scoop(ctx, x, y - 5, rose);
  blocks(ctx, x, y, [[9,8,2,4,ink],[19,8,2,4,ink],[13,12,4,2,ink],[7,12,3,1,'#ffbdc9'],[21,12,3,1,'#ffbdc9']]);
}
const types = Object.keys(TYPES);
function atlas() {
  const sheet = document.createElement('canvas');
  sheet.width = Math.max(160, types.length * 32);
  sheet.height = 96;
  const c = sheet.getContext('2d');
  c.imageSmoothingEnabled = false;
  for (let i = 0; i < 4; i++) cone(c, i * 40 + 5, 7 + i % 2, i);
  types.forEach((kind, i) => {
    const x = i * 32 + 1;
    const y = 47;
    if (TYPES[kind].points) {
      scoop(c, x, y, TYPES[kind].color, kind === 'chocolate');
      if (kind === 'golden') star(c, x + 23, y + 6, cream, 5);
    } else if (kind === 'sun' || kind === 'fire') {
      star(c, x + 15, y + 14, kind === 'sun' ? '#ec6b60' : ink, 15);
      blocks(c, x, y, [[8,6,14,16,ink],[6,9,18,10,ink],[9,8,12,13,'#fa805d'],[8,10,14,8,'#fa805d'],
        [11,11,8,7,gold],[11,12,2,2,ink],[17,12,2,2,ink],[13,17,5,2,ink]]);
      if (kind === 'fire') polygon(c, '#ffbf67', [[x+8,y+11],[x+10,y+2],[x+15,y+9],[x+18,y+3],[x+22,y+12]]);
    } else if (kind === 'heat') {
      for (let j = 0; j < 3; j++) {
        const sy = y + 5 + j * 7;
        polygon(c, ink, [[x+1,sy],[x+9,sy-2],[x+19,sy+1],[x+29,sy-2],[x+29,sy+3],[x+20,sy+5],[x+9,sy+2],[x+1,sy+5]]);
        blocks(c, x, sy, [[2,1,7,2,'#ff8aa1'],[9,0,9,2,'#ff8aa1'],[17,2,6,2,gold],[23,0,6,2,'#ff8aa1']]);
      }
    } else if (kind === 'cherry') {
      blocks(c, x, y, [[14,2,8,2,ink],[16,4,5,3,mint],[13,5,3,11,ink],[19,5,3,12,ink],
        [5,13,12,10,ink],[7,12,8,12,ink],[15,16,12,10,ink],[17,15,8,12,ink],
        [7,15,8,7,'#ee5681'],[17,18,8,7,'#ee5681'],[8,15,3,2,cream],[18,18,3,2,cream]]);
    } else if (kind === 'shield') {
      polygon(c, ink, [[x+3,y+4],[x+15,y],[x+27,y+4],[x+25,y+19],[x+15,y+27],[x+5,y+19]]);
      polygon(c, '#79dcec', [[x+6,y+6],[x+15,y+3],[x+24,y+6],[x+22,y+18],[x+15,y+24],[x+8,y+18]]);
      star(c, x + 15, y + 12, cream, 7);
    } else {
      star(c, x + 15, y + 13, ink, 13);
      star(c, x + 15, y + 13, mint, 10);
      blocks(c, x, y, [[8,6,3,3,cream],[19,6,3,3,cream],[8,17,3,3,cream],[19,17,3,3,cream],[13,11,4,4,cream]]);
    }
  });
  return sheet;
}

function cloud(c, x, y, tint) {
  blocks(c,x,y,[[0,9,62,9,tint],[10,4,43,17,tint],[20,0,21,13,tint],[5,18,46,2,'#f9c6c7'],[14,6,30,4,'#fff6ea']]);
}
function building(c, x, y, w, h, wall, roof) {
  blocks(c,x,y,[[0,0,w,h,'#957b9e'],[2,2,w-4,h-2,wall],[-3,-4,w+6,5,roof],[3,4,w-6,3,'#f8e4e0'],[w-6,6,4,h-7,'#b894af']]);
  for (let row = 0; row < 3; row++) for (let col = 6; col < w - 13; col += 15) {
    const wy = 13 + row * 19;
    if (wy + 12 >= h) continue;
    blocks(c,x+col,y+wy,[[0,0,11,13,'#a488ad'],[2,2,7,9,'#ffdec2'],[2,5,7,1,'#a488ad'],[5,2,1,9,'#a488ad'],[-1,11,13,2,roof]]);
  }
}
function tree(c,x,y) {
  blocks(c,x,y,[[11,24,6,22,'#9b6476'],[12,25,2,20,'#cd9089'],[3,8,24,22,'#527e86'],[7,3,17,30,'#527e86'],
    [5,11,21,13,'#77b8a2'],[8,6,15,22,'#83c2a6'],[10,8,9,5,'#a7d4ac'],[6,14,3,5,'#a7d4ac'],
    [22,17,3,4,'#efacb4'],[12,11,3,3,'#f9ccbf'],[15,22,3,3,'#efacb4'],[4,44,20,3,'#b17c91']]);
}
function shop(c,t,subtle) {
  blocks(c,62,260,[[9,2,210,20,ink],[15,-4,198,5,'#6f4b92'],[3,19,222,127,ink],[8,24,212,116,'#f4c7ae'],
    [12,25,204,92,'#f8dec0'],[16,29,196,5,'#fff1d5'],[4,137,220,10,'#956286'],[14,125,198,10,'#d59a99'],
    [19,36,190,4,'#c698ac'],[27,5,172,26,'#6f4b92'],[32,9,162,18,ink]]);
  c.font = '10px "Arcade Pixel", monospace';
  c.textAlign = 'center';
  c.fillStyle = cream;
  c.fillText('KOTY CONO', 176, 283);
  for (let i = 0; i < 12; i++) {
    const x = 63 + i * 19;
    polygon(c, i % 2 ? cream : rose, [[x+5,294],[x+20,294],[x+21,317],[x,317]]);
    frame(c,x,317,19,5,i%2?'#deb5a7':'#bf6396');
  }
  for (const x of [86, 218]) {
    blocks(c,x,331,[[0,0,50,52,ink],[3,3,44,44,'#80b2b4'],[6,6,38,22,'#b5dfce'],[6,31,38,12,'#51747e'],
      [8,8,5,20,'#e7f0d0'],[0,47,50,6,'#b07890'],[22,3,3,45,'#72527e']]);
    for(let i=0;i<3;i++){
      const color=[rose,mint,gold][i];
      const bob=subtle?0:Math.floor((t/12+i)%3);
      blocks(c,x+6+i*13,358+bob,[[1,0,6,2,color],[0,2,8,5,color],[2,7,5,4,'#d89978'],[3,11,3,3,gold]]);
    }
  }
  blocks(c,149,329,[[0,0,56,78,ink],[4,4,48,73,'#a379a8'],[7,7,42,38,'#5c8190'],[10,10,36,31,'#8ac5be'],
    [12,12,4,23,'#d1e3cb'],[41,47,6,3,gold],[10,52,35,16,'#915f9d'],[13,55,29,10,'#b889b5'],
    [-7,74,70,6,'#cb99a2'],[-12,80,80,5,'#976988']]);
  for (const x of [73,276]) {
    blocks(c,x,370,[[0,0,13,3,ink],[1,3,11,14,'#b87791'],[2,16,9,2,'#876179'],[5,-13,3,13,'#618b83'],
      [1,-9,5,5,mint],[7,-8,5,5,mint],[1,-13,5,4,rose],[7,-15,5,4,gold]]);
  }
}

export function createArt(canvas) {
  const c = canvas.getContext('2d', { alpha: false });
  const sheet = atlas();
  const particles = [];
  const popups = [];
  let shake = 0;
  let stage = { left: 0, top: 0, width: WIDTH, height: HEIGHT };

  function fit() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const scale = Math.min(width / WIDTH, height / HEIGHT);
    const logicalWidth = Math.max(WIDTH, Math.round(width / scale));
    const logicalHeight = Math.max(HEIGHT, Math.round(height / scale));
    if (stage.width === logicalWidth && stage.height === logicalHeight) return;
    stage = {
      left: -Math.floor((logicalWidth - WIDTH) / 2),
      top: -Math.floor((logicalHeight - HEIGHT) * .75),
      width: logicalWidth,
      height: logicalHeight
    };
    canvas.width = logicalWidth;
    canvas.height = logicalHeight;
  }

  function gameX(clientX) {
    const rect = canvas.getBoundingClientRect();
    return stage.left + (clientX - rect.left) * stage.width / rect.width;
  }

  function fx(events, reduced) {
    for (const e of events) {
      if (e.event === 'hit' && !reduced) shake = 9;
      if (!reduced) for (let i = 0; i < 9; i++) {
        const angle = i * 2.399;
        particles.push({ x: e.x, y: e.y, vx: Math.cos(angle) * (1 + i % 4), vy: Math.sin(angle) * 3, life: 21, color: TYPES[e.kind].color });
      }
      popups.push({ x: e.x, y: e.y, life: 38, text: e.points ? '+' + e.points + (e.multiplier > 1 ? '  ×' + e.multiplier : '') : ({ hit:'−1',block:'BLOCK',power:'POWER!' })[e.event] });
    }
  }
  function paint(game, tick, reduced) {
    c.imageSmoothingEnabled = false;
    const t = reduced ? 0 : tick;
    const { left, top, width, height } = stage;
    const right = left + width;
    const bottom = top + height;
    c.save();
    c.translate(-left, -top);
    frame(c,left,top,width,height,'#fbd6d4');
    frame(c,left,top,width,-top,'#e9cae8');
    for (let i=0;i<8;i++) frame(c,left,i*38,width,38,['#e9cae8','#edcde7','#f2d1e5','#f5d2df','#f8d4dd','#f9d8d9','#fbdcd8','#fbe1d5'][i]);
    c.save();
    if (shake > 0) c.translate(shake % 2 ? 2 : -2, 0);
    if (shake) shake--;
    const skyWidth = width + 135;
    for (let i = 0; i < Math.ceil(skyWidth / 111); i++) {
      const travel = i * 111 - t * (.18 + i % 2 * .16);
      const x = left - 65 + Math.floor((travel % skyWidth + skyWidth) % skyWidth);
      cloud(c,x,Math.round(top * .45) + 54 + i % 3 * 43,'#ffeddf');
    }
    star(c,274,100,'#fff1cf',30);
    star(c,274,100,'#ffe5b4',20);
    const parallax = game ? (game.x - 180) / 45 : 0;
    c.save();
    c.translate(Math.round(-parallax),0);
    const district = [['#d7b6d9','#a582b5'],['#e7bdca','#b68da9'],['#d8c4e3','#a88cb3']];
    for (let i=0;i<Math.ceil(-left/57);i++) {
      const y = 165 + (i * 27) % 70;
      const colors = district[i % district.length];
      building(c,-57*(i+1),y,55,408-y,...colors);
      building(c,WIDTH+57*i,y+12,55,396-y,...colors);
    }
    [[-10,183,61,218,'#d7b6d9','#a582b5'],[55,224,51,177,'#eac7d9','#b58aac'],[251,200,54,201,'#dac4e5','#a88db6'],
      [310,158,61,246,'#e7bbd2','#b285aa'],[126,214,47,177,'#f0c5d0','#a684b0'],[182,179,62,221,'#deb6d0','#b38db5']].forEach(b=>building(c,...b));
    c.restore();
    shop(c,t,reduced);
    tree(c,13,351);
    tree(c,313,353);
    blocks(c,22,375,[[0,0,15,16,'#835886'],[2,2,11,12,cream],[5,5,5,2,rose],[6,7,3,5,gold],[6,16,3,12,'#8e667e']]);
    for (let x=-47;x>left-28;x-=91) tree(c,x,353);
    for (let x=WIDTH+19;x<right;x+=91) tree(c,x,351);
    frame(c,left,411,width,11,'#d2a3ae');
    frame(c,left,421,width,bottom-421,'#8e687e');
    frame(c,left,424,width,5,'#f1baab');
    frame(c,left,431,width,29,'#a4778b');
    frame(c,left,461,width,4,'#dd989c');
    for(let x=Math.floor(left/30)*30;x<right;x+=30) {
      frame(c,x+Math.round(parallax),418,2,4,'#b8829b');
      frame(c,x+6,447,13,2,'#cba095');
      frame(c,x,472,18,1,'#a37b90');
    }
    for (const x of [0,WIDTH]) {
      if (x>left && x<right) blocks(c,x-2,405,[[0,0,4,25,'#8c5e82'],[-1,0,6,5,gold],[1,8,2,10,cream]]);
    }
    const player = game ?? {
      x: 180, y: FLOOR, vx: 0,
      drops: ['vanilla','strawberry','golden','chocolate'].map((kind,id)=>({
        kind, id, x:[40,111,251,319][id], y:top + (id*103+t*(.8+id*.12)) % (FLOOR-top)
      }))
    };
    for (const d of player.drops) {
      const bob = reduced ? 0 : Math.floor(Math.sin((t+d.id*8)/5)*2);
      c.drawImage(sheet,types.indexOf(d.kind)*32,46,32,30,Math.round(d.x-16),Math.round(d.y-13+bob),32,30);
      if (!reduced && d.kind==='golden') star(c,d.x+14,d.y-7,gold,3+Math.floor(t%8/4));
    }
    frame(c,Math.round(player.x)-17,FLOOR+14,34,4,'#76516e');
    if (player.shield) {
      c.strokeStyle = '#a7f5ed';
      c.lineWidth = 2;
      c.strokeRect(Math.round(player.x)-21,Math.round(player.y)-27,42,46);
    }
    if (!player.hurt || reduced || player.hurt % 5 < 3) {
      const pose = reduced ? 0 : Math.abs(player.vx) > 2 ? Math.floor(t/3)%4 : Math.floor(t/16)%2;
      c.drawImage(sheet,pose*40,0,40,46,Math.round(player.x)-20,Math.round(player.y)-28,40,46);
    }
    for (const p of particles) {
      if (p.life-- <= 0) continue;
      p.x += p.vx; p.y += p.vy; p.vy += .16;
      frame(c,Math.round(p.x),Math.round(p.y),2+p.life%2,2+p.life%2,p.color);
    }
    for (const p of popups) {
      if (p.life-- <= 0) continue;
      c.font = '900 14px "Arcade Sans", monospace';
      c.textAlign='center';
      if (!reduced) p.y-=.85;
      c.lineWidth=3;
      c.strokeStyle=ink;
      c.strokeText(p.text,p.x,p.y);
      c.fillStyle=gold;
      c.fillText(p.text,p.x,p.y);
    }
    while (particles[0]?.life <= 0) particles.shift();
    while (popups[0]?.life <= 0) popups.shift();
    c.restore();
    c.restore();
  }
  return { paint, fit, gameX, fx, sheet, reset(){ particles.length=0;popups.length=0;shake=0; } };
}
