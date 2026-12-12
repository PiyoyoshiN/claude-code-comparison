import { W, H, TAU, FRAME, REWIND_TICKS, clamp } from './engine.mjs';
import { BELL_RADIUS, pendulumAt } from './score.mjs';
import {drawMechanisms} from './ui/mechanisms.mjs';
import {nearbyPartner,CROSS_REACH} from './mechanics/crosscut.mjs';
import {ROLES} from './company/roles.mjs';
import {drawCrewSprite,drawGuardianSprite} from './company/sprites.mjs';
import {drawAttack,drawWave} from './company/attack-art.mjs';
import {drawClock} from './company/clock.mjs';
import {FIELD_GUIDE,FOE_SHEET,FOE_CELL,FOE_POSES} from './content/field-guide.mjs';
import {consumeTicks} from './mechanics/eater.mjs';
import {WATER_SPREAD} from './content/enemies.mjs';

const gold='#ffc66b', light='#fff0c8', mint='#77efdb', pale='#d7fff3', danger='#ff795e';
const heroRows = [
  '......222.......','.....233322.....','....23444332....','...2344554332...',
  '..234443335332..','..243311111332..','..233111168112..','...23111118812..',
  '..22333511112...','.233344332222...','23322355333532..','22.22665543332..',
  '2.2266655432332.','..2666555432.22.','.26665574332....','.265556773321...',
  '22555332119221..','2553322111...1..','23322.1221......','.22...122211....',
  '.....111.121....','....1991.1991...'
];
const heroPal = ['','#101918','#3d281f','#874326','#cf742b','#ffbd52','#e4c896','#9b8974','#ffffc8','#7c6351'];
const echoPal = ['','#103f46','#17545a','#227979','#3aa6a0','#75e1c7','#a7f9e5','#57acaa','#f0fff1','#5ea8a5'];
const shadePal = ['','#321d35','#662d54','#934361','#c85578','#ff8d92','#ffc3ad','#b96680','#fff5c7','#a76d86'];
const miteRows = [
  '...2......2...','...23....32...','....322223....','..2244444422..',
  '.234466664432.','..2431551342..','22233155133222','2..23333332..2',
  '..2234444322..','.32.232232.23.','22..22..22..22'
];
const guardRows = [
  '.....22....22.....','....2342..2432....','....2343333432....','.....23444332.....',
  '....2346664432....','....2341221432....','....2331551332....','.....23444332.....',
  '..22223333332222..','.2344334444334432.','.2433346666433342.',
  '.2333234444323332.','..23223433432232..','..23223333332232..',
  '.2332234444322332.','..22.23477432.22..','....2343333432....','...233321123332...',
  '...23221..12232...','...2211....1122...','..23321....12332..'
];
const seerRows = [
  '.......6.......','......656......','......252......','.....23532.....','....2345432....',
  '...234664432...','..23433333432..','..23311111332..','...231555132...','....2333332....',
  '...234333432...','..23345654332..','.2333445443332.','233223444322332',
  '22..2333332..22','...233223332...','..2322.2.2232..','..22...2...22..'
];
const ramRows = [
  '..66...........66..','..346.........643..','...346..222..643...','...2342233322432...',
  '....23444444432....','..223446666644322..','.23443333333334432.','2343331555551333432',
  '2333321555551233332','.23443333333334432.','..223444444444322..','..232233333332232..',
  '.2332.2244422.2332.','2222..22...22..2222'
];
const foePal = ['','#1b1b26','#342a34','#654447','#b57755','#ff7056','#e6c492','#987987'];
const seerPal = ['','#1a1923','#34243d','#624160','#a56680','#ff9d81','#e8c5ae','#9f8cb6'];

function bitmap(rows, palette) {
  const image=document.createElement('canvas');
  image.width=Math.max(...rows.map(r=>r.length)); image.height=rows.length;
  const p=image.getContext('2d');
  rows.forEach((row,y)=>[...row].forEach((color,x)=>{
    if (color!=='.') { p.fillStyle=palette[Number(color)]; p.fillRect(x,y,1,1); }
  }));
  return image;
}
const sprites = {};
let foeSheet,foeFlash;
function loadSprites() {
  if (sprites.hero) return;
  const entries = {hero:[heroRows,heroPal], echo:[heroRows,echoPal], shade:[heroRows,shadePal], mite:[miteRows,foePal],
    guard:[guardRows,foePal], seer:[seerRows,seerPal], ram:[ramRows,foePal]};
  for (const [k,[rows,pal]] of Object.entries(entries)) {
    sprites[k]=bitmap(rows,pal);
    sprites[k+'Flash']=bitmap(rows,pal.map((c,i)=>i?'#fff2db':''));
  }
  const sheet=new Image();
  sheet.onload=()=>{
    const flash=document.createElement('canvas');
    flash.width=sheet.width;flash.height=sheet.height;
    const ctx=flash.getContext('2d');
    ctx.drawImage(sheet,0,0);ctx.globalCompositeOperation='source-in';
    ctx.fillStyle='#fff2db';ctx.fillRect(0,0,sheet.width,sheet.height);
    foeSheet=sheet;foeFlash=flash;
  };
  sheet.src=FOE_SHEET;
}

function line(c,x1,y1,x2,y2,color,width=1) {
  c.strokeStyle=color; c.lineWidth=width; c.beginPath(); c.moveTo(x1,y1); c.lineTo(x2,y2); c.stroke();
}
function oval(c,x,y,rx,ry,color,fill=false,width=1) {
  c.beginPath(); c.ellipse(x,y,Math.max(.01,rx),Math.max(.01,ry),0,0,TAU);
  if (fill) { c.fillStyle=color; c.fill(); } else { c.strokeStyle=color; c.lineWidth=width; c.stroke(); }
}
function poly(c,points,color) {
  c.beginPath(); points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.closePath(); c.fillStyle=color; c.fill();
}
function glow(c,x,y,r,color) {
  const g=c.createRadialGradient(x,y,0,x,y,r); g.addColorStop(0,color);g.addColorStop(1,'transparent');
  c.fillStyle=g; c.fillRect(x-r,y-r,r*2,r*2);
}
function diamond(c,x,y,r,color) { poly(c,[[x,y-r],[x+r,y],[x,y+r],[x-r,y]],color); }

