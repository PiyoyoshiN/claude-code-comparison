import {angleTo,clamp,dist,FRAME,HZ,TAU} from '../content/math.mjs';
import {repriseHp} from '../content/enemies.mjs';

// Only the inheritance campaign uses this floor. The recorded chorus has its own finale.
export const lordArena={image:'heart',backdrop:'heart',entry:[224,210],boss:[224,128],
  left:13,right:435,top:61,bottom:241};
export const SHATTER=120, ERASE=180, RELEASE=100, RECLAIM_WINDOW=10;
export const SECOND_FORM_NAME='永劫の囚人';
export const LORD_HP=[8500,15000];
export const ECHO_ABSENCE=15*HZ;
// Stun protection starts at transformation. Slow immunity still starts
// when the lord erases the echoes at half health.
export const finalResistance=e=>e.kind==='lord'&&e.form===2&&e.hp<=e.maxHp/2;
export function interruptEnemy(e,ticks,timeStop=false){
  if(suspended(e))return;
  if(e.kind==='lord'&&e.form===2){
    if(!timeStop)return;
    ticks=Math.min(ticks,Math.round(.2*HZ));
  }
  e.stunned=Math.max(e.stunned,ticks);
}
const opening=['hands','debt','prison','hands','eclipse','debt'];
const captive=['eclipse','hands','debt','prison','eclipse','debt','hands','prison'];
const cue=(b,e,name)=>b.event('lord',{cue:name,form:e.form,move:e.cast?.voice??e.attack});
export const suspended=e=>e?.mode==='shatter'||e?.mode==='release'||e?.mode==='erase';

function formStats(run,form){
  const hp=repriseHp(run,LORD_HP[form-1]);
  return {form,hp,maxHp:hp,r:form===1?17:20,pattern:0,attack:'',enraged:false,
    stunned:0,hit:0,cast:null,impact:null,answer:null,step:0,replayed:false};
}

export function setupLord(b,e){
  Object.assign(e,formStats(b.run,1),{mode:'arrive',timer:50,erasureUsed:false,returnTicks:0});
}

export function awakenLord(b,e){
  Object.assign(e,formStats(b.run,2),{name:SECOND_FORM_NAME,mode:'recover',timer:34,
    x:224,y:144,from:null});
  b.player.dashCd=0;
  if(b.player.gear.doubleDash){b.player.dashStock=2;b.player.refill=0;}
  cue(b,e,'awaken');
}

export function eraseEchoes(b,e){
  // The threshold stays spent even when the stolen echoes return.
  Object.assign(e,{mode:'erase',timer:ERASE,erasureUsed:true,hp:e.maxHp/2,
    attack:'erase',enraged:true,cast:null,stunned:0,slowUntil:0,hit:0,impact:null,answer:null});
  b.perks.pending.length=0;b.perks.followups.length=0;b.perks.mark=null;
  b.bolts.length=0;b.effects.length=0;
  Object.assign(b.recall,{target:null,ticks:0,pulse:null});
  for(const g of b.echoes){
    if(!g.pose)continue;
    g.pose=null;g.previousPose=null;g.erased=true;
    g.actor.ward=0;g.actor.flags=0;g.actor.dashLeft=0;
  }
  cue(b,e,'erase');
}

export function duel(b,e){
  Object.assign(e,{mode:'recover',timer:33,from:null,x:224,y:144});
  if(b.echoes.some(g=>g.erased))e.returnTicks=ECHO_ABSENCE;
  b.player.dashCd=0;
  if(b.player.gear.doubleDash){b.player.dashStock=2;b.player.refill=0;}
  b.event('duel');
}

