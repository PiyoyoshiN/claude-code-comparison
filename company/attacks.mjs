import {suspended} from './lord.mjs';

// Distances in floor pixels. The renderer reads the same shapes as the simulation.
export const ATTACKS={
  blade:    {speed:4.9,radius:6, melee:heavy=>({kind:'fan',reach:heavy?34:27,arc:heavy?1.32:1.08})},
  ward:     {speed:4.3,radius:7, melee:heavy=>({kind:'wall',reach:heavy?26:21,half:heavy?15:12})},
  chime:    {speed:4.6,radius:4},
  weaver:   {speed:5.8,radius:5},
  smith:    {speed:4.1,radius:6, melee:heavy=>({kind:'slam',reach:heavy?22:18,radius:heavy?18:14})},
  archer:   {speed:8.4,radius:2},
  tide:     {speed:7.6,radius:3,pierce:true},
  conductor:{speed:5.4,radius:4}
};

// For shield and hammer the range includes the leading edge of the impact.
export function contactReach(role){
  if(role!=='ward'&&role!=='smith')return;
  const shape=ATTACKS[role].melee(false);
  return shape.reach+(shape.radius??0);
}

export function waveRadius(w){
  const base=ATTACKS[w.role].radius;
  const spread=w.role==='chime'?Math.min(6,w.distance*.1):0;
  return (base+spread)*(w.heavy?1.35:1)*(w.area??1);
}

// First contact of a swept disc with a circle. Resolve along the flight path,
// not enemy spawn order. A fast arrow can graze a target between ticks.
function contact(from,dx,dy,target,radius){
  const x=target.x-from.x,y=target.y-from.y;
  const forward=x*dx+y*dy,side=y*dx-x*dy,r=radius+target.r;
  if(Math.abs(side)>r)return Infinity;
  const half=Math.sqrt(Math.max(0,r*r-side*side));
  return forward+half<0?Infinity:Math.max(0,forward-half);
}

function inMelee(pose,shape,e){
  const dx=e.x-pose.x,dy=e.y-pose.y,c=Math.cos(pose.angle),s=Math.sin(pose.angle);
  const x=dx*c+dy*s,y=Math.abs(dy*c-dx*s);
  if(shape.kind==='slam')return Math.hypot(x-shape.reach,y)<=shape.radius+e.r;
  if(shape.kind==='wall')return x>=0&&Math.hypot(Math.max(0,x-shape.reach),Math.max(0,y-shape.half))<=e.r;
  const angle=Math.min(shape.arc,Math.atan2(y,x)),u=Math.cos(angle),v=Math.sin(angle);
  const along=Math.min(shape.reach,Math.max(0,x*u+y*v));
  return Math.hypot(x-along*u,y-along*v)<=e.r;
}

function valid(e,touched){
  return e.alive&&e.mode!=='portal'&&!touched.has(e.id);
}

function hitAlly(b,p,ally,damage,touched){
  if(p===ally||touched.has(ally)||!ally.hp)return;
  touched.add(ally);
  const hit={actor:p,kind:'normal'};
  const amount=b.perks.modify(ally,damage,hit);
  b.damageActor(ally,amount*.01,{kind:'ruthless',x:p.x,y:p.y});
}

