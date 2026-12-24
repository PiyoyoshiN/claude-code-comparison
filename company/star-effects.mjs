import {dist,HZ} from '../content/math.mjs';
import {castSkill} from './skills.mjs';
import {launchAttack} from './attacks.mjs';
import {suspended} from './lord.mjs';

const at=p=>({x:p.x,y:p.y});
const active=e=>e.alive&&e.mode!=='portal'&&!suspended(e);
function partner(b,p){
  let near=null;
  for(const ally of b.echoes){
    if(ally.pose&&ally.actor!==p&&(!near||dist(ally.actor,p)<dist(near,p)))near=ally.actor;
  }
  return near;
}

// Star relics use battle-local records. A reflected stat, a delayed cast or a
// trace of an old attack must never make its way into the next saved life.
export class StarEffects {
  constructor(perks){
    this.perks=perks;
    this.b=perks.b;
    this.mirrors=[];
    for(const p of this.b.party()){
      if(p.gear.archive)p.archive=[];
      if(p.gear.mirror)this.mirrors.push(p);
      if(perks.team.mirror)p.personal={...p.base};
    }
    this.share();
  }
  share(){
    if(!this.mirrors.length)return;
    const b=this.b;
    for(const p of b.party())p.base={...p.personal};
    for(const p of this.mirrors){
      if(p!==b.player&&!b.echoes[p.slot].pose)continue;
      const ally=partner(b,p);
      if(!ally)continue;
      for(const key of ['power','reach','speed','cooldown']){
        const pick=key==='cooldown'?Math.min:Math.max;
        const better=pick(p.personal[key],ally.personal[key]);
        for(const actor of [p,ally])actor.base[key]=pick(actor.base[key],better);
      }
    }
  }

  record(p,pose,heavy,damage,echo){
    if(!p.archive)return;
    if(p.archive.length<10){
      const {x,y,angle,role,slot}=pose;
      p.archive.push({pose:{x,y,angle,role,slot},heavy,damage,stats:{...p.base}});
      return;
    }
    this.b.event('fieldSound',{name:'tenfold',echo,x:p.x});
    const touched=new Set();
    for(const shot of p.archive){
      if(suspended(this.b.lord))break;
      launchAttack(this.b,shot.pose,echo,shot.stats,p.gear,shot.heavy,shot.damage,touched);
    }
    p.archive.length=0;
  }

  imprint(p){
    const b=this.b,t=this.perks.time;
    if(p.gear.seal)p.seal={...at(p),angle:p.angle,r:8,armed:t+12,until:t+5*HZ};
    if(p.gear.twins&&!(p.twinReady>t)){
      const other=partner(b,p);
      if(other&&!other.gear.double&&castSkill(b,other,other.base,true)){
        p.twinReady=t+8*HZ;
        b.effect('link',p.x,p.y-6,18,{toX:other.x,toY:other.y-6});
        other.artAttackUntil=b.age+9;
        b.event('skill',{role:other.role,echo:true});
      }
    }
  }
  triggerSeal(p){
    const seal=p.seal;
    if(!seal||this.perks.time<seal.armed||!p.hp||suspended(this.b.lord))return;
    p.seal=null;
    // Cast from the imprint without paying again or stamping a fresh imprint.
    if(castSkill(this.b,p,p.base,p!==this.b.player,seal)){
      this.b.effect('starBurst',seal.x,seal.y-6,40);
      this.b.event('skill',{role:p.role,echo:p!==this.b.player,seal:true,x:seal.x});
    }
  }

  impact(e,p,angle){
    if(!p.gear.wall||e.major||!active(e))return;
    const b=this.b,x=9*Math.cos(angle),y=9*Math.sin(angle);
    const collision=b.blocked(e.x+x,e.y+y,e.r);
    b.move(e,x*HZ,y*HZ,e.r);
    if(collision){
      e.stunned=Math.max(e.stunned,HZ);
      b.event('fieldSound',{name:'wall-slam',x:e.x,echo:p!==b.player});
      this.perks.extra(e,p,5,p);
      b.effect('critSpark',e.x,e.y-5,14,{radius:10});
    }
  }
  step(){
    const b=this.b,t=this.perks.time;
    this.share();
    for(const p of b.party())if(p.seal&&t>=p.seal.until)p.seal=null;
  }
}