export function returnEchoes(b){
  const returning=b.echoes.filter(g=>g.erased);
  // Keep the formation on the dial even when the keeper hugs a wall.
  const {left,right,top,bottom}=b.plan.arena;
  const x=clamp(b.player.x,left+40,right-40),y=clamp(b.player.y,top+30,bottom-30);
  for(const [i,g] of returning.entries()){
    const a=TAU*i/returning.length-TAU/4,p=g.actor;
    p.x=x+34*Math.cos(a);p.y=y+24*Math.sin(a);
    p.angle=angleTo(p,b.lord);
    p.inv=Math.max(p.inv,HZ/2);
    g.erased=false;g.pose=p;
  }
  b.markReturn(b.player);
  b.event('echoesReturn',{count:returning.length});
}

export function breakLord(b,e,echo,angle){
  e.mode=e.form===1?'shatter':'release';
  Object.assign(e,{hp:0,timer:e.form===1?SHATTER:RELEASE,cast:null,stunned:0,hit:0,
    impact:null,answer:null,finish:{echo,angle}});
  b.perks.pending.length=0;b.perks.followups.length=0;b.perks.mark=null;
  b.bolts.length=0;
  b.effects.length=0;
  b.shake=5;
  cue(b,e,e.mode);
}

// Floor marks are fixed when cued. Everyone, including companions, is judged
// by their feet against the same geometry that is painted on the floor.
export function insideMark(mark,p){
  const {x,y,kind}=mark,dx=p.x-x,dy=p.y-y;
  if(kind==='lane')return Math.abs(dy*Math.cos(mark.a)-dx*Math.sin(mark.a))<=mark.half;
  if(kind==='sector')return Math.cos(Math.atan2(dy,dx)-mark.a)>=Math.cos(mark.half);
  const d=Math.hypot(dx,dy);
  return d>=mark.inner&&d<=mark.outer;
}
export const inDanger=(e,p)=>e?.mode==='tell'&&e.cast.marks.some(m=>insideMark(m,p));
const ring=({x,y},outer,inner=0)=>({x,y,kind:'ring',outer,inner});

function score(b,e){
  const second=e.form===2,fast=e.enraged;
  const wind=(second?43:54)-(fast?6:0);
  const p=b.player,beats=[];
  const beat=(ticks,marks)=>beats.push({ticks,marks});
  if(e.attack==='reprise'){
    // One last winding of the clock. Keep the stolen positions even as
    // the player moves, then aim each spoke only when its warning begins.
    for(let i=0;i<3;i++){
      const old=b.tape.at(b.tape.length-1-i*HZ)??p;
      beats.push({ticks:i?39:56,origin:ring(old,26+i*5),voice:['debt','hands','eclipse'][i]});
    }
  }else if(e.attack==='hands'){
    const axes=(offset)=>{
      const lines=[];
      for(let i=0;i<2;i++){
        const a=e.angle+offset+i*TAU/4;
        for(const d of second?[-66,0,66]:[0]){
          lines.push({kind:'lane',x:p.x-d*Math.sin(a),y:p.y+d*Math.cos(a),a,half:second?10:11});
        }
      }
      return lines;
    };
    beat(wind,axes(0));
    if(second||fast)beat(33,axes(TAU/8));
  }else if(e.attack==='debt'){
    // Harvest the trail the player actually left, including dashes.
    const marks=[ring(p,second?32:27)];
    for(let n=1;n<=(second?4:2);n++){
      const old=b.tape.at(b.tape.length-1-n*HZ/2);
      if(old&&marks.every(m=>dist(m,old)>14))marks.push(ring(old,24));
    }
    const nearest=b.targetFor(e);
    if(nearest!==p&&marks.every(m=>dist(m,nearest)>30))marks.push(ring(nearest,25));
    beat(wind,marks);
  }else if(e.attack==='prison'){
    // The outer shackle closes first. There is time to run out after it flashes.
    const radius=second?48:39;
    beat(wind,[ring(p,radius+41,radius)]);
    beat(second?35:41,[ring(p,radius)]);
  }else{
    const sectors=offset=>Array.from({length:6},(_,i)=>({kind:'sector',x:e.x,y:e.y,
      a:e.angle+offset+i*TAU/6,half:second?.32:.27}));
    beat(wind+14,sectors(0));
    if(second)beat(40,sectors(TAU/12));
  }
  return beats;
}

