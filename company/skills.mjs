import {angleTo,dist,FRAME,HZ} from '../content/math.mjs';
import {interruptEnemy} from './lord.mjs';
import {ROLES} from './roles.mjs';
import {clockCue} from './clock.mjs';

const inReach=(enemy,actor,range)=>enemy.alive&&enemy.mode!=='portal'&&dist(actor,enemy)<=range+enemy.r;
const visual={blade:'crosscut',ward:'pulse',chime:'resonance'};

export function castSkill(b,actor,stats,echo,origin=actor) {
  const {role}=actor,{angle,x,y}=origin,range=ROLES[role].range;
  const manual=!echo&&actor===b.player&&origin===actor;
  if(role==='chime'){
    let target=null;
    for(const member of b.party()){
      if(member.hp<=0||member.hp>=member.maxHp||dist(origin,member)>range)continue;
      if(!target||member.hp/member.maxHp<target.hp/target.maxHp)target=member;
    }
    if(!target)return false;
    b.perks.heal(target,2);
    if(manual&&target!==actor)b.jobFeat=true;
  }else if(role==='ward'){
    actor.ward=2*HZ;
    actor.manualWard=manual;
  }else if(role==='archer'){
    for(const offset of [-.17,0,.17]){
      b.waves.push({x,y,angle:angle+offset,distance:0,range:Math.max(range,stats.reach),manualVolley:manual,
        heavy:true,actor,skill:true,area:stats.area,damage:stats.power+1,echo,touched:new Set(),dead:false,role,tint:ROLES.archer.color});
    }
  }else if(role==='conductor'){
    let companions=0;
    for(const member of b.party()){
      if(member.stillTicks)continue;
      const target=b.closestEnemy(member);
      const companion=member===b.player?null:b.echoes[member.slot];
      if(companion)companions++;
      b.act({...member,angle:target?angleTo(member,target):member.angle,skillStrike:true,flags:FRAME.swing|FRAME.heavy},!!companion,
        companion?.i??-1,member.base,companion?.build.relics??b.run.relics);
      b.effect('conductor',member.x,member.y,23,{originX:x,originY:y,radius:14});
    }
    if(manual&&companions>=3)b.jobFeat=true;
  }else if(role==='tide'){
    const dx=Math.cos(angle),dy=Math.sin(angle);
    const inLane=(p,r)=>{
      const vx=p.x-x,vy=p.y-y,ahead=vx*dx+vy*dy;
      return ahead>=-r&&ahead<=range+r&&Math.abs(vy*dx-vx*dy)<=13+r;
    };
    for(const e of b.enemies){
      if(!e.alive||e.mode==='portal'||!inLane(e,e.r))continue;
      b.strike(e,stats.power+stats.heavy,echo,angle,true,role,{actor,kind:'skill'});
      if(e.alive&&!e.major)b.move(e,dx*850,dy*850,e.r);
    }
    for(const bolt of b.bolts)if(inLane(bolt,bolt.size)){
      if(manual&&!bolt.dead)b.jobFeat=true;
      bolt.dead=true;
    }
  }else{
    // Count the initial area before a strike can kill another target via a relic.
    if(manual&&role!=='weaver'&&b.enemies.filter(e=>inReach(e,origin,range)).length>=2)b.jobFeat=true;
    for(const e of b.enemies){
      if(!inReach(e,origin,range))continue;
      if(role==='weaver'){
        interruptEnemy(e,e.major?25:80,true);b.perks.markEnemy(e,actor);
        if(manual&&e.major)b.jobFeat=true;
      }
      else{
        b.strike(e,stats.power+stats.heavy+(role==='smith'?2:0),echo,angleTo(origin,e),true,role,{actor,kind:'skill'});
        if(role==='smith'&&e.alive)interruptEnemy(e,e.major?8:26);
      }
    }
    if(role!=='smith')for(const bolt of b.bolts)if(dist(origin,bolt)<=range)bolt.dead=true;
  }
  if(role==='weaver')clockCue(b,origin,range,{echo});
  else if(role!=='conductor')b.effect(visual[role]||role,x,y,24,{radius:range,angle,echo});
  return true;
}