export function launchAttack(b,pose,echo,stats,relics,heavy,damage,replay=false,second=false){
  // A same-frame follow-up from another actor cannot cross a phase gate.
  if(suspended(b.lord))return;
  const {x,y,angle,role}=pose,shape=ATTACKS[role].melee?.(heavy);
  const actor=echo?b.echoes[pose.slot]?.actor:b.player,area=stats.area??1,skill=!!pose.skillStrike;
  if(shape){
    if(stats.forward===undefined){
      for(const key of ['reach','half','radius'])if(shape[key])shape[key]*=area;
    }else if(shape.kind==='slam'){
      // Keep the hammer's leading edge at the listed range as width changes.
      const edge=(shape.reach+shape.radius)*stats.forward;
      shape.radius=Math.min(edge,shape.radius*area);
      shape.reach=edge-shape.radius;
    }else{
      shape.reach*=stats.forward;
      if(shape.half)shape.half*=area;
      if(shape.arc)shape.arc=Math.min(Math.PI,shape.arc*area);
    }
  }
  b.effect('attack',x,y,11,{angle,role,heavy,echo,shape});
  if(!echo&&!replay)b.event(heavy?'heavy':'swing',{role});
  // The close strike and all three branches of a split attack share one hit set.
  if(actor.gear.double&&!second){
    // Repeat each swing once, including heavy, conducted and replayed swings.
    b.perks.followups.push({actor,echo,pose:{x,y,angle,role,slot:pose.slot,skillStrike:skill},
      stats:{...stats},heavy,damage,due:b.perks.time+6});
  }
  const touched=new Set(),pierce=!skill&&!!relics.ruthless;
  if(shape&&pierce){
    const inside=q=>{
      if(!inMelee(pose,shape,q))return false;
      const d=Math.hypot(q.x-x,q.y-y);
      return !d||!b.plan.props.some(o=>contact(pose,(q.x-x)/d,(q.y-y)/d,o,0)<d-q.r);
    };
    for(const ally of b.party())if(inside(ally))hitAlly(b,actor,ally,damage,touched);
  }
  if(shape)for(const e of b.enemies){
    if(!valid(e,touched)||!inMelee(pose,shape,e))continue;
    const d=Math.hypot(e.x-x,e.y-y);
    if(d&&b.plan.props.some(o=>contact(pose,(e.x-x)/d,(e.y-y)/d,o,0)<d-e.r))continue;
    touched.add(e.id);
    b.strike(e,damage,echo,angle,heavy,role,{actor,kind:skill?'skill':'normal'});
  }
  if(suspended(b.lord))return;
  const range=stats.reach*(echo?stats.echoReach:1)*(heavy?1.24+(relics.dial?.20:0):1);
  for(const offset of heavy&&stats.split?[-.32,0,.32]:[0]){
    b.waves.push({x,y,angle:angle+offset,role,heavy,damage,echo,touched,range,actor,skill,area,pierce,distance:0,dead:false});
  }
}

export function advanceAttack(b,w){
  const profile=ATTACKS[w.role],dx=Math.cos(w.angle),dy=Math.sin(w.angle);
  const radius=waveRadius(w),core=Math.min(4,radius);
  const limit=contactReach(w.role)?Math.max(0,w.range-radius):w.range;
  const travel=Math.min(limit-w.distance,profile.speed*(w.heavy?1.08:1));
  let stop=Infinity;
  for(const o of b.plan.props)stop=Math.min(stop,contact(w,dx,dy,o,core));
  // Do not discard a valid hit immediately before the wall or range limit.
  if(b.blocked(w.x+dx*travel,w.y+dy*travel,core)){
    let lo=0,hi=travel;
    for(let i=0;i<6;i++){
      const d=(lo+hi)*.5;
      if(b.blocked(w.x+dx*d,w.y+dy*d,core))hi=d;else lo=d;
    }
    stop=Math.min(stop,hi);
  }
  const hits=[];
  for(const e of b.enemies){
    if(!valid(e,w.touched))continue;
    if((e.x-w.x)*dx+(e.y-w.y)*dy+w.distance<0)continue;
    const d=contact(w,dx,dy,e,radius);
    if(d<=travel&&d<stop)hits.push({d,e});
  }
  for(const {d,e} of hits.sort((a,b)=>a.d-b.d)){
    w.touched.add(e.id);
    const hp=e.hp;
    b.strike(e,w.damage,w.echo,w.angle,w.heavy,w.role,{actor:w.actor,kind:w.skill?'skill':'normal'});
    if(w.manualVolley&&e.major&&e.hp<hp)b.jobFeat=true;
    if(!w.heavy&&!profile.pierce&&!w.pierce){stop=d;break;}
  }
  if(w.pierce){
    const reaches=target=>{
      const d=contact(w,dx,dy,target,radius);
      return d<=travel&&d<stop;
    };
    for(const p of b.party())if(reaches(p))hitAlly(b,w.actor,p,w.damage,w.touched);
  }
  const step=Math.min(stop,travel);
  w.x+=dx*step;w.y+=dy*step;w.distance+=step;
  if(stop<=travel||w.distance>=limit)w.dead=true;
}