function windUp(b,e){
  e.mode='tell';e.cast=e.beats[e.step];
  if(e.attack==='reprise'){
    const m=e.cast.origin,a=angleTo(m,b.player);
    const lane={x:m.x,y:m.y,kind:'lane',a,half:11};
    e.cast.marks=[m,lane];
    if(e.step===2)e.cast.marks.push({...lane,a:a+TAU/4});
  }
  e.timer=e.tellLength=e.cast.ticks;
  e.evaded=false;
  if(!e.step||e.attack==='reprise')cue(b,e,'tell');
}

function startCast(b,e){
  const cycle=e.form===1?opening:captive;
  if(e.form===2&&e.enraged&&!e.replayed){
    e.attack='reprise';e.replayed=true;
  }else e.attack=cycle[e.pattern++%cycle.length];
  e.angle=angleTo(e,b.player);
  e.beats=score(b,e);
  e.step=0;
  windUp(b,e);
}

function recover(b,e){
  const p=b.player,second=e.form===2;
  e.mode='recover';e.cast=null;
  e.timer=e.recover=(second?24:37)-(e.enraged?7:0);
  e.from={x:e.x,y:e.y};
  // Glide across the dial between strokes, never drift into the HUD.
  const side=(e.pattern%2?1:-1);
  e.to={x:clamp(.6*p.x+90+side*(second?56:37),76,372),
    y:clamp(p.y+(p.y>155?-36:40),second?136:119,198)};
}

function strikeMarks(b,e){
  const second=e.form===2;
  cue(b,e,'strike');
  e.impact={at:b.age,attack:e.attack,marks:e.cast.marks};
  b.shake=Math.max(b.shake,e.attack==='eclipse'?3.4:1.5);
  const heavy=e.attack==='eclipse'||(e.attack==='reprise'&&e.step===2);
  const hp=b.player.hp;
  for(const actor of b.party()){
    if(inDanger(e,actor))b.damageActor(actor,heavy?3:2,e);
    // Retaliation or an echo explosion can end the phase inside damageActor.
    // The old cast must not start another beat or overwrite the transition.
    if(suspended(e))return;
  }
  if(e.evaded&&hp>0&&b.player.hp===hp){
    // A last-moment dash through a mark returns stolen time to the company.
    for(const member of b.party())member.skillCd=Math.max(0,member.skillCd-HZ);
    e.answer={x:b.player.x,y:b.player.y,at:b.age};
    b.event('reclaim');
    b.strike(e,e.erasureUsed?Math.round(e.maxHp*.03):75,false,angleTo(b.player,e),true,null,{actor:b.player,kind:'extra'});
    if(suspended(e))return;
  }
  if(++e.step<e.beats.length){windUp(b,e);return;}
  if((second||e.enraged)&&(e.attack==='debt'||e.attack==='hands')){
    const count=second&&e.enraged?12:8;
    for(let i=0;i<count;i++)b.fire(e,e.angle+TAU*(i+.5)/count,second?86:70,2.6);
  }
  recover(b,e);
}

export function advanceLord(b,e){
  if(!e.alive||suspended(e))return;
  if(e.hit)e.hit--;
  if(e.mode==='arrive'){
    if(e.timer===40)cue(b,e,'appear');
    if(--e.timer===0)startCast(b,e);
    return;
  }
  if(e.stunned>0){e.stunned--;return;}
  if(e.mode==='tell'){
    if(e.timer<=RECLAIM_WINDOW&&b.player.flags&FRAME.dashing&&inDanger(e,b.player))e.evaded=true;
    if(--e.timer===0)strikeMarks(b,e);
    return;
  }
  if(e.from){
    const k=(1+Math.cos(Math.PI*e.timer/e.recover))/2;
    e.x=e.from.x+(e.to.x-e.from.x)*k;
    e.y=e.from.y+(e.to.y-e.from.y)*k;
  }
  if(--e.timer<=0)startCast(b,e);
}
