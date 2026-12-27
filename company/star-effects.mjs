import {suspended} from './lord.mjs';
import {launchAttack} from './attacks.mjs';

export class StarEffects {
  constructor(perks){
    this.b=perks.b;
    this.mirrors=[];
    for(const p of this.b.party()){
      if(p.gear.archive)p.archive=[];
      if(p.gear.mirror){
        this.mirrors.push(p);
        p.personal=p.base;
        p.base={...p.personal};
      }
    }
    this.step();
  }

  step(){
    if(!this.mirrors.length)return;
    // Read unreflected stats, so two mirrors cannot preserve a fallen member's stats.
    const best={power:0,reach:0,speed:0,cooldown:Infinity};
    for(const p of this.b.party()){
      if(!p.hp)continue;
      const s=p.personal??p.base;
      best.power=Math.max(best.power,s.power);
      best.reach=Math.max(best.reach,s.reach);
      best.speed=Math.max(best.speed,s.speed);
      best.cooldown=Math.min(best.cooldown,s.cooldown);
    }
    for(const p of this.mirrors){
      Object.assign(p.base,best);
      // The contact shape and the travelling part must gain the same range.
      if(p.personal.forward!==undefined)p.base.forward=p.personal.forward*(best.reach/p.personal.reach);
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
    for(const shot of p.archive){
      if(suspended(this.b.lord))break;
      launchAttack(this.b,shot.pose,echo,shot.stats,p.gear,shot.heavy,shot.damage,true);
    }
    p.archive.length=0;
  }
}
