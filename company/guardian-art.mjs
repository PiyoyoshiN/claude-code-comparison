import {H,W,TAU} from '../content/math.mjs';
import {BEAM_WIDTH,RING_WIDTH,WAVE_WIDTH,LOCK_TELL,LOCK_TIME} from './guardians.mjs';

// ParticleFX Studio sheets at 96px per frame. The floor marks remain playable
// even while the supplemental light/spray layer is still downloading.
const sheets=new Map();
export function prepareGuardianArt(tower){
  if(!['forge','sky','tide'].includes(tower))return;
  const old=sheets.get(tower);
  if(old&&(!old.complete||old.naturalWidth))return;
  const bitmap=new Image();
  bitmap.src=new URL('../assets/company/impact-'+tower+'.png',import.meta.url);
  sheets.set(tower,bitmap);
}
function particles(c,tower,frame,x,y,size,alpha=1){
  const img=sheets.get(tower);
  if(!img?.naturalWidth)return;
  const columns=img.naturalWidth/96,i=Math.floor(frame);
  c.save();c.globalCompositeOperation='lighter';c.globalAlpha*=alpha;
  c.imageSmoothingEnabled=true;
  c.drawImage(img,i%columns*96,Math.floor(i/columns)*96,96,96,x-size/2,y-size/2,size,size);
  c.restore();
}
function line(c,x,y,u,v,color,width=1){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);
  c.lineWidth=width;c.strokeStyle=color;c.stroke();
}
function circle(c,r,color,width=1,start=0,end=TAU){
  c.beginPath();c.arc(0,0,r,start,end);
  if(width){c.lineWidth=width;c.strokeStyle=color;c.stroke();}
  else{c.fillStyle=color;c.fill();}
}
function star(c,x,y,r,color){
  c.beginPath();
  for(let j=0;j<8;j++){
    const a=j*TAU/8,s=j%2?r*.24:r;
    c.lineTo(x+s*Math.cos(a),y+s*Math.sin(a));
  }
  c.closePath();c.fillStyle=color;c.fill();
}
function teeth(c,r,n){
  c.beginPath();
  for(let i=0;i<n;i++){
    for(const [da,scale] of [[-.44,.8],[-.26,.81],[-.19,1],[.19,1],[.26,.81],[.44,.8]]){
      const a=(i+da)*TAU/n;
      c.lineTo(Math.cos(a)*r*scale,Math.sin(a)*r*scale);
    }
  }
  c.closePath();
}
function wheel(c,r,rotation){
  const big=r>12;
  c.save();c.rotate(rotation);
  const metal=c.createLinearGradient(-r,-r,r,r);
  for(const [stop,col] of [[0,'#ffeb9e'],[.32,'#b75324'],[.56,'#ffce71'],[.75,'#9f3823'],[1,'#ff8243']])metal.addColorStop(stop,col);
  teeth(c,r,big?14:8);
  c.strokeStyle='#381516';c.lineWidth=big?4:2.2;c.stroke();
  c.fillStyle=metal;c.fill();c.strokeStyle='#ffdc8c';c.lineWidth=big?1.2:.65;c.stroke();
  circle(c,r*.68,'#55271c',0);circle(c,r*.62,'#211a21',0);
  if(big){
    for(let i=0;i<7;i++){
      c.rotate(TAU/7);line(c,0,0,r*.65,0,'#b66e38',r*.13);
      line(c,0,-1.5,r*.65,-1.5,'#ffdf8b',1.4);
      c.fillStyle='#fff4c1';c.fillRect(r*.73-1,-1,2,2);
    }
    circle(c,r*.59,'#ff9946',1.5);
  }
  circle(c,r*.31,'#78311d',0);circle(c,r*.28,'#ffc772',big?2:1);
  circle(c,r*.15,'#fff1b3',0);c.restore();
}
export function drawGearBolt(c,q,t,reduced){
  c.save();c.translate(q.x,q.y);
  const dx=Math.cos(q.angle),dy=Math.sin(q.angle);
  line(c,-dx*15,-dy*15,0,0,'#ff531675',5);
  line(c,-dx*12,-dy*12,0,0,'#ffce5e',1);
  wheel(c,q.size,reduced?0:t*.22);c.restore();
}
function drop(c,m,progress,t,reduced){
  c.save();c.translate(m.x,m.y);
  const r=m.radius;
  circle(c,r,'#f120254d',0);circle(c,r,'#471617',4);circle(c,r,'#ff5044',2);
  circle(c,r*progress,'#ffbd71',1.3);
  circle(c,5,'#fff6bb',1);
  for(let j=0;j<12;j++){
    c.rotate(TAU/12);line(c,r-6,0,r+2,0,j%3?'#ff7966':'#fff2af',j%3?1:2);
  }
  c.restore();
  if(progress<.45)return;
  const y=m.y-(reduced?8:155*(1-((progress-.45)/.55)**2));
  c.save();c.translate(m.x,y);c.globalAlpha=.82;
  if(!reduced)for(let i=-2;i<=2;i++)line(c,i*14,0,i*14,-26-11*Math.abs(i),'#ffae4359',2);
  wheel(c,r,reduced?0:t*.115);c.restore();
}
function orbit(c,r,t,progress,reduced,impact=false){
  const inner=r-RING_WIDTH,outer=r+RING_WIDTH;
  circle(c,r,impact?'#e8e8ffb3':'#966cff55',2*RING_WIDTH);
  for(const edge of [inner,outer]){
    circle(c,edge,'#291744',3);circle(c,edge,'#d3baff',1.3);
  }
  circle(c,r,'#ffe6ac',impact?3:1,-TAU*.25,TAU*(progress-.25));
  c.save();c.rotate(reduced?0:t*.025);
  const n=r>80?16:8;
  for(let i=0;i<n;i++){
    c.rotate(TAU/n);
    star(c,r,0,i%2?2.5:5,impact?'#fff7bc':'#fffaff');
    line(c,inner-2,0,inner+2,0,'#b5e5ff');
  }
  c.restore();
}
function ray(c,m,k,hit=false){
  c.save();c.translate(m.x,m.y);c.rotate(Math.atan2(m.dy,m.dx));
  const d=W+H;
  if(hit){
    line(c,0,0,d,0,'#8661ee66',27);
    line(c,0,0,d,0,'#79dbff',2*BEAM_WIDTH);
    line(c,0,0,d,0,'#f6fdff',8);
    for(const s of [-1,1]){
      for(let j=1;j<=13;j++){
        const x=j*32-14+k*50,y=s*(9+Math.sin(j*33)*3+9*k);
        line(c,x,y,x+10,y,'#d1faff',.7);star(c,x,y,2+(j%3),'#fffadb');
      }
    }
    star(c,0,0,21,'#ffedac');
  }else{
    line(c,0,0,d,0,'#9063eb55',2*BEAM_WIDTH);
    for(const s of [-1,1]){
      const y=BEAM_WIDTH*s;
      line(c,0,y,d,y,'#23123b',2.6);line(c,0,y,d,y,'#bfacff');
    }
    line(c,0,0,d,0,'#fff4b9',.6+1.5*k);
    for(let j=0;j<11;j++)star(c,20+j*42,0,2.4,'#fff5db');
    circle(c,14-7*k,'#c7c6ff',1.2);star(c,0,0,4+8*k,'#ffffd6');
  }
  c.restore();
}
function wave(c,y,t,reduced){
  const r=WAVE_WIDTH;
  const wash=c.createLinearGradient(0,y-33,0,y+r);
  wash.addColorStop(0,'#0d739900');wash.addColorStop(.6,'#1ea3d475');wash.addColorStop(1,'#76f8ecc9');
  c.fillStyle=wash;c.fillRect(0,y-33,W,33+r);
  for(let j=0;j<3;j++){
    c.beginPath();
    for(let x=0;x<=W;x+=2){
      const v=y+j*4-5+Math.sin(x*.12+j+t*.1)*2+Math.cos(x*.24-t*.13)*1.2;
      c.lineTo(x,v);
    }
    c.lineWidth=j===2?2:1.2;c.strokeStyle=['#2275b4','#54eeff','#ecfffd'][j];c.stroke();
  }
  line(c,0,y+r,W,y+r,'#88fff7',1.2);
  if(reduced)return;
  for(let i=0;i<16;i++){
    const x=10+i*29+8*Math.sin(i*6.72+t*.04);
    const size=35+15*Math.cos(i*12.9)+10*Math.sin(i*7.1+t*.09);
    const frame=(Math.floor(t/3)+i*5)%15;
    particles(c,'tide',frame,x,y-size*.2,size,.56);
  }
  for(let i=0;i<54;i++){
    const x=(i*166.15+t*.22)%W,age=(i*7+t)%21;
    c.fillStyle=i%3?'#e5fffec2':'#88e6ffc7';
    c.fillRect(x,y-2-Math.sin(age/21*Math.PI)*(4+i%17),1+i%3,1);
  }
}
function timeMark(c,b,e,reduced){
  const p=b.player,locked=p.stillTicks>0;
  if(!locked&&!e.clockTell)return;
  const k=locked?p.stillTicks/LOCK_TIME:e.clockTell/LOCK_TELL;
  const r=locked?20:18+21*k;
  c.save();c.translate(p.x,p.y-11);
  if(locked){
    c.save();c.scale(.68,1.09);c.rotate(TAU/8);c.fillStyle='#9ae5ff45';
    c.fillRect(-14,-14,28,28);c.lineWidth=1.3;c.strokeStyle='#c6f6ff';c.strokeRect(-14,-14,28,28);c.restore();
  }
  circle(c,r,'#092c4d',3);circle(c,r,'#bff3ff',.8);
  circle(c,r,locked?'#61e9ff':'#ffd798',2.4,-TAU/4,TAU*(k-.25));
  for(let i=0;i<12;i++){
    c.rotate(TAU/12);line(c,r-1,0,r-(i%3?3:6),0,'#effffc',i%3?.9:1.8);
  }
  if(!locked){
    const a=reduced?-TAU/4:TAU*(.75-k);
    line(c,0,0,0,-r*.5,'#fff3bd',1.4);
    line(c,0,0,Math.cos(a)*r,Math.sin(a)*r,'#fff7d4',1.4);
  }else for(let i=0;i<3;i++)star(c,Math.sin(i*4)*13,-13+i*10,3,'#ffffff');
  c.restore();
}
export function guardianFloor(c,b,reduced){
  const e=b.guardian,m=e?.technique;
  if(!e?.alive||!m)return;
  const k=1-e.timer/e.tellLength,t=reduced?0:b.age;
  c.save();
  if(e.attack==='orbits'){
    c.translate(m.x,m.y);
    if(!reduced)particles(c,'sky',Math.min(13,(m.index+k)*5),0,0,Math.max(88,m.radius*2.25),.86);
    orbit(c,m.radius,t,k,reduced);
  }else if(e.attack==='gaze')ray(c,m,k);
  else if(e.attack==='surf'){
    if(e.mode==='tell'){
      line(c,0,54,W,54,'#5be8ef',2);
      for(let x=8;x<W;x+=24){
        const y=56+k*10;
        line(c,x-4,y-4,x,y,'#c6ffff');line(c,x+4,y-4,x,y,'#c6ffff');
      }
    }
    for(const row of m.rows)wave(c,row.y,t,reduced);
  }
  c.restore();
}
export function guardianFront(c,b,reduced){
  const e=b.guardian,m=e?.technique;
  if(!e)return;
  if(e.alive&&m){
    const k=1-e.timer/e.tellLength;
    if(e.attack==='drop')drop(c,m,k,b.age,reduced);
    if(e.attack==='gears'){
      c.save();c.translate(e.x,e.y-27);
      for(let i=m.count;i<8;i++){
        const a=i*TAU/8+(reduced?0:b.age*.043);
        c.save();c.translate(27*Math.cos(a),21*Math.sin(a));
        wheel(c,4.8,a);c.restore();
      }
      c.restore();
    }
    if(e.attack==='gaze'){
      c.save();c.translate(m.x,m.y);circle(c,5,'#442052',0);
      circle(c,4,'#b9faff',1.2);star(c,0,0,3+4*k,'#fff7cd');c.restore();
    }
  }
  for(const f of b.effects){
    if(f.type!=='guardianImpact')continue;
    const k=1-f.left/f.duration;
    c.save();c.globalAlpha=1-k;
    if(f.attack==='gaze')ray(c,f,k,true);
    else{
      c.translate(f.x,f.y);
      if(f.attack==='drop'){
        if(k<.4)wheel(c,f.radius,0);
        circle(c,f.radius+12*k,'#ffa13d',3);
        if(!reduced)particles(c,'forge',k*9,0,-16,139);
      }else{
        orbit(c,f.radius,b.age,1,reduced,true);
        if(!reduced)particles(c,'sky',12+k*4,0,0,Math.max(80,f.radius*2));
      }
    }
    c.restore();
  }
  if(e.alive)timeMark(c,b,e,reduced);
}
