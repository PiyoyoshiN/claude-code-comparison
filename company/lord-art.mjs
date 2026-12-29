import {W,H,TAU,clamp} from '../content/math.mjs';
import {ERASE,RECLAIM_WINDOW,RELEASE,SHATTER,inDanger,suspended} from './lord.mjs';
import {prepareStrikeArt,drawStrike} from './lord-strikes.mjs';
import {roleArt} from './roles.mjs';
import {drawOrrery} from './epilogue.mjs';

let atlas,eclipse,hourglass;
const portraits=new Map();
export function prepareLordArt(battle){
  prepareStrikeArt();
  for(const {actor} of battle.echoes){
    if(portraits.has(actor.role))continue;
    const portrait=new Image();portrait.src=roleArt(actor.role);
    portraits.set(actor.role,portrait);
  }
  if(atlas&&(!atlas.complete||atlas.naturalWidth))return atlas;
  atlas=new Image();eclipse=new Image();hourglass=new Image();
  hourglass.src=new URL('../assets/company/stolen-time.png',import.meta.url);
  atlas.src=new URL('../assets/company/lord.webp',import.meta.url);
  eclipse.src=new URL('../assets/company/eclipse.webp',import.meta.url);
  return atlas;
}

function line(c,x,y,u,v,ink,width=1){
  c.strokeStyle=ink;c.lineWidth=width;
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
function arc(c,r,ink,width=1,sweep=TAU){
  c.strokeStyle=ink;c.lineWidth=width;
  c.beginPath();c.arc(0,0,r,-TAU/4,sweep-TAU/4);c.stroke();
}
function light(c,r,ink){
  const glow=c.createRadialGradient(0,0,0,0,0,r);
  glow.addColorStop(0,ink);glow.addColorStop(1,'transparent');
  c.fillStyle=glow;c.fillRect(-r,-r,r*2,r*2);
}
function star(c,x,y,r,ink){
  c.fillStyle=ink;c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r*.25,y-r*.18);
  c.lineTo(x+r*.8,y);c.lineTo(x+r*.25,y+r*.18);c.lineTo(x,y+r);
  c.lineTo(x-r*.25,y+r*.18);c.lineTo(x-r*.8,y);c.lineTo(x-r*.25,y-r*.18);c.fill();
}
function dial(c,r,rotation,ink,count=60){
  c.save();c.rotate(rotation);
  arc(c,r,ink,.5);
  for(let i=0;i<count;i++){
    const large=i%(count/12)===0;
    line(c,0,-r,0,-r+(large?4:1.5),ink,large?1.16:.55);
    c.rotate(TAU/count);
  }
  c.restore();
}
function sprite(c,form,pose,size){
  const cell=384;
  c.imageSmoothingEnabled=true;
  c.drawImage(atlas,pose*cell,(form-1)*cell,cell,cell,-size/2,-size/2,size,size);
}