export function icon(canvas,name,color) {
  const c=canvas.getContext('2d'); canvas.width=24; canvas.height=24;
  const ink=color || gold, shade='#7b6246', high=color || light;
  c.lineCap='square'; c.lineJoin='miter';
  const rect=(x,y,w,h,col=ink)=>{ c.fillStyle=col;c.fillRect(x,y,w,h); };
  const stroke=(a,b,x,y,w=2,col=ink)=>line(c,a,b,x,y,col,w);
  if (name==='hourglass' || name==='loop') {
    rect(3,2,18,2);rect(5,5,14,2,shade);rect(3,20,18,2);
    stroke(6,6,11,11);stroke(18,6,13,11);stroke(11,13,6,18);stroke(13,13,18,18);
    rect(7,18,10,2,high);rect(11,11,2,4,high);
  } else if (name==='edge' || name==='needle') {
    poly(c,[[4,18],[6,14],[17,3],[21,2],[20,7],[9,18]],ink);
    stroke(7,16,19,4,1,'#fff5ca');stroke(4,13,11,20,2,shade);stroke(3,21,7,17,3,ink);
  } else if (name==='heart') {
    poly(c,[[2,6],[5,3],[9,3],[12,6],[15,3],[19,3],[22,6],[22,10],[12,21],[2,10]],ink);
    rect(5,6,4,2,high);
  } else if (name==='gear' || name==='record') {
    for (let i=0;i<8;i++) {c.save();c.translate(12,12);c.rotate(i*TAU/8);rect(-2,-11,4,5,ink);c.restore();}
    oval(c,12,12,7,7,ink,false,3);oval(c,12,12,2.5,2.5,high,false,1);
  } else if (name==='split') {
    stroke(7,3,7,15);stroke(16,3,16,10);diamond(c,7,17,4,ink);diamond(c,16,12,4,high);rect(3,2,17,2,shade);
  } else if (name==='spark') {
    poly(c,[[13,1],[4,13],[10,13],[7,23],[21,9],[14,9],[17,1]],ink);
  } else if (name==='bell') {
    poly(c,[[4,17],[7,14],[7,8],[9,5],[11,4],[11,2],[14,2],[14,4],[17,6],[18,9],[18,14],[21,17]],ink);
    rect(4,18,17,2,high);rect(10,21,5,2,ink);
  } else if (name==='wing') {
    poly(c,[[2,4],[21,8],[13,12],[18,12],[9,16],[13,17],[5,20],[6,12]],ink);
    stroke(5,7,14,10,1,high);
  } else if (name==='ghost') {
    poly(c,[[3,20],[3,9],[6,4],[11,2],[17,3],[20,7],[21,20],[17,18],[14,21],[11,18],[7,21]],ink);
    rect(7,9,3,4,'#173d38');rect(14,9,3,4,'#173d38');
  } else if (name==='gem') {
    poly(c,[[12,1],[19,10],[12,23],[5,12]],ink);poly(c,[[12,3],[11,12],[6,12]],high);
    poly(c,[[12,21],[12,12],[18,10]],shade);
  } else if (name==='sound' || name==='mute') {
    poly(c,[[2,9],[7,9],[12,4],[12,20],[7,15],[2,15]],ink);
    if (name==='sound') {c.strokeStyle=ink;c.lineWidth=1.8;for (const r of [4,8]) {c.beginPath();c.arc(12,12,r,-.85,.85);c.stroke();}}
    else {stroke(15,9,21,15,1.5);stroke(15,15,21,9,1.5);}
  } else if (name==='expand') {
    for (let i=0;i<4;i++) {c.save();c.translate(12,12);c.rotate(i*TAU/4);rect(-9,-9,6,2);rect(-9,-9,2,6);c.restore();}
  } else if (name==='book') {
    stroke(3,4,3,18);stroke(21,4,21,18);stroke(3,4,11,6);stroke(21,4,13,6);stroke(12,6,12,20);stroke(3,18,12,20);stroke(12,20,21,18);
  } else if (name==='score') {
    stroke(7,6,7,16);stroke(18,3,18,13);stroke(7,6,18,3,2.5);stroke(8,9,18,6,1);
    diamond(c,5,17,3.5,ink);diamond(c,16,14,3.5,high);
  } else if (name==='pause') {rect(6,4,4,16);rect(14,4,4,16);}
  else if (name==='play') { poly(c,[[6,3],[21,12],[6,21]],ink); }
}

