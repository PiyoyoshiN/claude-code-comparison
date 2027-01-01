import {angleTo,clamp,dist,H,HZ,random} from '../content/math.mjs';

// The last guardian runs its own encounter. This table applies only to 01–04.
const opening={
  axle:['drop','rush','fan','ring','gears'],
  observer:['beam','fan','ring','gaze','orbits'],
  priestess:['surf','bubble','spiral','fan']
};
// The axle opens with a falling gear and ends each combo with eight throws.
export const guardianPatterns={
  boss:['rush','fan','ring'],
  axle:['drop','rush','ring','gears','drop','fan','rush','gears'],
  observer:['beam','gaze','orbits','fan','gaze','orbits'],
  priestess:['surf','spiral','bubble','surf','ring']
};
export const LOCK_TELL=70,LOCK_TIME=5*HZ;
export const DROP_RADIUS=42,BEAM_WIDTH=8,RING_WIDTH=9;
const radii=[106,65,26],waveStep=3.4;
export const WAVE_WIDTH=8;

export function setupGuardian(b,e){
  b.guardian=e;
  if(opening[e.kind])e.attacks=opening[e.kind];
  // Leave a full base dash cooldown between the third crest and the first lock.
  if(e.kind==='priestess')e.clockWait=5*HZ+20;
}
function warn(e,ticks){
  e.mode='tell';e.timer=e.tellLength=ticks;
}
export function prepareTechnique(b,e,target){
  switch(e.attack){
    case 'drop':
      e.technique={x:target.x,y:target.y,radius:DROP_RADIUS};
      warn(e,52);break;
    case 'gears':
      e.technique={count:0,rng:random(b.run.seed^Math.imul(e.pattern,1979))};
      warn(e,32);break;
    case 'gaze':{
      const face=Math.cos(e.angle)<-.08?-1:1;
      const eye={x:e.x+5*face,y:e.y-23},a=angleTo(eye,target);
      e.technique={...eye,dx:Math.cos(a),dy:Math.sin(a)};
      warn(e,48);break;
    }
    case 'orbits':
      e.technique={x:clamp(target.x,146,302),y:154,index:0,radius:radii[0]};
      warn(e,46);break;
    case 'surf':
      e.technique={rows:[],left:3,wait:0};
      warn(e,44);break;
  }
}

// Coordinates in this module are the floor coordinates used by the renderer.
export function inTechnique(e,p,ahead=0){
  const m=e.technique;
  if(!m)return false;
  switch(e.attack){
    case 'drop':return dist(m,p)<=m.radius;
    case 'orbits':return Math.abs(dist(m,p)-m.radius)<=RING_WIDTH;
    case 'gaze':{
      const x=p.x-m.x,y=p.y-m.y;
      return x*m.dx+y*m.dy>=0&&Math.abs(x*m.dy-y*m.dx)<=BEAM_WIDTH;
    }
    case 'surf':return m.rows.some(row=>!row.hit.has(p)&&p.y>=row.y-WAVE_WIDTH&&p.y<=row.y+WAVE_WIDTH+ahead*waveStep);
    default:return false;
  }
}
function finish(e){
  e.technique=null;e.mode='recover';e.timer=e.recover;
}
function shot(b,e){
  const x=e.attack==='drop'?e.technique.x:e.x;
  b.event('enemyShot',{kind:e.kind,attack:e.attack,x});
}
function throwGear(b,e){
  const m=e.technique;
  // Choose a fresh target between throws. Once airborne each wheel is ballistic.
  const scatter=m.count%3===0?.12:1.08;
  e.angle=angleTo(e,b.targetFor(e))+(m.rng()-.5)*scatter;
  b.fire(e,e.angle,104+Math.round(m.rng()*34),6);
  shot(b,e);
  if(++m.count===8)finish(e);
  else e.timer=10;
}
function rollSurf(b,e){
  const m=e.technique;
  if(m.left&&--m.wait<=0){
    m.left--;m.wait=62;m.rows.push({y:39,hit:new Set()});shot(b,e);
  }
  for(const row of m.rows){
    row.y+=waveStep;
    for(const p of b.party()){
      if(row.hit.has(p)||Math.abs(p.y-row.y)>WAVE_WIDTH)continue;
      row.hit.add(p);
      b.damageActor(p,1,e);
    }
  }
  m.rows=m.rows.filter(row=>row.y<=H+WAVE_WIDTH);
  if(!m.left&&!m.rows.length)finish(e);
}
export function releaseTechnique(b,e){
  const m=e.technique;
  if(e.attack==='gears'){e.mode='channel';throwGear(b,e);return;}
  if(e.attack==='surf'){e.mode='channel';rollSurf(b,e);return;}
  for(const p of b.party())if(inTechnique(e,p))b.damageActor(p,2,e);
  if(e.attack==='gaze')b.event('fieldSound',{name:'observer-ray',x:e.x,owner:e.id});
  else shot(b,e);
  b.effect('guardianImpact',m.x,m.y,e.attack==='drop'?27:17,{attack:e.attack,radius:m.radius,dx:m.dx,dy:m.dy});
  if(e.attack==='drop'){
    b.shake=Math.max(b.shake,4);
  }else if(e.attack==='orbits'&&++m.index<radii.length){
    m.radius=radii[m.index];warn(e,34);return;
  }
  finish(e);
}

// This clock runs alongside the priestess's regular attack, even while she casts.
// Only an actual evade counts. Damage grace must not swallow the time lock.
function tideClock(b,e){
  if(e.clockTell>0){
    if(--e.clockTell===0){
      const p=b.player;
      if(p.hp>0&&!(p.dodgeUntil>=b.perks.time)){
        p.stillTicks=LOCK_TIME;p.flags=0;p.dash=0;p.artAttackUntil=0;
        b.recall.ticks=0;b.recall.target=null;
      }
      e.clockWait=12*HZ;
    }
  }else if(--e.clockWait<=0){
    e.clockTell=LOCK_TELL;b.event('tideClock');
  }
}
export function advanceGuardian(b,e){
  if(e.kind==='priestess')tideClock(b,e);
  if(e.mode!=='channel')return false;
  if(e.attack==='surf')rollSurf(b,e);
  else if(--e.timer===0)throwGear(b,e);
  return true;
}
export function endGuardian(b,e){
  e.technique=null;e.clockTell=0;b.player.stillTicks=0;
  for(const bolt of b.bolts)if(bolt.source?.id===e.id&&bolt.source.attack==='gears')bolt.dead=true;
}