function paintMark(c,m,progress,urgent,impact,reverse=false){
  const hot=impact||urgent;
  const edge=impact?'#fffbd8':urgent?'#ffde8c':'#ff7e67';
  const inside=impact?'#ffbd6a99':urgent?'#ff52265e':'#f9234242';
  c.save();c.translate(m.x,m.y);
  c.fillStyle=inside;
  if(m.kind==='lane'){
    c.rotate(m.a);
    c.fillRect(-500,-m.half,1000,m.half*2);
    for(const side of [-1,1]){
      const y=side*m.half;
      line(c,-500,y,500,y,edge,hot?1.1:.7);
      line(c,-500,y*(1-progress),500,y*(1-progress),'#ff97769e',.6);
    }
    line(c,-500,0,500,0,impact?'#fffad9':'#ffc98699',impact?3:.6);
    for(let x=-440;x<=440;x+=22)star(c,x,0,x%66?1.5:3,edge);
  }else if(m.kind==='sector'){
    c.rotate(m.a);
    c.beginPath();c.moveTo(0,0);c.arc(0,0,500,-m.half,m.half);c.closePath();c.fill();
    for(const a of [-m.half,m.half]){
      line(c,0,0,500*Math.cos(a),500*Math.sin(a),edge,hot?1.2:.7);
    }
    for(let i=1;i<=12;i++){
      const r=i*30;
      c.beginPath();c.arc(0,0,r,-m.half*.76,m.half*.76);
      c.strokeStyle=impact?'#fff3ae':'#ffac746b';c.lineWidth=.7;c.stroke();
      star(c,r,0,i%2?1.8:3,edge);
    }
    line(c,0,0,500,0,edge,impact?2.6:.6);
  }else{
    c.beginPath();c.arc(0,0,m.outer,0,TAU);
    if(m.inner){c.moveTo(m.inner,0);c.arc(0,0,m.inner,0,TAU,true);}
    c.fill();
    dial(c,m.outer,0,edge,m.outer>36?60:24);
    arc(c,m.outer-2.4,'#3d1018',1.6);
    arc(c,m.outer-2.4,'#fff5c2',1.5,TAU*progress);
    if(m.inner){
      arc(c,m.inner,edge,1.2);
      arc(c,m.outer-progress*(m.outer-m.inner),'#ffd19a9c',.75);
    }else{
      const a=(reverse?-progress:progress)*TAU-TAU/4;
      line(c,0,0,Math.cos(a)*m.outer*.78,Math.sin(a)*m.outer*.78,edge,1.3);
      line(c,0,0,0,-m.outer*.57,edge,1);
      star(c,0,0,4,'#ffedba');
    }
  }
  c.restore();
}

function chain(c,x,y,u,v){
  const length=Math.hypot(u-x,v-y);
  c.save();c.translate(x,y);c.rotate(Math.atan2(v-y,u-x));
  for(let i=0;i<length;i+=6){
    c.beginPath();c.ellipse(i,0,3.8,1.75,0,0,TAU);
    c.strokeStyle='#270c0e';c.lineWidth=2;c.stroke();
    c.strokeStyle='#e2ac6c';c.lineWidth=.75;c.stroke();
    line(c,i+1,0,i+5,0,'#fff0bc',1);
  }
  c.restore();
}

export function drawLordFloor(c,b,reduced){
  const e=b.lord;
  c.save();
  if(e.form===2&&eclipse?.naturalWidth){
    c.imageSmoothingEnabled=true;c.drawImage(eclipse,0,0,W,H);
  }
  if(!suspended(e)){
    const {left,top,right,bottom}=b.plan.arena;
    c.beginPath();c.rect(left,top,right-left,bottom-top);c.clip();
    if(e.mode==='tell'){
      const progress=1-e.timer/e.tellLength;
      c.fillStyle='#0807183d';c.fillRect(0,0,W,H);
      if(e.attack==='reprise'){
        const m=e.cast.origin;
        chain(c,e.x,e.y,m.x,m.y);
        for(let i=e.step+1;i<e.beats.length;i++){
          const next=e.beats[i].origin;
          c.save();c.translate(next.x,next.y);dial(c,9,0,'#e8c696',12);c.restore();
        }
      }
      for(const m of e.cast.marks)paintMark(c,m,progress,e.timer<=RECLAIM_WINDOW,false,e.attack==='reprise');
    }
    if(e.impact){
      const fade=1-(b.age-e.impact.at)/12;
      if(fade>0){
        c.globalAlpha=fade*(reduced?.42:1);
        for(const m of e.impact.marks)paintMark(c,m,1,true,true);
        drawStrike(c,e.impact,b.age-e.impact.at,reduced);
      }
    }
  }
  c.restore();
}