function blade(c,x,y,a,echo) {
  c.save();c.translate(x,y);c.rotate(a);const b=echo?mint:gold;
  poly(c,[[-2,0],[2,-1.5],[12,-1],[16,0],[12,1],[1,1.5]],b);
  line(c,3,-.5,14,-.5,echo?pale:light,.7);line(c,1,-3,1,3,echo?'#3fa896':'#c0813e',1.6);
  line(c,-3,0,0,0,'#675b4a',1.8);c.restore();
}
function fighter(c,p,t,echo,appearance=1,iframes=0,reduced=false) {
  if (!p) return;
  const x=Math.round(p.x), y=Math.round(p.y), face=Math.cos(p.angle) < -.08 ? -1 : 1;
  const moving=p.flags&FRAME.walking, dash=p.flags&FRAME.dashing;
  const bob=moving ? Math.floor(Math.sin(t*.52)) : 0;
  const color=echo?mint:gold;
  c.save(); c.globalAlpha=appearance;
  oval(c,x,y+1,dash?8:7,2.6,echo?'#47cbbb44':'#030a0bbd',true);
  if (echo) { oval(c,x,y+1,8,3,'#73edc37c'); glow(c,x,y-8,14,'#53ffe12b'); }
  else { oval(c,x,y+1,8,3,'#ffda8b80'); glow(c,x,y-7,13,'#ffc66720'); }
  if (iframes>0 && Math.floor(iframes/4)%2) c.globalAlpha*=.62;
  if (dash) {
    for (let j=1;j<=3;j++) {
      const d=3*j;
      line(c,x-Math.cos(p.angle)*d,y-6+j,x-Math.cos(p.angle)*(d+6),y-6+j,echo?'#68cbb0aa':'#ecca8caa',1);
    }
  }
  if(p.role&&drawCrewSprite(c,p,t,face,echo,reduced)){
    companyIndicators(c,p,x,y,echo,35);
    if(!echo&&iframes>35)diamond(c,x,y-37,1.4,color);
    c.restore();return;
  }
  const hasBlade=!p.role||p.role==='blade';
  if (hasBlade&&Math.sin(p.angle)<-.2) blade(c,x+face*4,y-7,p.angle,echo);
  c.save();c.translate(x,y+bob);c.scale(face,1);
  const sprite=sprites[echo?'echo':'hero'];
  c.drawImage(sprite,-8,-sprite.height+1);
  if (moving) {
    poly(c,[[-5,-12],[-9,-11],[-14,-13+Math.round(Math.sin(t*.38)*1.8)],[-10,-8],[-5,-10]],echo?'#73d8c0':'#d66b34');
  }
  c.restore();
  if (hasBlade&&Math.sin(p.angle)>=-.2) blade(c,x+face*4,y-7+bob,p.angle,echo);
  if(p.role)companyEquipment(c,p,x,y+bob,face,echo);
  if (!echo && iframes>35) diamond(c,x,y-24,1.4,color);
  c.restore();
}
function companyEquipment(c,p,x,y,face,echo) {
  const color=ROLES[p.role].color;
  c.save();c.translate(x,y);c.scale(face,1);
  if(p.role==='ward'){
    poly(c,[[2,-14],[7,-16],[11,-13],[10,-7],[6,-3],[2,-7]],'#234d48');
    poly(c,[[3,-13],[7,-15],[10,-13],[9,-8],[6,-5],[3,-8]],color);
    line(c,6,-13,6,-7,'#348879',1.5);
  }else if(p.role==='chime'){
    line(c,7,-1,10,-22,'#cbad85',1.6);diamond(c,10,-23,3,color);
    oval(c,10,-23,5,5,color,false,.8);
  }else if(p.role==='weaver'){
    line(c,5,-3,10,-22,'#859ca4',1.8);oval(c,10,-22,5,5,color,false,1.5);
    line(c,10,-22,10,-26,light,1);line(c,10,-22,13,-21,light,1);
  }else if(p.role==='smith'){
    line(c,3,-3,10,-19,'#cca777',2.5);
    poly(c,[[3,-20],[8,-23],[16,-19],[14,-14],[9,-14],[3,-17]],'#975c45');
    line(c,4,-20,13,-16,color,2);
  }else if(p.role==='archer'){
    c.beginPath();c.moveTo(5,-23);c.quadraticCurveTo(21,-12,5,-2);c.strokeStyle=color;c.lineWidth=2;c.stroke();
    line(c,5,-23,7,-12,pale,.8);line(c,7,-12,5,-2,pale,.8);line(c,5,-12,16,-13,color,1.1);
  }else if(p.role==='tide'){
    line(c,1,0,14,-23,'#94b8b1',1.8);poly(c,[[10,-20],[16,-28],[15,-19],[12,-17]],color);
  }else if(p.role==='conductor'){
    line(c,3,-7,14,-21,color,1.6);diamond(c,14,-21,2.3,light);
    line(c,-7,-9,-11,-13,'#ede2aa',1.5);
  }else{
    line(c,-7,-9,-13,-17,color,2);line(c,-11,-16,-14,-13,'#9c7c54',1.8);
  }
  c.restore();
  companyIndicators(c,p,x,y,echo,28);
}
function companyIndicators(c,p,x,y,echo,height){
  const color=ROLES[p.role].color;
  if(p.ward>0){
    oval(c,x,y-2,29,20,'#73ffd51b',true);oval(c,x,y-2,29,20,color,false,.9);
  }
  if(echo){
    c.fillStyle='#101b20';c.fillRect(x-7,y-height,14,3);
    c.fillStyle=color;c.fillRect(x-6,y-height+1,Math.ceil(12*p.hp/p.maxHp),1);
  }
}
function gear(c,x,y,r,t,color) {
  c.save();c.translate(x,y);c.rotate(t);
  for(let i=0;i<10;i++){c.rotate(TAU/10);c.fillStyle=color;c.fillRect(-1.5,-r-1,3,3);}
  oval(c,0,0,r-1,r-1,color,false,2);oval(c,0,0,r*.45,r*.45,color,false,1);
  for(let i=0;i<3;i++){ c.rotate(TAU/3);line(c,0,0,0,-r+1,color,1);}
  c.restore();
}
function boss(c,e,t) {
  const x=Math.round(e.x), y=Math.round(e.y), h=e.hit?'#fff0c5':'#b88b51';
  const rage=e.hp<=e.maxHp/2, flame=rage?'#ff674b':'#ffd687';
  const b=Math.round(Math.sin(t*.08));
  c.save();c.translate(x,y+b);
  oval(c,0,1,17,4,'#02080c99',true);
  poly(c,[[-16,-27],[-10,-31],[0,-29],[10,-31],[16,-27],[13,-13],[17,0],[8,-2],[5,0],[0,-2],[-6,1],[-8,-3],[-17,0],[-12,-12]],'#2f2530');
  for (const s of [-1,1]) {
    poly(c,[[s*7,-28],[s*17,-35],[s*19,-32],[s*16,-21],[s*10,-16]],h);
    poly(c,[[s*16,-23],[s*20,-18],[s*18,-8],[s*13,-6],[s*11,-11]],'#77514b');
    line(c,s*13,-18,s*16,-14,flame,1);
  }
  gear(c,0,-20,12,t*.017,h);oval(c,0,-20,8.5,8.5,'#28282a',true);oval(c,0,-20,8,8,'#e4be79');
  for (let i=0;i<12;i++){const a=i*TAU/12;line(c,Math.cos(a)*6,-20+Math.sin(a)*6,Math.cos(a)*7.6,-20+Math.sin(a)*7.6,h,.8);}
  line(c,0,-20,Math.cos(t*.06)*6,-20+Math.sin(t*.06)*6,flame,1.4);
  line(c,0,-20,Math.cos(t*.025)*4,-20+Math.sin(t*.025)*4,'#eaa64d',1.4);
  diamond(c,0,-20,2.2,flame);diamond(c,0,-6,3,h);glow(c,0,-20,13,rage?'#ff433e3a':'#ffc25c30');c.restore();
}
function towerGuardian(c,e,t,form){
  const ink=e.hit?'#fff5d9':e.ink;
  c.save();c.translate(Math.round(e.x),Math.round(e.y));oval(c,0,1,18,4,'#0c1016a8',true);
  if(e.kind==='axle'){
    poly(c,[[-14,-22],[-6,-31],[7,-31],[15,-24],[13,-7],[7,-4],[8,1],[0,0],[-7,1],[-9,-6],[-14,-8]],'#4b3630');
    for(const s of [-1,1]){gear(c,s*13,-20,10,t*.025*s,ink);poly(c,[[s*10,-13],[s*20,-14],[s*21,-5],[s*11,-4]],'#8b6149');line(c,s*12,-11,s*18,-11,'#ffcd8f',1);}
    gear(c,0,-23,8,-t*.03,'#c78941');oval(c,0,-19,6,4,'#262724',true);line(c,-4,-19,4,-19,'#ffcb75',2);
  }else if(e.kind==='observer'){
    const y=-21+Math.sin(t*.065)*2;
    poly(c,[[-6,-11],[0,-15],[6,-11],[11,-1],[0,-4],[-11,-1]],'#584b75');
    oval(c,0,y,21,10,ink,false,1.6);c.save();c.translate(0,y);c.rotate(-.85);oval(c,0,0,19,9,'#9f97cc',false,1.4);c.restore();
    oval(c,0,y,10,10,'#57476f',true);oval(c,0,y,8,4,'#d6c8e2',true);diamond(c,Math.cos(e.angle)*2,y,3.5,'#3a2c52');
    for(let i=0;i<3;i++){const a=t*.027+i*TAU/3;diamond(c,Math.cos(a)*21,y+Math.sin(a)*10,2,ink);}
  }else if(e.kind==='priestess'){
    const y=Math.sin(t*.08)*1.4;
    poly(c,[[0,-33],[7,-26],[6,-15],[15,-3],[21,-1],[9,0],[3,-3],[-5,0],[-19,-2],[-12,-7],[-6,-18],[-7,-26]],'#407b88');
    poly(c,[[-6,-19],[0,-22],[5,-18],[6,-10],[10,-4],[0,-7],[-8,-4],[-4,-11]],'#91d9cf');
    oval(c,0,-25+y,4.5,5,'#243749',true);diamond(c,0,-25+y,1.7,'#f6e1be');
    for(const s of [-1,1]){line(c,s*5,-28,s*10,-39,ink,1.5);line(c,s*9,-35,s*13,-37,ink);oval(c,s*15,-13+y,3,3,'#91dedb',false,1);}
    oval(c,0,-1,19,4,ink,false,1);
  }else{
    const metal=['#bd9a79','#b095bb','#edb7a3'][form]||ink;
    poly(c,[[-10,-26],[-12,-10],[-20,0],[-10,-2],[-6,2],[0,-3],[8,1],[18,0],[12,-9],[9,-27]],'#403143');
    poly(c,[[-8,-31],[0,-36],[8,-31],[6,-19],[0,-14],[-6,-20]],metal);
    poly(c,[[-5,-28],[0,-31],[5,-28],[3,-24],[-3,-24]],'#302436');diamond(c,0,-26,1.8,'#ffe8c1');
    for(const s of [-1,1]){poly(c,[[s*6,-23],[s*18,-32],[s*16,-20],[s*12,-13],[s*9,-16]],metal);line(c,s*10,-14,s*14,-4,ink);}
    gear(c,0,-11,6,t*.02,metal);oval(c,0,-23,23,24,ink,false,.8);
    for(let i=0;i<12;i++){const a=i*TAU/12;diamond(c,Math.cos(a)*23,-23+Math.sin(a)*24,i%4===form?2.4:1.2,ink);}
  }
  c.restore();
}
function creature(c,e,t,run,reduced) {
  if(run.route==='company'&&e.major&&drawGuardianSprite(c,e))return;
  if(e.kind==='boss'){boss(c,e,t);return;}
  if (e.kind==='mirror') { mirrorKeeper(c,e,t); return; }
  if(e.major){towerGuardian(c,e,t,run.form);return;}
  const x=Math.round(e.x), y=Math.round(e.y), face=Math.cos(e.angle)<-.08?-1:1;
  const b=reduced?0:e.kind==='seer' ? Math.round(Math.sin((t+e.variant)*.1)*1.4)-2 :
    e.mode==='hunt' ? Math.round(Math.sin((t+e.id)*.42)) : 0;
  const sp=sprites[(e.sprite||e.kind)+(e.hit>2?'Flash':'')];
  const art=foeSheet&&FIELD_GUIDE[e.kind];
  const height=art?art.height:sp.height;
  const feeding=e.consume>0?e.consume/consumeTicks(e.kind,run.relics):0;
  oval(c,x,y+1,e.r+1.5,e.r*.36,'#02080baa',true);
  c.save();c.translate(x,y+b);c.scale(face,1);
  if(art){
    const charge=e.mode==='tell'?1-e.timer/e.tellLength:e.mode==='lunge'?1:feeding;
    const frame=charge>0?(reduced?FOE_POSES-1:Math.min(FOE_POSES-1,Math.ceil(charge*(FOE_POSES-1)))):0;
    c.drawImage(e.hit>2?foeFlash:foeSheet,frame*FOE_CELL,art.row*FOE_CELL,FOE_CELL,FOE_CELL,-18,-30,36,36);
  }else c.drawImage(sp,-Math.floor(sp.width/2),-sp.height+1);
  c.restore();
  if(feeding){
    c.beginPath();c.arc(x,y-4,e.r+4,-Math.PI/2,-Math.PI/2+TAU*feeding);
    c.strokeStyle=e.ink;c.lineWidth=1.5;c.stroke();
  }
  if(e.elite&&art)diamond(c,x,y-height-6,2.5,e.ink||gold);
  if(e.kind==='smith'&&art){
    c.beginPath();c.arc(x,y-6,10,e.angle-.95,e.angle+.95);c.strokeStyle=e.ink;c.lineWidth=2;c.stroke();
  }
  if(e.ink&&!art){diamond(c,x,y-sp.height-2,e.elite?3:1.7,e.ink);
    if(e.kind==='cog')gear(c,x,y-5,5.5,t*.09,e.ink);
    if(e.kind==='reader'){oval(c,x,y-sp.height+2,7,2,e.ink,false,.8);diamond(c,x+face*8,y-9,2,e.ink);}
    if(e.kind==='eater'||e.kind==='greater'){const reach=e.kind==='greater'?11:8;for(const s of [-1,1])crescent(c,x+reach*s*.65,y-7,s<0?Math.PI:0,reach*.7,1.4,2.3,e.ink);}
    if(e.kind==='smith'){const a=e.angle;c.beginPath();c.arc(x,y-6,10,a-.95,a+.95);c.strokeStyle=e.ink;c.lineWidth=2.8;c.stroke();}
    if(e.kind==='vortex'||e.kind==='drowned')oval(c,x,y-6,8,6,e.ink,false,.8);}
  if(e.kind==='seer')glow(c,x,y-15+b,9,'#ff82662d');
  if (e.hp<e.maxHp) {
    const width=e.kind==='ram'?16:12;
    c.fillStyle='#0c1516'; c.fillRect(x-width/2-1,y-height-4,width+2,3);
    c.fillStyle=danger; c.fillRect(x-width/2,y-height-3,Math.ceil(width*e.hp/e.maxHp),1);
  }
}
function prop(c,o,t,accent) {
  const x=Math.round(o.x), y=Math.round(o.y);
  oval(c,x+2,y+2,o.r+4,4,'#050b0c94',true);
  poly(c,[[x-10,y-3],[x-6,y-7],[x+6,y-7],[x+10,y-3],[x+10,y+1],[x+6,y+4],[x-7,y+4],[x-10,y+1]],'#1b2928');
  line(c,x-8,y+1,x+7,y+1,'#706c50',1.5);
  if(o.kind===0) {
    poly(c,[[x-6,y-4],[x-6,y-17],[x-3,y-21],[x+5,y-20],[x+7,y-16],[x+6,y-3]],'#354445');
    poly(c,[[x-6,y-17],[x-3,y-20],[x-2,y-6],[x-6,y-4]],'#65716a');
    poly(c,[[x-7,y-17],[x-8,y-19],[x-3,y-22],[x+5,y-22],[x+8,y-19],[x+7,y-16]],'#5e6657');
    line(c,x-6,y-17,x+5,y-17,'#9f8558');line(c,x-4,y-7,x+5,y-7,'#7c694a');
    c.fillStyle='#d4a55e';c.fillRect(x-1,y-22,3,2);
  } else if(o.kind===1) {
    poly(c,[[x-8,y-4],[x-6,y-12],[x+4,y-13],[x+8,y-8],[x+6,y-3]],'#364748');
    gear(c,x,y-11,7,t*.004,'#988358');diamond(c,x,y-11,2,'#e7c586');
    line(c,x-6,y-3,x+6,y-3,'#927149');
  } else {
    c.fillStyle='#4f5650';c.fillRect(x-6,y-8,12,6);
    poly(c,[[x,y-25],[x+5,y-16],[x+3,y-9],[x,y-7],[x-4,y-12],[x-5,y-17]],'#35726c');
    poly(c,[[x,y-24],[x+4,y-16],[x,y-8],[x-1,y-16]],accent);
    line(c,x-6,y-7,x+6,y-7,'#b69b68');glow(c,x,y-16,9,'#7debc622');
  }
}
function warning(c,e,t) {
  const x=e.x,y=e.y,a=e.angle, pct=1-e.timer/e.tellLength;
  const ink=pct>.72?'#ffc7a5':'#ff8068';
  c.save(); c.globalAlpha=.55+pct*.4;
  if(e.attack==='beam') {
    c.setLineDash([3,2]);line(c,x,y,x+Math.cos(a)*220,y+Math.sin(a)*220,ink,1.5);c.setLineDash([]);
  } else if(WATER_SPREAD[e.attack]){
    const length=24+16*pct;
    c.setLineDash([2,3]);
    for(const offset of WATER_SPREAD[e.attack]){
      const dx=Math.cos(a+offset),dy=Math.sin(a+offset);
      line(c,x+dx*8,y+dy*8,x+dx*length,y+dy*length,ink,1);
    }
  } else if(e.attack==='trace') {
    oval(c,x,y-17,14+3*pct,14+3*pct,'#faa1ba',false,1.2);
  } else if(e.attack==='ring') {
    oval(c,x,y,16+13*pct,(16+13*pct)*.75,ink,false,1);
    for(let i=0;i<10;i++){let k=a+(i+.5)*TAU/10;line(c,x+Math.cos(k)*16,y+Math.sin(k)*16,x+Math.cos(k)*26,y+Math.sin(k)*26,ink,.9);}
  } else if (['rush','shot','fan'].includes(e.attack)) {
    const len=e.attack==='rush'?87:78;
    const angles=e.attack==='fan'?[a-.36,a,a+.36]:[a];
    for(const k of angles){
      c.setLineDash([3,3]);c.lineDashOffset=-t*.22;line(c,x,y,x+Math.cos(k)*len,y+Math.sin(k)*len,ink,.85);c.setLineDash([]);
    }
    if(e.attack==='rush'){
      c.translate(x,y);c.rotate(a);poly(c,[[0,-6],[len,-4],[len+5,0],[len,4],[0,6]],'#fa725226');
    }
  } else {
    const r=e.attack==='bite'?15:27;
    c.beginPath();c.moveTo(x,y);c.arc(x,y,r,a-.96,a+.96);c.closePath();c.fillStyle='#ff78552c';c.fill();
    c.strokeStyle=ink;c.lineWidth=.8;c.stroke();
  }
  c.restore();
}
function crescent(c,x,y,a,r,extent,width,color) {
  const points=[];
  for(let j=0;j<=12;j++){const k=a-extent+extent*2*j/12;points.push([x+Math.cos(k)*r,y+Math.sin(k)*r*.91]);}
  for(let j=12;j>=0;j--){const k=a-extent+extent*2*j/12,inner=r-Math.sin(Math.PI*j/12)*width;
    points.push([x+Math.cos(k)*inner,y+Math.sin(k)*inner*.91]);}
  poly(c,points,color);
}
function effects(c,f,reduced=false) {
  if(f.type==='attack'||(f.type==='hit'&&f.role))return drawAttack(c,f,reduced);
  const k=1-f.left/f.duration, x=f.x,y=f.y,echo=f.echo;
  const ink=echo?mint:gold,hi=echo?pale:light;
  c.save(); c.globalAlpha=clamp((1-k)*1.5,0,1);
  if(f.type==='crosscut'){
    const sweep=reduced ? .8 : 1-(1-k)**3,span=11+(CROSS_REACH-11)*sweep;
    oval(c,x,y,span,span*.56,'#9cebd478',false,.9);
    c.translate(x,y-5);c.rotate(f.angle);
    for(const side of [-1,1]){
      c.save();c.rotate(side*.62);
      poly(c,[[-span,-1],[-span*.18,-2.3],[span*.57,-2.5],[span+3,0],[span*.12,1.6],[-span*.72,1]],side<0?mint:gold);
      line(c,-span*.60,0,span*.86,-.5,side<0?pale:light,1);c.restore();
    }
    diamond(c,0,0,Math.max(1,5*(1-k)),light);
  }else if(f.type==='smith'){
    const r=f.radius*(reduced?.8:.2+.8*Math.min(1,3*k));
    oval(c,x,y,r,r*.64,'#ffab78',false,2);
    for(let i=0;i<7;i++){
      const a=i*TAU/7,u=a+.17;
      line(c,x+Math.cos(a)*r*.3,y+Math.sin(a)*r*.19,x+Math.cos(u)*r*.65,y+Math.sin(u)*r*.42,'#fa915c',1.6);
      line(c,x+Math.cos(u)*r*.65,y+Math.sin(u)*r*.42,x+Math.cos(a)*r,y+Math.sin(a)*r*.64,light,1);
    }
  }else if(f.type==='archer'){
    for(const offset of [-.17,0,.17]){
      const a=f.angle+offset,d=8+16*k;diamond(c,x+d*Math.cos(a),y-5+d*Math.sin(a),2.8*(1-k)+.4,'#d5dcff');
    }
  }else if(f.type==='tide'){
    c.translate(x,y-4);c.rotate(f.angle);const reach=f.radius*(reduced?.92:.35+.65*Math.min(1,k*3));
    for(const s of [-1,0,1]){
      c.beginPath();c.moveTo(3,s*6);c.bezierCurveTo(reach*.3,s*20,reach*.65,-s*4,reach,s*6);
      c.strokeStyle=s?'#73d8d8':'#d4fff0';c.lineWidth=s?1.6:2.4;c.stroke();
    }
  }else if(f.type==='conductor'){
    line(c,f.originX,f.originY-7,x,y-7,'#eace8890',1);
    const r=6+9*k;oval(c,x,y-4,r,r*.66,'#ffe1a8',false,1.25);
    oval(c,x+3,y-13-k*5,2.2,1.4,'#ffda89',true);line(c,x+5,y-13-k*5,x+5,y-19-k*5,light,1);
  }else if(f.type==='slash' || f.type==='enemySlash') {
    const enemy=f.type==='enemySlash',a=f.angle-.6+k*.9,r=(f.heavy?28:21)+k*5;
    crescent(c,x,y,a,r,1.06+k*.37,enemy?4:f.heavy?5:3.5,enemy?danger:ink);
    crescent(c,x,y,a+.08,r+1,1.03,.95,enemy?'#ffd8ae':hi);
  } else if (f.type==='hit' || f.type==='break' || f.type==='hurt') {
    const pop=f.type==='break',size=f.big?2:1;
    for(let i=0;i<(pop?11:6);i++) {
      const a=i*2.39996+(f.angle||f.variant||0), d=(2+k*(pop?19:10))*size*(.63+(i%3)*.19);
      const px=Math.round(x+Math.cos(a)*d),py=Math.round(y+Math.sin(a)*d - (pop?Math.sin(k*Math.PI)*3:0));
      c.fillStyle=i%3===0?hi:f.type==='hurt'?danger:echo?mint:i%2?'#e38551':'#e6ba83';
      c.fillRect(px,py,i%3===0?2:1,pop?2:1);
    }
    if(k<.32)diamond(c,x,y,(1-k/.32)*(pop?5:3),hi);
  } else if (f.type==='resonance') {
    const r=5+f.radius*(1-(1-k)**2);
    oval(c,x,y,r,r*.82,'#a6ffdf',false,1.8);
    oval(c,x,y,r*.92,r*.76,'#58bfa9',false,.9);
  } else if(f.type==='note') {
    oval(c,x,y-3,7+14*k,3+7*k,hi,false,1);
    for(const s of [-1,1])diamond(c,x+s*(5+5*k),y-22-7*k,1.6-k,hi);
  } else if(f.type==='ward') {
    oval(c,x,y,12+6*k,16+7*k,'#e6bcff',false,1.3);
  } else if (f.type==='dash') {
    oval(c,x,y,4+11*k,2+5*k,ink,false,1);
  } else {
    const r=f.radius || 12, clr=f.type==='heal'?mint:f.type==='alarm'?danger:ink;
    oval(c,x,y,4+r*k,(4+r*k)*(f.type==='pulse'?.9:.56),clr,false,1.4);
  }
  c.restore();
}

