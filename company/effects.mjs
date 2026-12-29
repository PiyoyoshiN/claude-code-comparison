// Room-local effects. Never write temporary buffs into a recorded life.
import {angleTo,dist,FRAME,HZ,random} from '../content/math.mjs';
import {suspended,finalResistance,interruptEnemy} from './lord.mjs';
import {ROLES} from './roles.mjs';
import {launchAttack} from './attacks.mjs';
import {StarEffects} from './star-effects.mjs';

const target=e=>e.alive&&e.mode!=='portal'&&!suspended(e);
const near=48; // Three metres at 16 floor pixels per metre.
const living=b=>b.echoes.filter(g=>g.pose);
const point=p=>({x:p.x,y:p.y});
const seconds=t=>Math.round(t*HZ);
const source=(actor,kind)=>({actor,kind});

export class GearEffects {
  constructor(b){
    this.b=b;
    this.legacy=b.run.gearVersion===1;
    this.rng=random(b.run.seed^Math.imul(b.run.position+1,31337)^b.run.company.length);
    this.time=0;
    this.pending=[];this.fields=[];this.paths=[];this.shards=[];this.traces=[];this.followups=[];
    this.picked=0;this.synchronized=false;
    // Personal effects travel with each life. For party effects use the highest
    // equipped rank once, even if several generations brought the same relic.
    const team=this.team={};
    for(const build of [b.run,...b.echoes.map(g=>g.build)]){
      if(build.gearVersion===1&&build.relics.crystal)this.legacyCrystal=true;
      if(build.gearVersion!==1&&build.relics.shareHeal)this.shareOverheal=true;
      for(const [id,n] of Object.entries(build.relics))team[id]=Math.max(n,team[id]||0);
    }
    this.freezeTicks=team.freeze?2*HZ:0;
    for(const p of b.party()){
      const echo=p!==b.player,build=echo?b.echoes[p.slot].build:b.run;
      p.gear=build.relics;
      p.legacyGear=build.gearVersion===1;
      p.base=echo?{...build.stats}:b.stats;
      p.factor=1+.12*(build.skips||0);
      p.theft=[];p.hits=0;p.chain=0;p.drainCount=build.drainCount||0;
      p.dashStock=1+Number(!!p.gear.doubleDash);
      if(echo){
        const scale=1+.2*(team.echoReach||0);
        p.base.reach*=scale;p.base.area*=scale;
        if(p.base.forward!==undefined)p.base.forward*=scale;
        if(team.sturdy)p.hp=p.maxHp=p.maxHp*(1+.3*team.sturdy);
        if(team.vanguard){
          const e=b.enemies.reduce((a,e)=>!a||dist(e,b.player)<dist(a,b.player)?e:a,null);
          if(e){
            const a=angleTo(b.player,e),step=Math.min(40,dist(b.player,e)*.5)/10;
            for(let j=0;j<10;j++)b.move(p,Math.cos(a)*step*HZ,Math.sin(a)*step*HZ,p.r);
          }
        }
      }
      p.shield=(p.base.barrierRate??.2*(p.gear.barrier||0))*p.maxHp;
    }
    this.stars=new StarEffects(this);
  }

  formation(){return this.team.formation&&living(this.b).length>=2;}
  last(){return this.team.last&&this.b.echoes.length>0&&!liveEcho(this.b);}
  movement(p){
    return (1+.1*p.theft.length)*(this.formation()?1.15:1)*
      (p===this.b.player?1:1+.15*(this.team.swift||0));
  }
  interval(p){
    const echo=p!==this.b.player;
    const speed=(1+.1*p.theft.length)*(p.gear.chorus?1+.1*living(this.b).length:1)*(echo?1+.15*(this.team.swift||0):1)*
      (echo&&this.team.resolve&&p.hp<=p.maxHp/2?1.35:1);
    const exact=Math.max(1,p.base.cooldown/speed);
    if(p.legacyGear)return Math.round(exact);
    // Carry only the rounding error of consecutive swings, never idle time.
    const delay=exact+(p.nextSwing===this.time?p.swingRemainder:0);
    const frames=Math.round(delay);
    p.swingRemainder=delay-frames;
    p.nextSwing=this.time+frames;
    return frames;
  }
  skillInterval(p){
    return Math.max(1,Math.round(ROLES[p.role].cooldown*(p.gear.engine?.6:1)*
      (p===this.b.player&&this.last()?.7:1)/p.factor));
  }
  power(p,e){
    const t=this.team,b=this.b,hero=b.player;
    let mul=(t.glassTower?1.6:1)*(1+.15*this.picked)*(this.formation()?1.15:1);
    if(t.reverse)mul*=1+4*Math.min(1,Math.max(0,1-hero.hp/hero.maxHp));
    if(this.fields.some(f=>dist(f,p)<=f.radius))mul*=1.2;
    if(p!==hero){
      mul*=1+.2*(t.memory||0);
      if(t.openingEcho&&this.time<=5*HZ)mul*=1.5;
      if(this.mark===e&&this.markEnd>this.time)mul*=1.25;
    }else if(this.last())mul*=1.5;
    if(e.breachedUntil>this.time)mul*=1.15;
    if(p.gear.execute&&e.hp<=.3*e.maxHp)mul*=1.35;
    if(p.gear.giant)mul*=5;
    if(p.gear.alone&&!liveEcho(b))mul*=1.5;
    if(p.gear.blood)mul*=2;
    if(p.gear.regicide)mul*=e.major?3:.5;
    if(p.gear.embrace)mul*=1+2*Math.max(0,1-Math.max(0,dist(p,e)-e.r-5)/64);
    return mul;
  }
  markEnemy(e,actor){
    if(actor===this.b.player&&this.team.hunt){this.mark=e;this.markEnd=this.time+5*HZ;}
  }