export function drawLord(c,e,t,reduced){
  if(suspended(e))return true;
  if(!atlas?.naturalWidth)return false;
  const second=e.form===2,casting=e.mode==='tell',striking=e.impact&&t-e.impact.at<12;
  const size=second?99:83;
  const beat=reduced?0:Math.sin(t*.082);
  const progress=casting?1-e.timer/e.tellLength:0;
  c.save();c.translate(e.x,e.y);
  c.fillStyle='#100514ca';c.beginPath();c.ellipse(0,1,e.r+3,5.2,0,0,TAU);c.fill();
  c.save();c.scale(1,.34);
  arc(c,e.r+1,second?'#ffaf6f':'#fec481a6',1.4);c.restore();
  c.translate(0,-size*.36+beat*2);
  light(c,size*.65,second?'#8063ffce':'#ffd4718a');
  if(second&&e.attack==='reprise'&&casting){
    for(const side of [-1,1]){
      chain(c,side*22,0,side*W,-160);
      chain(c,side*22,0,side*W,160);
    }
  }
  if(casting){
    dial(c,size*.48,reduced?0:-progress*TAU/6,'#eca454bb');
    arc(c,size*.5,e.timer<=RECLAIM_WINDOW?'#fff5ba':'#ff8c57',1.4,TAU*progress);
  }
  const pose=striking?2:casting?1:0;
  if(e.hit>4&&!reduced)c.filter='brightness(1.15)';
  sprite(c,e.form,pose,size);
  c.filter='none';
  if(second||casting){
    c.translate(0,size*(second?.12:-.17));
    c.globalCompositeOperation='lighter';
    light(c,6+progress*18,second?'#805bef94':'#ffb32276');
    if(striking||casting&&e.timer<=RECLAIM_WINDOW)star(c,0,0,5,'#ffde90');
  }
  c.restore();return true;
}

function silence(c,b,width,reduced){
  const age=ERASE-b.lord.timer;
  const pull=clamp((age-32)/104,0,1),burst=clamp((age-136)/22,0,1);
  const r=Math.min(82,width*.38);
  c.save();c.fillStyle='#0d0623ee';c.fillRect(0,0,width,H);
  c.translate(width/2,114);
  light(c,143,'#55388e');dial(c,r+5,reduced?0:-pull*TAU/3,'#ffdfa2');
  if(atlas?.naturalWidth){
    c.save();c.globalAlpha=.55;
    sprite(c,2,pull<1?1:2,140);c.restore();
  }
  const captured=b.echoes.filter(g=>g.erased);
  for(const [i,g] of captured.entries()){
    const a=i*TAU/captured.length-TAU/4+(reduced?0:pull*1.5);
    const t=clamp((pull*1.4-i*.05),0,1);
    const radius=r*(reduced?1:1-t*t),x=radius*Math.cos(a),y=radius*Math.sin(a);
    const face=portraits.get(g.actor.role);
    c.save();c.globalAlpha=1-t*t;
    line(c,0,0,x,y,'#86ffd7',.7);c.translate(x,y);
    light(c,24,'#68ffda');arc(c,12,'#ffda99',1.1);
    if(face?.naturalWidth){
      c.beginPath();c.arc(0,0,11.5,0,TAU);c.clip();c.imageSmoothingEnabled=true;
      c.drawImage(face,-12,-12,24,24);
    }
    c.restore();
  }
  light(c,30+pull*20,'#5bdecf');
  if(hourglass?.naturalWidth){
    c.globalAlpha=1-burst;
    c.imageSmoothingEnabled=false;c.drawImage(hourglass,-20,-20,40,40);
  }
  if(!reduced&&burst>0){
    c.globalAlpha=1-burst;arc(c,15+burst*80,'#cefff4',2);
    for(let i=0;i<32;i++){
      const a=i*2.39996,d=burst*(48+i%7*11);
      star(c,d*Math.cos(a),d*Math.sin(a),3,'#acffe9');
    }
  }
  c.restore();
}