const bellInks=['#9de8da','#f7ce88','#d8b8fa'];
function melodyBell(c,bell,chord,t) {
  const {x,y,i}=bell,lit=chord.lit[i],age=t-chord.lastHeard[i],ink=bellInks[i];
  const strike=age>=0&&age<20?Math.sin(age*.6)*(1-age/20):0;
  oval(c,x,y,BELL_RADIUS,BELL_RADIUS,lit?'#84e4c519':'#12202e68',true);
  c.save();c.setLineDash([3,2]);oval(c,x,y,BELL_RADIUS,BELL_RADIUS,lit?'#e1fff1':ink,false,lit?1.4:.7);c.restore();
  oval(c,x,y,10,4,'#0c1624bb',true);
  for(const s of [-1,1]){
    line(c,x+s*9,y,x+s*9,y-16,'#6c695f',2);
    line(c,x+s*9,y-16,x+s*4,y-20,ink,.9);
  }
  line(c,x-5,y-20,x+5,y-20,'#ddc292',1.4);
  c.save();c.translate(x,y-19);c.rotate(strike*.27);
  if(lit)glow(c,0,9,18,'#acf9dd60');
  poly(c,[[-6,13],[-4,10],[-4,6],[-2,3],[0,2],[3,4],[4,7],[4,10],[6,13]],lit?'#ffe8b1':'#b49160');
  line(c,-5,12,5,12,'#f5deb1');diamond(c,0,14,1.7,ink);c.restore();
  c.save();c.textAlign='center';c.font='bold 7px monospace';c.fillStyle=lit?'#f8fff0':ink;c.fillText(['I','II','III'][i],x,y+12);c.restore();
}