  // Secondary hits share the normal enemy guard, kill credit and boss phase
  // gates, but do not themselves start hit chains, timers or other procs.
  modify(e,damage,hit){
    const p=hit.actor,r=p.gear,echo=p!==this.b.player,t=this.team;
    let amount=damage*this.power(p,e);
    if(hit.kind==='normal')amount*=1+(p.base.normalBonus??.15*(r.normal||0));
    if(r.combo){
      p.chain=p.previousEnemy===e.id?Math.min(10,p.chain+1):1;
      p.previousEnemy=e.id;amount*=1+.04*p.chain;
    }
    if(p.counter){p.counter=false;amount*=1.6;}
    const chance=Math.min(1,p.base.crit+(echo ? .15*(t.echoCrit||0) : 0));
    const ruthless=hit.kind==='normal'&&r.ruthless;
    hit.critical=!!(ruthless||(r.opener&&e.hp===e.maxHp)||(echo&&this.synchronized)||(chance>0&&this.rng()<chance));
    if(echo)this.synchronized=false;
    if(hit.critical){
      amount*=p.base.critMultiplier*(ruthless?3:1);
      if(!echo&&t.sync)this.synchronized=true;
      this.b.effect('critSpark',e.x,e.y-9,13,{echo,radius:10});
    }
    return amount;
  }
  killed(p){
    const b=this.b,r=p?.gear||{};
    if(r.theft){
      p.theft.push(this.time+2*HZ);
      if(p.theft.length>5)p.theft.shift();
    }
    // A legacy echo keeps its own on-kill drain in a modern hard party.
    if(this.team.drain){
      for(const owner of b.party()){
        if(!owner.gear.drain||owner.hp<=0||(owner.legacyGear&&owner!==p))continue;
        if(++owner.drainCount<10)continue;
        owner.drainCount=0;
        const fraction=owner.legacyGear ? .03*owner.gear.drain : .30;
        this.heal(owner,fraction*owner.maxHp);
      }
    }
    if(p&&p!==b.player&&this.team.relay)b.player.skillCd=Math.max(0,b.player.skillCd-HZ);
  }
  afterHit(e,damage,hit){
    const {actor:p,kind,critical}=hit,b=this.b,r=p.gear;
    if(target(e)){
      // Replay the resolved hit once, without re-rolling crits or starting
      // a second chain of relic triggers. A phase change clears the queue.
      if(b.run.reprise)this.pending.push({e,actor:p,kind:'reprise',damage,due:this.time+seconds(.2),
        pierceGuard:kind==='normal'&&!!r.ruthless});
      if(kind==='skill')this.markEnemy(e,p);
      if(r.breach)e.breachedUntil=this.time+3*HZ;
      if(r.slow&&this.rng()<.15&&!finalResistance(e))e.slowUntil=this.time+3*HZ;
      if(r.stun&&(p.role==='chime'||p.role==='smith'||kind==='shock'))this.maybeStun(e);
      if(r.timer&&!this.pending.some(x=>x.kind==='timer'&&x.e===e&&x.actor===p)){
        this.pending.push({e,actor:p,kind:'timer',due:this.time+3*HZ});
      }
      if(r.decay)this.pending.push({e,actor:p,kind:'decay',due:this.time+HZ,left:3});
    }
    if(critical&&r.lightning){
      const other=b.enemies.filter(q=>q!==e&&target(q)&&dist(q,e)<=96).sort((a,z)=>dist(a,e)-dist(z,e))[0];
      if(other){
        b.effect('link',e.x,e.y-6,12,{toX:other.x,toY:other.y-6});
        this.extra(other,p,damage*.5,e);
      }
    }
    if(r.pulse&&++p.hits%5===0)this.blast(p,e,34,damage*.3,true);
  }
  maybeStun(e){
    if(target(e)&&this.rng()<.2)interruptEnemy(e,HZ);
  }
  extra(e,p,amount,origin,pierceGuard=false){
    if(target(e))this.b.strike(e,amount,p!==this.b.player,angleTo(origin,e),false,p.role,{actor:p,kind:'extra',pierceGuard});
  }
  blast(p,center,radius,damage,sound=false,push=false){
    const b=this.b;
    b.effect('pulse',center.x,center.y,18,{radius,echo:p!==b.player});
    for(const e of b.enemies){
      if(!target(e)||dist(e,center)>radius+e.r||b.guarded(e,angleTo(center,e)))continue;
      this.extra(e,p,damage,center);
      if(sound&&p.gear.stun)this.maybeStun(e);
      if(push&&target(e)&&!e.major){
        const a=angleTo(center,e);
        b.move(e,700*Math.cos(a),700*Math.sin(a),e.r);
      }
    }
  }