function intervention(c,width,k,reduced){
  const x=-Math.min(121,width/2-31),y=50;
  const reach=reduced?1:clamp((k-.18)/.28,0,1);
  c.save();
  c.globalAlpha=reduced?1:clamp(Math.min((k-.06)*7,(.97-k)*5),0,1);
  drawOrrery(c,x,y,reduced?0:k*2.2);
  if(reach>0){
    const a=x*.77,b=y*.77,u=a*(1-reach),v=b*(1-reach);
    line(c,a,b,u,v,'#b179fc73',4);
    line(c,a,b,u,v,'#ffdfac',1);
    star(c,u,v,reduced?6:5+10*Math.max(0,1-Math.abs(k-.46)*7),'#fff8e5');
    if(!reduced)for(let i=0;i<8;i++){
      const t=((i/8+k*2)%1)*reach;
      star(c,a*(1-t),b*(1-t)+Math.sin(i*6.9+k*11)*7,2,'#e7d2ff');
    }
  }
  c.restore();
}
function cutaway(c,e,width,reduced){
  const final=e.mode==='release',k=1-e.timer/(final?RELEASE:SHATTER);
  const fracture=clamp((k-.32)*3,0,1);
  const turn=reduced?0:k*k;
  c.save();
  c.fillStyle=final?'#0a1824eb':'#100715eb';c.fillRect(0,0,width,H);
  c.translate(width/2,115);
  const gold=final?'#baf9e2':'#ffbf71';
  light(c,145,final?'#18635d':'#482574');
  dial(c,78,turn,gold);dial(c,84,-turn,'#f1ad7b80');
  for(let i=0;i<12;i++){
    const a=TAU*i/12+turn;
    star(c,Math.cos(a)*78,Math.sin(a)*78,i%3?2:4,gold);
  }
  if(atlas?.naturalWidth){
    c.save();
    c.globalAlpha=1-fracture;sprite(c,e.form,1,139);
    c.globalAlpha=fracture;
    if(!final)sprite(c,2,2,156);
    else{light(c,57,'#bcffe1');star(c,0,0,21,'#fff4c2');}
    c.restore();
  }
  if(!final)intervention(c,width,k,reduced);
  if(!reduced){
    for(let i=0;i<52;i++){
      const a=i*2.39996,r=(k+.08)*(i%7*26+54);
      star(c,r*Math.cos(a),r*Math.sin(a),i%4+1,i%2?gold:'#fffad9');
    }
  }
  c.restore();
}

export function drawLordOverlay(c,b,left,width,reduced){
  const e=b.lord;
  c.save();c.translate(left,0);
  if(e.mode==='erase')silence(c,b,width,reduced);
  else if(suspended(e))cutaway(c,e,width,reduced);
  else{
    c.translate(-left,0);
    if(e.answer&&b.age-e.answer.at<19){
      const k=(b.age-e.answer.at)/19;
      c.save();c.translate(e.answer.x,e.answer.y);
      c.globalAlpha=1-k;
      dial(c,reduced?26:14+k*35,-k,'#9affdf',24);
      line(c,0,0,e.x-e.answer.x,e.y-e.answer.y-28,'#f9ffda',1.7);
      c.restore();
    }
    if(b.echoes.some(g=>g.pose)){
      const {x,y}=b.player;
      c.save();c.translate(x,y-39);
      c.beginPath();c.moveTo(-4,-1);c.lineTo(0,3);c.lineTo(4,-1);
      c.lineJoin='round';c.lineCap='round';
      c.strokeStyle='#301626';c.lineWidth=3.8;c.stroke();
      c.strokeStyle='#ffdf87';c.lineWidth=1.9;c.stroke();c.restore();
    }
    if(inDanger(e,b.player)){
      const ink=e.timer<=RECLAIM_WINDOW?'#fff1a1':'#ff735b';
      c.translate(b.player.x,b.player.y);
      arc(c,8,'#250d20',2.8);
      arc(c,8,ink,1.6,TAU*(1-e.timer/e.tellLength));
      star(c,0,-9,2.4,ink);
    }
  }
  c.restore();
}