function drawPendulum(c,b) {
  const p=b.pendulum;
  c.save();c.setLineDash([2,3]);c.beginPath();
  for(let j=0;j<=54;j++){const q=pendulumAt(215*(.25+j/108));if(j===0)c.moveTo(q.x,q.y);else c.lineTo(q.x,q.y);}
  c.strokeStyle='#eea9858c';c.lineWidth=.9;c.stroke();c.restore();
  line(c,224,43,p.x,p.y,'#231e2d',2.6);line(c,224,43,p.x,p.y,'#bd986f',.9);
  gear(c,224,43,5,.1,'#c79766');oval(c,p.x,p.y+2,8,3,'#110f1b88',true);
  const x=p.x,y=p.y;
  poly(c,[[x,y-12],[x+7,y-4],[x+7,y+2],[x,y+10],[x-7,y+2],[x-7,y-4]],'#ba7659');
  poly(c,[[x,y-10],[x+4,y-3],[x,y+6],[x-3,y-2]],'#f4bc81');diamond(c,x,y-1,2.5,'#ffe3b0');
}

function mirrorKeeper(c,e,t) {
  const x=Math.round(e.x),y=Math.round(e.y),b=Math.sin(t*.065)*1.5;
  const metal=e.hit?'#fff0cf':'#bfa8e7';
  oval(c,x,y+1,14,4,'#10102099',true);c.save();c.translate(x,y-16+b);
  glow(c,0,0,22,'#b681ef31');
  for(const s of [-1,1]){
    poly(c,[[s*5,-9],[s*12,-15],[s*18,-16],[s*14,-5],[s*20,3],[s*12,13],[s*8,8],[s*11,1]],'#58466e');
    line(c,s*8,-8,s*17,-15,metal,1.2);line(c,s*12,12,s*18,3,'#d18bad',1);
  }
  poly(c,[[0,-19],[9,-9],[8,4],[0,16],[-8,4],[-9,-9]],metal);
  poly(c,[[0,-16],[7,-8],[6,3],[0,11],[-6,3],[-7,-8]],'#383952');
  poly(c,[[-1,-14],[-5,-7],[-4,2],[0,8],[1,-2],[4,-7]],'#827caa');
  line(c,-5,-5,-1,-3,'#ffe8df',1.5);line(c,2,-3,5,-6,'#ffb1bf',1.5);diamond(c,0,14,3,'#f4b9d7');c.restore();
}