  heal(p,points){
    if(p.hp<=0||points<=0)return;
    const b=this.b,old=p.hp;
    p.hp=Math.min(p.maxHp,old+points);
    if(p.hp>old)b.effect('heal',p.x,p.y,20,{echo:p!==b.player});
    if(p===b.player&&this.team.shareHeal){
      const fraction=(this.shareOverheal?points:p.hp-old)/p.maxHp;
      for(const g of living(b))this.heal(g.actor,g.actor.maxHp*fraction);
    }
  }
  onSkill(p){
    if(p.gear.engine)p.hp*=.97;
    if(p.gear.field)this.fields.push({...point(p),until:this.time+5*HZ,radius:52});
    p.skillTotal=p.skillCd=this.skillInterval(p);
  }
  incoming(p,damage,source){
    const b=this.b,t=this.team,echo=p!==b.player;
    if(p.gear.alone&&!liveEcho(b))damage*=.7;
    if(t.glassTower)damage*=1.3;
    if(echo&&t.armor)damage*=.8**t.armor;
    if(t.back&&(echo?dist(p,b.player)<=near:b.echoes.some(g=>g.pose&&dist(g.pose,p)<=near)))damage*=.8;
    const soaked=Math.min(p.shield,damage);
    damage-=soaked;p.shield-=soaked;
    if(soaked)b.effect('ward',p.x,p.y-6,14);
    if(!echo&&damage&&t.oath){
      const allies=living(b);
      if(allies.length){
        for(const g of allies)b.takeHit(g.actor,damage*.25/allies.length,null,true);
        damage*=.75;
      }
    }
    return damage;
  }
  onHurt(p){
    if(!p.hp&&p.gear.survive&&!p.saved){
      p.hp=1;p.inv=2*HZ;p.saved=true;
      if(p===this.b.player)this.b.finalHit=null;
      this.b.effect('heal',p.x,p.y,25);
      this.b.event('survive',{role:p.role,echo:p!==this.b.player});
    }
    if(p.gear.reprisal)this.blast(p,p,34,p.base.power*.5,true,true);
  }
  fallen(g,sacrifice=false){
    const p=g.actor;
    g.pose=null;g.sacrificed=sacrifice;
    this.b.effect('break',p.x,p.y-5,25,{echo:true});
    this.b.event('allyDown',{role:p.role,sacrifice});
    if(this.legacyCrystal)this.shards.push(point(p));
    if(this.team.bomb&&!sacrifice)this.blast(p,p,52,p.maxHp*3,true);
  }
  sacrifice(slot){
    const b=this.b,g=b.echoes[slot];
    if(b.player.stillTicks||!b.run.relics.sacrifice||!g?.pose||suspended(b.lord)||!b.player.hp)return false;
    this.fallen(g,true);
    this.heal(b.player,b.player.maxHp*.3);
    for(const p of b.party())p.skillCd=0;
    return true;
  }