function mirrorTrail(c,trace,t) {
  const points=trace.frames;
  if(!points.length)return;
  const start=Math.max(0,trace.index-1), p=points[start],z=points[points.length-1];
  c.save();c.setLineDash([3,3]);c.lineDashOffset=-t*.16;c.strokeStyle='#ff9bb0';c.lineWidth=1.4;c.beginPath();c.moveTo(p.x,p.y);
  for(let i=start+1;i<points.length;i+=3)c.lineTo(points[i].x,points[i].y);
  c.lineTo(z.x,z.y);c.stroke();c.setLineDash([]);
  oval(c,p.x,p.y,8,5,'#ff9bb0',false,1);diamond(c,z.x,z.y,2.8,'#ffd0c0');c.restore();
}

export class Renderer {
  constructor(canvas) {
    this.canvas=canvas;canvas.width=W*2;canvas.height=H*2;
    this.c=canvas.getContext('2d',{alpha:false});
    this.room=new Image();this.room.src='./assets/arena.jpg';
    this.rooms=new Map([['tower',this.room]]);
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced=motion.matches;
    motion.addEventListener('change',e=>{this.reduced=e.matches;});
    this.scenery=null;this.floorKey=''; this.viewX=0;this.viewWidth=W;this.cameraRoom=null;
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(canvas);
    loadSprites();
  }
  resize() {
    const width=this.canvas.clientWidth,height=this.canvas.clientHeight;
    if(!width||!height)return;
    let visible=clamp(Math.round(H*width/height),1,W);
    if(W-visible<2)visible=W;
    if(visible===this.viewWidth)return;
    const room=this.cameraRoom;
    this.viewWidth=visible;this.canvas.width=visible*2;this.cameraRoom=null;
    if(room)this.draw(room);
  }
  pointToWorld(clientX,clientY) {
    const box=this.canvas.getBoundingClientRect();
    return {x:this.viewX+(clientX-box.left)/box.width*this.viewWidth,y:(clientY-box.top)/box.height*H};
  }
  edgeMarkers(b) {
    if(this.viewWidth===W)return;
    const c=this.c;
    for(const side of [-1,1]) {
      const edge=this.viewX+(side<0?0:this.viewWidth);
      const outside=e=>(e.x-edge)*side>2;
      if(b.chord&&!b.chord.solved)for(const bell of b.plan.bells) {
        if(!outside(bell))continue;
        const x=edge-side*10,y=bell.y-10;
        oval(c,x,y,7,7,'#121f2eeb',true);
        for(let i=0;i<=bell.i;i++)line(c,x-bell.i*1.5+i*3,y-2,x-bell.i*1.5+i*3,y+2,bellInks[bell.i]);
        poly(c,[[x+side*10,y],[x+side*6,y-3],[x+side*6,y+3]],bellInks[bell.i]);
      }
      const nearest=b.enemies.filter(e=>e.alive&&e.mode!=='portal'&&outside(e))
        .sort((a,z)=>Math.abs(a.x-edge)-Math.abs(z.x-edge))[0];
      if(!nearest)continue;
      const x=edge-side*4,y=clamp(nearest.y-7,24,H-12);
      poly(c,[[x,y],[x-side*4,y-3],[x-side*4,y+3]],danger);
    }
  }
  background(b) {
    const arena=b.plan.arena;
    const region=arena?'rooms/'+arena.image:b.chord?'music-hall':b.run.tower;
    if(!this.rooms.has(region)){const backdrop=new Image();backdrop.src='./assets/'+region+'.jpg';this.rooms.set(region,backdrop);}
    const roomImage=this.rooms.get(region);
    const c=this.c, key=[b.run.route,region,b.run.seed,b.run.floor,roomImage.naturalWidth].join('-');
    if(key!==this.floorKey){
      this.floorKey=key;
      const layer=document.createElement('canvas');layer.width=W*2;layer.height=H*2;
      const p=layer.getContext('2d');p.scale(2,2);
      p.fillStyle='#243535';p.fillRect(0,0,W,H);
      if(roomImage.naturalWidth)p.drawImage(roomImage,0,0,W,H);
      else {
        for(let y=0;y<H;y+=13)for(let x=-16;x<W;x+=32){p.strokeStyle='#354443';p.strokeRect(x+((y/13)%2)*16,y,31,12);}
        oval(p,W/2,H/2,53,53,'#68664b');
      }
      if(!arena&&(b.run.floor||b.run.tower!=='tower')){
        p.save();p.globalCompositeOperation='color';p.globalAlpha=b.chord ? .50 : region==='tower' ? .34 : .09;
        p.fillStyle=b.room.tint;p.fillRect(0,0,W,H);p.restore();
      }
      this.scenery=layer;
    }
    c.drawImage(this.scenery,0,0,W,H);
  }
  draw(b) {
    const c=this.c,t=b.age,rew=b.phase==='rewind',k=rew?b.rewindClock/REWIND_TICKS:0;
    const replayTick=rew?Math.max(0,b.age-1-Math.round(k*k*Math.min(b.age-1,110))):Math.max(0,b.age-1);
    const player=rew?(b.tape.at(replayTick)||b.player):b.player;
    const targetX=clamp(player.x-this.viewWidth/2,0,W-this.viewWidth);
    if(this.cameraRoom!==b || t===0 || this.reduced)this.viewX=targetX;
    else this.viewX+=(targetX-this.viewX)*.19;
    this.cameraRoom=b;
    c.setTransform(2,0,0,2,0,0);c.imageSmoothingEnabled=false;c.globalAlpha=1;
    c.translate(-Math.round(this.viewX*2)/2,0);
    c.save();
    if(!this.reduced && b.shake>.2 && !rew)c.translate(Math.round(Math.sin(t*19)*b.shake*.6),Math.round(Math.cos(t*12)*b.shake*.4));
    this.background(b);
    drawMechanisms(c,b);
    const partner=rew?null:nearbyPartner(b);
    if(partner){
      const q=partner.pose,a=Math.atan2(player.y-q.y,player.x-q.x);
      c.save();c.translate(q.x,q.y);c.scale(1,.61);
      for(const side of [-1,1]){c.beginPath();c.arc(0,0,13,a+(side<0?-.57:Math.PI-.57),a+(side<0?.57:Math.PI+.57));c.strokeStyle=side<0?gold:mint;c.lineWidth=1.7;c.stroke();}
      c.restore();
    }
    const accent=b.room.accent;
    if(!this.reduced){
      c.save();c.globalAlpha=.20;
      const hand=t*.003-.5;line(c,224,126,224+Math.cos(hand)*39,126+Math.sin(hand)*39,accent,.65);c.restore();
      for(let i=0;i<17;i++){
        const u=Math.floor((i*93+Math.sin(t*.013+i*1.71)*4+15)%W),v=Math.floor(36+((i*39+190-t*.11)%188+188)%188);
        c.globalAlpha=.17+.18*(1+Math.sin(i*7+t*.05));c.fillStyle=i%3?accent:mint;c.fillRect(u,v,1,1);
      } c.globalAlpha=1;
    }
    for (const [index,plate] of b.plan.plates.entries()) {
      const {x,y}=plate, lit=b.resonance.lit[index], used=b.resonance.used;
      const color=used?'#53645a':lit?'#c1ffe1':'#6ca99b';
      oval(c,x,y,12,6,used?'#20312ddb':lit?'#27775ee8':'#102a29c9',true);
      oval(c,x,y,12,6,color,false,1);oval(c,x,y,8.5,4.2,color,false,.6);
      if(lit&&!used)glow(c,x,y,18,'#80f8bf45');
      for(let j=0;j<=index;j++)line(c,x+j*3-index*1.5,y-2,x+j*3-index*1.5,y+2,color,1);
      for(const side of [-1,1])diamond(c,x+side*12,y,1.6,color);
    }
    if(b.resonance.charge>0&&!b.resonance.used){
      const [a,z]=b.plan.plates;line(c,a.x,a.y,z.x,z.y,'#abf3d07d',1);
    }
    if(b.chord) {
      if(b.chord.lit.some(Boolean)) {
        for(const bell of b.plan.bells)if(b.chord.lit[bell.i])line(c,bell.x,bell.y,224,142,'#b1efd67a',1);
      }
      for(const bell of b.plan.bells)melodyBell(c,bell,b.chord,t);
      if(b.pendulum)drawPendulum(c,b);
      if(b.trace)mirrorTrail(c,b.trace,t);
    }
    for(const f of b.effects)if(f.type==='clock')drawClock(c,f,b.enemies,this.reduced);
    for(const e of b.enemies) {
      if(!e.alive || t<e.at)continue;
      if(e.mode==='portal'){
        const p=clamp((t-e.at)/35,0,1);
        oval(c,e.x,e.y,4+8*p,2+4*p,'#dd8268',false,1.2);
        oval(c,e.x,e.y,14-6*p,7-3*p,'#f7be856b');diamond(c,e.x,e.y-5,1+2*p,danger);
      }else if(e.mode==='tell')warning(c,e,t);
    }
    const stack=b.plan.props.map(o=>({y:o.y+1,draw:()=>prop(c,o,t,accent)}));
    for(const e of b.enemies)if(e.alive && e.mode!=='portal')stack.push({y:e.y,draw:()=>creature(c,e,t,b.run,this.reduced)});
    if(b.room.boss && !b.chord.solved) {
      const e=b.enemies[0];
      if(e.mode!=='portal')stack.push({y:e.y+.01,draw:()=>{
        c.save();c.setLineDash([5,2]);oval(c,e.x,e.y-15,20,23,'#d4b5fc',false,1);c.restore();
      }});
    }
    const shade=b.trace?.pose;
    for(const g of b.echoes)if(g.shade&&!g.erased)stack.push({y:g.shade.y,draw:()=>{const p=g.shade;c.drawImage(sprites.shade,p.x-8,p.y-21);oval(c,p.x,p.y,8,3,'#ff91ab');}});
    if(shade)stack.push({y:shade.y,draw:()=>{
      c.save();c.translate(Math.round(shade.x),Math.round(shade.y));c.scale(Math.cos(shade.angle)<0?-1:1,1);
      oval(c,0,1,8,3,'#ff90a3');glow(c,0,-8,13,'#ef5d8555');c.drawImage(sprites.shade,-8,-21);c.restore();
    }});
    for(const g of b.echoes){
      if(g.build){
        if(g.pose)stack.push({y:g.pose.y-.25,draw:()=>fighter(c,g.pose,t,true,.92,g.pose.inv,this.reduced)});
        continue;
      }
      const p=rew?g.tape.at(replayTick):g.pose;
      if(p)stack.push({y:p.y-.25,draw:()=>{
        if(!this.reduced)for(const delta of [8,4]){const prev=g.tape.at(replayTick-delta);if(prev&&Math.hypot(p.x-prev.x,p.y-prev.y)>2)fighter(c,prev,replayTick-delta,true,.10);}
        fighter(c,p,replayTick,true,.82);
      }});
      else if(replayTick>=g.tape.length && replayTick<g.tape.length+20) {
        const last=g.tape.at(g.tape.length-1);
        if(last)stack.push({y:last.y,draw:()=>fighter(c,last,t,true,.65*(1-(replayTick-g.tape.length)/20))});
      }
    }
    stack.push({y:player.y+.1,draw:()=>fighter(c,player,replayTick,rew && k>.48,1,rew?0:b.player.inv,this.reduced)});
    stack.sort((a,d)=>a.y-d.y); for(const s of stack)s.draw();
    for(const w of b.waves) {
      if(w.role){drawWave(c,w,this.reduced);continue;}
      const col=w.tint||(w.echo?mint:gold);
      const a=w.angle, x=w.x,y=w.y-5;
      if(w.tint){
        c.save();c.translate(x,y);c.rotate(a);
        line(c,-10,0,1,0,col,1.5);poly(c,[[5,0],[-2,-2],[-.5,0],[-2,2]],pale);c.restore();continue;
      }
      line(c,x-Math.cos(a)*7,y-Math.sin(a)*7,x,y,w.echo?'#6cebc580':'#ffcc8280',1.7);
      crescent(c,x-Math.cos(a)*4,y-Math.sin(a)*4,a,w.heavy?8:5.5,1.22,2.2,col);
    }
    for(const q of b.bolts){
      const x=q.x,y=q.y-4;
      line(c,x-Math.cos(q.angle)*6,y-Math.sin(q.angle)*6,x,y,'#e7554866',2.4);
      diamond(c,x,y,q.size+1,danger);diamond(c,x,y,q.size*.5,'#fff2b3');
    }
    for(const f of b.effects)if(f.type!=='clock')effects(c,f,this.reduced);
    c.restore();
    if(!rew)this.edgeMarkers(b);
    if(b.hitFlash>0 && !rew){c.fillStyle='rgba(173,53,45,'+(b.hitFlash/13*(this.reduced?.08:.16))+')';c.fillRect(0,0,W,H);}
    if(rew) this.reverse(b,player,k);
  }
  drawMemory(canvas,b,tick,view){
    const c=canvas.getContext('2d',{alpha:false}),p=b.tape.at(tick);
    const frame=b.moments.findLast(s=>s.tick<=tick)||b.moments[0];
    c.setTransform(1,0,0,1,0,0);c.fillStyle='#101b1c';c.fillRect(0,0,canvas.width,canvas.height);
    if(!p||!frame)return;
    const scale=canvas.width/view.w;
    c.save();c.scale(scale,scale);c.translate(-view.left,-view.top);c.imageSmoothingEnabled=false;
    if(this.scenery)c.drawImage(this.scenery,0,0,W,H);
    c.fillStyle='#09212477';c.fillRect(0,0,W,H);
    for(const e of frame.enemies)if(e.mode==='tell')warning(c,e,tick);
    const trail=Math.max(0,tick-55);c.beginPath();
    for(let i=trail;i<=tick;i+=2){const q=b.tape.at(i);if(i===trail)c.moveTo(q.x,q.y);else c.lineTo(q.x,q.y);}
    c.lineTo(p.x,p.y);c.strokeStyle='#ffd084ae';c.lineWidth=1;c.stroke();
    const stack=b.plan.props.map(o=>({y:o.y+1,draw:()=>prop(c,o,tick,b.room.accent)}));
    for(const e of frame.enemies)stack.push({y:e.y,draw:()=>creature(c,e,tick,b.run,this.reduced)});
    for(const g of frame.echoes)stack.push({y:g.y-.2,draw:()=>{
      if(g.stolen)c.drawImage(sprites.shade,g.x-8,g.y-21);else fighter(c,g,tick,true,.78);
    }});
    stack.push({y:p.y+.1,draw:()=>fighter(c,p,tick,false,1)});
    stack.sort((a,z)=>a.y-z.y);for(const item of stack)item.draw();
    for(const bolt of frame.bolts){line(c,bolt.x-Math.cos(bolt.angle)*5,bolt.y-4-Math.sin(bolt.angle)*5,bolt.x,bolt.y-4,danger,1.3);diamond(c,bolt.x,bolt.y-4,bolt.size,danger);}
    for(let i=Math.max(0,tick-7);i<=tick;i++){
      const q=b.tape.at(i);if(q.flags&FRAME.swing)effects(c,{type:'slash',x:q.x,y:q.y-5,angle:q.angle,heavy:!!(q.flags&FRAME.heavy),duration:9,left:9-(tick-i)},true);
    }
    if(tick>=b.tape.length-3){
      const source=b.finalHit;
      if(source){c.setLineDash([3,3]);line(c,source.x,source.y-5,p.x,p.y-5,'#ffab8ec9',1);c.setLineDash([]);}
      for(const side of [-1,1]){line(c,p.x+side*8,p.y-6,p.x+side*13,p.y-6,light,1);line(c,p.x,p.y-6+side*8,p.x,p.y-6+side*12,danger,1);}
      oval(c,p.x,p.y-6,8,8,'#ffa68a',false,1);
    }
    c.restore();
  }
  reverse(b,p,k) {
    const c=this.c,ease=Math.sin(Math.PI*k);
    c.fillStyle='rgba(4,34,37,'+(.17+.30*ease)+')';c.fillRect(0,0,W,H);
    if(this.reduced) return;
    c.save();c.globalAlpha=.55*ease;
    for(let i=0;i<3;i++){const r=(1-k)*W*.66+i*12;oval(c,p.x,p.y-6,r,r*.68,mint,false,.8);}
    for(let j=1;j<=7;j++){
      const pose=b.tape.at(Math.max(0,b.age-1-Math.round(k*k*Math.min(110,b.age-1))-j*4));
      if(pose)fighter(c,pose,b.age-j,true,.22);
    }
    for(let i=0;i<8;i++){const y=(i*37+Math.floor(k*200))%H;c.fillStyle='#7ef1d539';c.fillRect(0,y,W,1);}
    c.restore();
  }
}