  evade(p){
    const window=12+seconds(.15*(p.gear.iframe||0));
    p.inv=Math.max(p.inv,window);
    p.dodgeUntil=this.time+window-1;
    if(p.gear.doubleDash){
      if(p.dashStock===2)p.refill=p.base.dashCd;
      p.dashStock--;
      p.dashCd=p.dashStock?0:p.refill;
    }
    if(p.gear.rift)this.paths.push({actor:p,points:[point(p)],until:this.time+3*HZ,next:this.time});
    if(p===this.b.player&&this.team.command){
      for(const g of living(this.b))if(dist(g.actor,p)<=64){
        const a=g.actor;
        a.rush={angle:p.dashAngle,left:8,hit:new Set()};
        a.dashLeft=0;
        this.b.effect('dash',a.x,a.y,10,{angle:p.dashAngle,echo:true});
      }
    }
  }
  rush(p){
    const q=p.rush,b=this.b;
    if(!q)return false;
    p.angle=q.angle;p.flags=FRAME.dashing;
    b.move(p,230*Math.cos(q.angle),230*Math.sin(q.angle),5);
    for(const e of b.enemies)if(target(e)&&!q.hit.has(e)&&dist(e,p)<=e.r+9){
      q.hit.add(e);
      b.strike(e,p.base.power,true,q.angle,false,p.role,source(p,'rush'));
    }
    if(!--q.left)p.rush=null;
    return true;
  }
  stepActor(p){
    if(p.theft.length)p.theft=p.theft.filter(end=>end>this.time);
    if(p.refill>0&&--p.refill===0){
      p.dashStock++;
      if(p.dashStock<2)p.refill=p.base.dashCd;
      p.dashCd=0;
    }
  }
  // Retain a short, sampled trail per attack. Split branches share their hit set.
  trace(w){
    if(!this.team.crossfire||!w.actor)return;
    const t=this.time,from=point(w);
    for(const prev of this.traces){
      if(prev.echo===w.echo||prev.used||w.crossed||dist(prev,from)>8)continue;
      prev.used=true;w.crossed=true;
      for(const other of this.traces)if(other.key===prev.key)other.used=true;
      prev.key.crossed=true;
      const owner=w.echo?prev.actor:w.actor;
      this.blast(owner,from,24,owner.base.power*.5,true);
      break;
    }
    if(!w.crossed)this.traces.push({...from,key:w,actor:w.actor,echo:w.echo,until:t+10});
  }
  step(){
    const b=this.b;
    this.time++;
    this.stars.step();
    this.traces=this.traces.filter(x=>!x.used&&x.until>this.time);
    this.fields=this.fields.filter(f=>f.until>this.time);
    for(const p of b.party())this.stepActor(p);
    while(this.followups.length&&this.followups[0].due<=this.time){
      const {actor:p,pose,heavy,damage,echo,stats}=this.followups.shift();
      if(!p.hp||p.stillTicks||(echo&&!b.echoes[p.slot].pose)||suspended(b.lord))continue;
      launchAttack(b,pose,echo,stats,p.gear,heavy,damage,false,true);
      p.artAttackUntil=b.age+9;p.artAttackAngle=pose.angle;
    }
    if(this.shards.length)this.shards=this.shards.filter(s=>{
      if(dist(b.player,s)>16)return true;
      this.picked++;b.event('shard',{count:this.picked});b.effect('heal',s.x,s.y,12);return false;
    });
    this.paths=this.paths.filter(path=>path.until>this.time);
    for(const path of this.paths){
      const p=path.actor;
      if(p.flags&FRAME.dashing&&path.until-this.time>3*HZ-p.base.dashTime)path.points.push(point(p));
      if(this.time<path.next)continue;
      path.next=this.time+HZ/2;
      for(const e of b.enemies)if(target(e)&&path.points.some(q=>dist(q,e)<=e.r+9)){
        this.extra(e,p,p.base.power*.3*this.power(p,e),path.points[0]);
      }
    }
    const pending=this.pending.filter(f=>{
      if(!target(f.e))return false;
      if(f.due>this.time)return true;
      if(f.kind==='reprise'){
        this.extra(f.e,f.actor,f.damage,f.actor,f.pierceGuard);
        if(!suspended(b.lord))b.effect('critSpark',f.e.x,f.e.y-9,9,{echo:true,radius:9});
        return false;
      }
      this.extra(f.e,f.actor,f.kind==='timer'?5:1,f.actor);
      if(f.kind==='timer'||!--f.left)return false;
      f.due+=HZ;return target(f.e);
    });
    this.pending=suspended(b.lord)?[]:pending;
  }
}
function liveEcho(b){return b.echoes.some(g=>g.pose);}
