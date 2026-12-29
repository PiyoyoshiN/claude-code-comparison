import {advanceGuardian,endGuardian,guardianPatterns,inTechnique,prepareTechnique,releaseTechnique,setupGuardian} from './guardians.mjs';
import {GearEffects} from './effects.mjs';
import {HARD,TYPES} from '../content/enemies.mjs';
import {PLAYER_RADIUS} from '../content/arenas.mjs';
import {Battle} from '../engine.mjs';
import {floorPlan,roomFor} from '../content/rooms.mjs';
import {angleTo,dist,FRAME,HZ,W,H} from '../content/math.mjs';
import {crosscut} from '../mechanics/crosscut.mjs';
import {fieldCompany,lifeStats,ROLES,encounter,dodgeLevel,companyFoes} from './campaign.mjs';
import {castSkill} from './skills.mjs';
import {clockCue} from './clock.mjs';
import {launchAttack,advanceAttack} from './attacks.mjs';
import {advanceLord,awakenLord,breakLord,duel,eraseEchoes,finalResistance,inDanger,lordArena,returnEchoes,setupLord,suspended} from './lord.mjs';

const targetable=e=>e.alive&&e.mode!=='portal';
const inWard=(member,point)=>member.ward>0&&dist(member,point)<=ROLES.ward.range;
export const LANTERN_RADIUS=22;
const fightingDistance={blade:19,ward:25,chime:85,weaver:54,smith:20,archer:106,tide:44,conductor:68};
function firstPillar(from,to,props) {
  const dx=to.x-from.x,dy=to.y-from.y,length=dx*dx+dy*dy;
  if(length<1)return null;
  let first=null,earliest=1;
  for(const o of props){
    const at=((o.x-from.x)*dx+(o.y-from.y)*dy)/length;
    if(at<=0||at>=earliest)continue;
    if(Math.hypot(from.x+at*dx-o.x,from.y+at*dy-o.y)<o.r+6){first=o;earliest=at;}
  }
  return first;
}
function newAlly(build,i,leader) {
  const angle=i*2.39996+.7,radius=17+5*(i%3);
  const actor={x:leader.x+Math.cos(angle)*radius,y:leader.y-4+Math.sin(angle)*radius,angle:-Math.PI/2,
    role:build.role,slot:i,r:5,hp:build.stats.hp,maxHp:build.stats.hp,flags:0,inv:22,cd:i%6,combo:0,
    skillCd:0,ward:0,dashCd:0,dashLeft:0,dashAngle:0};
  return {build,i,actor,pose:actor,previousPose:null};
}
export class CompanyBattle extends Battle {
  constructor(run) {
    const room={...roomFor(run),mechanics:[],step:0,steps:1};
    room.foes=companyFoes(room);
    const visit=encounter(run),plan={...floorPlan(run,{room,bird:visit.bird}),plates:[]};
    if(room.foes[0]==='lord'){
      plan.arena=lordArena;plan.props=[];
      [plan.spawns[0].x,plan.spawns[0].y]=lordArena.boss;
    }
    super(run,[],[],{room,plan,stats:lifeStats(run),systems:[crosscut]});
    this.encounter=visit;
    this.jobFeat=false;
    this.reclaims=0;
    this.lockRewind=true;
    Object.assign(this.player,{r:PLAYER_RADIUS,role:run.role,hp:run.hp,maxHp:this.stats.hp,skillCd:0,ward:0});
    this.echoes=fieldCompany(run).map((build,i)=>newAlly(build,i,this.player));
    for(const g of this.echoes)this.move(g.actor,0,0,g.actor.r);
    this.recall={used:false,target:null,ticks:0,pulse:null};
    for(const e of this.enemies){
      if(e.kind==='lord'){this.lord=e;setupLord(this,e);}
      else if(e.major)setupGuardian(this,e);
      if(e.kind==='goldwing')Object.assign(e,{wind:24,recover:41,near:108});
      if(e.kind==='memory')Object.assign(e,{wind:49,recover:63,near:182,at:e.id===1?0:55});
      if(e.kind==='shade')e.attacks=['rush','cleave'];
      if(e.kind==='eater'||e.kind==='greater')e.near=26;
    }
    this.perks=new GearEffects(this);
  }
  // These facts belong to this attempt only. In particular, healing cannot
  // undo a hit and finishing the remaining shadows later cannot change the order.
  event(type,data){
    super.event(type,data);
    if(type==='hurt')this.wasHit=true;
    if(type==='reclaim')this.reclaims++;
    if(type==='echoesReturn'&&data.count>0)this.reunited=true;
    if(type==='kill'&&data.major){
      this.echoFinish=data.echo;
      if(data.kind==='observer')this.shadowsFirst=this.enemies.filter(e=>e.kind==='memory'&&!e.alive).length===2;
    }
  }
  // Keep the first zero-HP frame out of the shared death/reward path. Stop
  // simulation during cutaways, including skills and lingering attacks.
  tick(input){
    const e=this.lord;
    if(!suspended(e)||this.phase!=='active'){
      const still=this.phase==='active'&&this.player.stillTicks;
      super.tick(input);
      if(still&&this.player.stillTicks)this.player.stillTicks--;
      // Resolve the last solo frame (including fatal hits) before rejoining.
      if(e?.returnTicks>0&&this.phase==='active'&&!suspended(e)&&--e.returnTicks===0)returnEchoes(this);
      return;
    }
    this.events.length=0;
    this.age++;this.shake*=.78;this.hitFlash=0;
    this.waves.length=0;this.effects.length=0;
    if(--e.timer>0)return;
    if(e.mode==='shatter'){awakenLord(this,e);return;}
    if(e.mode==='erase'){duel(this,e);return;}
    super.strike(e,0,e.finish.echo,e.finish.angle);
    if(!e.alive&&!this.perks.legacy)this.perks.killed();
    this.phase='clear';this.event('clear');
  }
  strike(e,damage,echo,angle,heavy,role,hit){
    if(!e.alive||suspended(this.lord)||e===this.lord&&!this.player.hp)return;
    const pierceGuard=hit?.pierceGuard||(hit?.kind==='normal'&&hit.actor?.gear.ruthless);
    if(!pierceGuard&&this.guarded(e,angle))return super.strike(e,damage,echo,angle,heavy,role);
    // Bare strikes are used for crosscuts and the lord's scripted counter.
    hit??={actor:echo?this.echoes.find(g=>g.pose)?.actor:this.player,kind:'shock'};
    const direct=hit.actor&&hit.kind!=='extra';
    if(direct){
      damage=this.perks.modify(e,damage,hit);
    }
    if(e===this.lord){
      if(e.form===2&&!e.erasureUsed&&e.hp-damage<=e.maxHp/2){eraseEchoes(this,e);return;}
      if(damage>=e.hp){breakLord(this,e,echo,angle);return;}
    }
    super.strike(e,damage,echo,angle,heavy,role,hit.critical,pierceGuard);
    if(!e.alive&&e===this.guardian)endGuardian(this,e);
    if(!e.alive&&e.kind==='goldwing'){
      this.effect('starBurst',e.x,e.y-10,40);this.event('goldwing');
    }
    if(!e.alive&&(hit.actor||!this.perks.legacy))this.perks.killed(hit.actor);
    if(direct){
      this.perks.afterHit(e,damage,hit);
    }
  }
  control(input) {
    if(this.player.gear.double&&input.skill)input={...input,skill:false};
    if(input.skill&&!Number.isFinite(input.aim)&&['archer','tide'].includes(this.player.role)){
      const target=this.closestEnemy(this.player);
      if(target)input={...input,aim:angleTo(this.player,target)};
    }
    const p=this.player,perks=this.perks;
    perks.step();
    if(p.stillTicks){
      // Continue damage grace and cooldowns, without movement, casts or inputs.
      super.control({});
      p.skillCd=Math.max(0,p.skillCd-1);p.ward=Math.max(0,p.ward-1);
      return;
    }
    if(Number.isInteger(input.sacrifice))perks.sacrifice(input.sacrifice);
    const speed=this.stats.speed;
    this.stats.speed=p.base.speed*perks.movement(p);
    super.control(input);
    if(p.gear.comet&&p.flags&FRAME.dashing)p.angle=p.dashAngle;
    this.stats.speed=speed;
    if(p.flags&FRAME.dashStart)perks.evade(p);
    if(p.flags&FRAME.swing)p.cd=perks.interval(p);
    p.skillCd=Math.max(0,p.skillCd-1);p.ward=Math.max(0,p.ward-1);
    if(input.skill)this.useSkill(p,p.base,false);
  }
  // In this campaign a shadow is a live combatant. Hostile shades and eaters
  // use their normal attack cycles instead of reading or erasing recordings.
  specialEnemy(e) {return e===this.guardian&&advanceGuardian(this,e);}
  guarded(e,angle) {
    return e.kind==='smith'&&e.mode==='hunt'&&Math.cos(angle-e.angle)<-.1;
  }
  beginTell(e,target){
    // Finish the current combo even if HP crosses half between its two techniques.
    if(e.nextCycle&&e.pattern%e.attacks.length===0){
      e.attacks=e.nextCycle;e.nextCycle=null;e.pattern=0;
    }
    super.beginTell(e,target);
    if(e===this.guardian)prepareTechnique(this,e,target);
    if(e.kind==='memory'){
      // Lock the endpoint when the tell starts. Moving the target cannot
      // steer the beam, and killing its caster cancels it.
      this.event('fieldSound',{name:'memory-aim',x:e.x,owner:e.id});
      const distance=Math.max(1,dist(e,target)),reach=distance+32;
      e.starEnd={x:e.x+reach*Math.cos(e.angle),y:e.y+reach*Math.sin(e.angle)};
    }
    if(e.major)this.event('guardianTell',{tower:this.room.tower});
  }
  release(e){
    if(e.technique)return releaseTechnique(this,e);
    if(e.attack!=='starlight')return super.release(e);
    const end=e.starEnd,dx=end.x-e.x,dy=end.y-e.y;
    e.mode='recover';e.timer=e.recover;
    this.event('fieldSound',{name:'memory-ray',x:e.x,owner:e.id});
    this.effect('starlight',e.x,e.y,14,{toX:end.x,toY:end.y});
    for(const p of this.party()){
      const t=Math.max(0,Math.min(1,((p.x-e.x)*dx+(p.y-e.y)*dy)/Math.max(1,dx*dx+dy*dy)));
      if(Math.hypot(e.x+dx*t-p.x,e.y+dy*t-p.y)<=8)this.damageActor(p,1,e);
    }
  }
  act(pose,echo,performer=pose.slot??-1,stats=this.stats,relics){
    const owner=echo?this.echoes[performer]?.actor:this.player;
    super.act(pose,echo,performer,owner?.base??stats,owner?.gear??relics??{});
    if(owner&&(pose.flags&FRAME.swing)){
      owner.artAttackUntil=this.age+9;
      owner.artAttackAngle=pose.angle;
    }
  }
  normalAttack(pose,echo,stats,relics,heavy,damage){
    launchAttack(this,pose,echo,stats,relics,heavy,damage);
    if(pose.skillStrike||suspended(this.lord))return;
    const actor=echo?this.echoes[pose.slot].actor:this.player;
    this.perks.stars.record(actor,pose,heavy,damage,echo);
  }
  stepWave(w){
    if(w.role){advanceAttack(this,w);this.perks.trace(w);}
    else super.stepWave(w);
  }
  enemyStep(e) {
    const {time,freezeTicks}=this.perks;
    // Allow portal arrivals to materialize so the frozen enemies can be hit.
    if(!finalResistance(e)){
      if(freezeTicks&&time<=freezeTicks&&e.mode!=='portal')return;
      if(e.slowUntil>time&&time%10<3)return;
    }
    if(e===this.lord&&e.form===2&&!e.erasureUsed&&e.hp<=e.maxHp/2){
      eraseEchoes(this,e);return;
    }
    if(e.alive&&e.major&&!e.enraged&&e.hp>0&&e.hp<=e.maxHp/2){
      e.enraged=true;
      if(e!==this.lord){
        if(e.kind==='axle'||e.kind==='observer')e.nextCycle=guardianPatterns[e.kind];
        else e.attacks=guardianPatterns[e.kind];
        e.recover=Math.max(15,e.recover-10);e.wind-=4;
      }
      clockCue(this,e,43,{guardianId:e.id});this.event('enrage');
    }
    if(e===this.lord)return advanceLord(this,e);
    const arriving=e.kind==='goldwing'&&e.mode==='portal';
    super.enemyStep(e);
    if(arriving&&e.mode!=='portal')this.event('fieldSound',{name:'bird-in',x:e.x});
  }
  closestThreat(actor) {
    const {mark,markEnd,time}=this.perks;
    if(mark&&markEnd>time&&targetable(mark))return mark;
    let chosen=null,best=Infinity;
    for(const e of this.enemies){
      if(!targetable(e))continue;
      let score=dist(actor,e);
      if(actor.role==='blade')score+=Math.min(22,e.hp)*.65;
      if(actor.role==='ward')score=score*.4+dist(this.player,e)*.6;
      if(score<best){chosen=e;best=score;}
    }
    return chosen;
  }
  targetFor(e) {
    let target=this.player,best=dist(this.player,e)-(this.player.role==='ward'?12:0);
    for(const g of this.echoes){
      if(!g.pose)continue;
      const gap=dist(g.pose,e);
      const lure=this.perks.team.vanguard&&this.perks.time<=3*HZ&&gap<=100;
      const d=gap-(g.build.role==='ward'?24:0)-(lure?200:0);
      if(d<best){target=g.pose;best=d;}
    }
    return target;
  }
  *party() {
    yield this.player;
    for(const g of this.echoes)if(g.pose)yield g.pose;
  }
  protectedAt(point) {
    for(const member of this.party())if(inWard(member,point))return true;
    return false;
  }
  wardHit(point) {
    if(this.player.manualWard&&inWard(this.player,point))this.jobFeat=true;
    this.event('ward-hit');
  }
  damageActor(actor,damage,source) {
    if(!actor.hp||suspended(this.lord))return;
    if(actor.gear.counter&&actor.dodgeUntil>=this.perks.time&&actor.inv)actor.counter=true;
    if(this.protectedAt(actor)){
      this.effect('ward',actor.x,actor.y-9,10);this.wardHit(actor);return;
    }
    if(actor.inv)return;
    if(this.guardian&&source?.kind===this.guardian.kind)damage*=2;
    // Enemy bolts carry a snapshot of their source. Friendly fire and
    // shared damage must not receive an enemy attack multiplier.
    if(this.run.reprise&&Object.hasOwn(TYPES,source?.kind))damage*=HARD.attack;
    this.takeHit(actor,this.perks.incoming(actor,damage,source),source);
  }
  takeHit(actor,damage,source,shared=false){
    if(damage<=0||!actor.hp)return;
    if(actor===this.player){
      super.hurt(damage,source);
      this.perks.onHurt(actor);
      return;
    }
    const ghost=this.echoes[actor.slot];
    actor.hp=Math.max(0,actor.hp-damage);
    if(!shared)actor.inv=ghost.build.stats.grace;
    this.effect('hit',actor.x,actor.y-6,12,{echo:true});
    this.perks.onHurt(actor);
    if(!actor.hp)this.perks.fallen(ghost);
  }
  markReturn(actor) {
    this.recall.pulse={x:actor.x,y:actor.y,at:this.age};
  }
  get canRecall(){
    return !this.player.stillTicks&&!this.recall.used&&!this.lord?.returnTicks&&!suspended(this.lord)&&this.player.hp>0;
  }
  tendLantern() {
    const recall=this.recall;
    if(!this.canRecall)return;
    // Keep tending the same light while in range, even if two allies fell together.
    if(!recall.target||dist(this.player,recall.target.actor)>LANTERN_RADIUS){
      recall.target=null;recall.ticks=0;
      let nearest=Infinity;
      for(const ghost of this.echoes){
        if(ghost.pose||ghost.sacrificed)continue;
        const gap=dist(this.player,ghost.actor);
        if(gap<=LANTERN_RADIUS&&gap<nearest){recall.target=ghost;nearest=gap;}
      }
    }
    if(!recall.target||++recall.ticks<HZ)return;
    const ghost=recall.target,p=ghost.actor;
    p.hp=Math.min(p.maxHp,Math.ceil(p.maxHp/2));p.inv=Math.max(ghost.build.stats.grace,HZ/2);
    p.flags=0;p.dashLeft=0;p.rush=null;p.artAttackUntil=0;
    ghost.pose=p;ghost.previousPose=null;
    recall.used=true;recall.target=null;recall.ticks=0;
    this.markReturn(p);this.event('allyReturn',{role:p.role});
  }
  meleeContact(e) {
    const reach=e.attack==='cleave'?29:e.r+9;
    let victim=null,best=Infinity;
    for(const actor of this.party()){
      const d=dist(e,actor);
      if(d>=reach||d>=best||(e.attack==='cleave'&&Math.cos(angleTo(e,actor)-e.angle)<=-.2))continue;
      victim=actor;best=d;
    }
    if(!victim)return false;
    this.damageActor(victim,e.major?2:1,e);return true;
  }
  boltContact(bolt) {
    if(this.protectedAt(bolt)){
      this.effect('hit',bolt.x,bolt.y-4,8,{echo:true});this.wardHit(bolt);return true;
    }
    for(const actor of this.party()){
      if(dist(actor,bolt)<5+bolt.size){this.damageActor(actor,1,bolt.source);return true;}
    }
    return false;
  }
  useSkill(actor,stats,echo) {
    if(actor.stillTicks||actor.gear.double||actor.skillCd||actor.hp<=0||suspended(this.lord))return false;
    const role=actor.role;
    if(!castSkill(this,actor,stats,echo))return false;
    this.perks.onSkill(actor);actor.artAttackUntil=this.age+9;
    if(role!=='conductor')actor.artAttackAngle=actor.angle;
    this.event('skill',{role,echo});return true;
  }
  move(actor,vx,vy,radius){
    // Fast keepers can cross a pillar's centre in one tick. Check the path at
    // the same spacing as a dash, without looping over an unbounded stat.
    const distance=Math.hypot(vx,vy)/HZ;
    if(!actor.gear||!this.plan.props.length||distance<=5)return super.move(actor,vx,vy,radius);
    const path=Math.min(distance,W+H),steps=Math.ceil(path/5),scale=path/distance/steps;
    for(let i=0;i<steps;i++)super.move(actor,vx*scale,vy*scale,radius);
  }
  moveAlly(ghost,goal) {
    const p=ghost.actor,obstacle=firstPillar(p,goal,this.plan.props);
    let waypoint=goal;
    if(obstacle){
      const a=angleTo(p,goal)+Math.PI/2,r=obstacle.r+13;
      const choices=[-1,1].map(side=>({x:obstacle.x+side*r*Math.cos(a),y:obstacle.y+side*r*Math.sin(a),side}));
      const cost=q=>dist(p,q)+dist(q,goal)-(q.side===ghost.side&&ghost.pillar===obstacle?5:0);
      waypoint=cost(choices[0])<cost(choices[1])?choices[0]:choices[1];
      ghost.pillar=obstacle;ghost.side=waypoint.side;
    }
    const d=dist(p,waypoint);
    let dx=(waypoint.x-p.x)/Math.max(1,d),dy=(waypoint.y-p.y)/Math.max(1,d);
    for(const other of this.party()){
      if(other===p)continue;
      const gap=dist(p,other);
      if(gap>0&&gap<10){dx+=(p.x-other.x)/gap*(10-gap)*.1;dy+=(p.y-other.y)/gap*(10-gap)*.1;}
    }
    const speed=ghost.actor.base.speed*this.perks.movement(p)/Math.max(1,Math.hypot(dx,dy));
    this.move(p,dx*speed,dy*speed,5);p.flags|=FRAME.walking;
  }
  supportAnchor(p) {
    let anchor=this.player,lowest=1;
    for(const ally of this.party()){
      const fraction=ally.hp/ally.maxHp;
      if(fraction<lowest){anchor=ally;lowest=fraction;}
    }
    return anchor===p?this.player:anchor;
  }
  evade(ghost,foe) {
    const p=ghost.actor,s=p.base,level=dodgeLevel(ghost.build);
    p.dashCd=Math.max(0,p.dashCd-1);
    if(!p.dashLeft&&!p.dashCd&&!p.ward){
      const danger=this.bolts.find(b=>{
        const dx=p.x-b.x,dy=p.y-b.y,c=Math.cos(b.angle),sn=Math.sin(b.angle);
        const ahead=dx*c+dy*sn;
        return !b.dead&&ahead>2&&ahead<8+4*level&&Math.abs(dy*c-dx*sn)<6+b.size;
      });
      const g=this.guardian;
      const area=g?.alive&&g.technique&&!g.stunned&&(g.mode==='channel'||g.timer<=2+level)&&inTechnique(g,p,2+level);
      const lunge=foe?.mode==='tell'&&!foe.technique&&foe.timer<=2+level&&(foe===this.lord?
        !foe.stunned&&inDanger(foe,p):dist(p,foe)<39&&Math.cos(angleTo(foe,p)-foe.angle)>.65);
      if(!danger&&!lunge&&!area)return false;
      if(p.role==='ward'&&!p.skillCd&&this.useSkill(p,s,true))return false;
      let a=(danger?.angle??foe?.angle??0)+Math.PI/2*(ghost.i%2===0?1:-1);
      if(area&&g.attack==='surf')a=-Math.PI/2;
      if(this.blocked(p.x+23*Math.cos(a),p.y+23*Math.sin(a),5))a+=Math.PI;
      p.dashAngle=a;p.dashLeft=s.dashTime;p.dashCd=s.dashCd+6*(5-level);p.inv=Math.max(p.inv,12);
      this.perks.evade(p);
      this.effect('dash',p.x,p.y,10,{angle:a,echo:true});
    }
    if(!p.dashLeft)return false;
    p.dashLeft--;p.flags=FRAME.dashing;p.angle=p.dashAngle;
    this.moveDash(p,5);return true;
  }
  updateEchoes() {
    for(const g of this.echoes){
      if(!g.pose)continue;
      const p=g.actor,s=p.base;
      g.previousPose={x:p.x,y:p.y};p.flags=0;
      p.inv=Math.max(0,p.inv-1);p.cd=Math.max(0,p.cd-1);
      p.skillCd=Math.max(0,p.skillCd-1);p.ward=Math.max(0,p.ward-1);
      const foe=this.closestThreat(p);
      if(this.perks.rush(p)||this.evade(g,foe))continue;
      const anchor=p.role==='chime'?this.supportAnchor(p):this.player;
      const a=g.i*2.39996+(p.role==='ward'?-.8:.8);
      let goal={x:anchor.x+20*Math.cos(a),y:anchor.y+17*Math.sin(a)};
      if(foe){
        const distance=dist(p,foe),direction=angleTo(p,foe);
        const desired=Math.min(fightingDistance[p.role],s.reach*.76);
        if(p.role==='chime'&&dist(p,anchor)>60)goal=anchor;
        else if(p.role==='ward'){
          const toward=angleTo(foe,this.player),offset=Math.min(21,dist(foe,this.player)*.5);
          goal={x:foe.x+offset*Math.cos(toward),y:foe.y+offset*Math.sin(toward)};
        }else if(distance>desired+6||firstPillar(p,foe,this.plan.props))goal=foe;
        else if(desired>40&&distance<desired*.52)goal={x:p.x-20*Math.cos(direction),y:p.y-20*Math.sin(direction)};
        else goal=p;
        if(dist(p,goal)>4)this.moveAlly(g,goal);
        p.angle=angleTo(p,foe);
        if(!p.cd&&dist(p,foe)<=s.reach+foe.r&&!firstPillar(p,foe,this.plan.props)){
          p.flags|=FRAME.swing;if(++p.combo%3===0)p.flags|=FRAME.heavy;
          p.cd=this.perks.interval(p);this.act(p,true,g.i,s,g.build.relics);
        }
        if(p.role==='chime'||distance<ROLES[p.role].range+foe.r||p.role==='ward'&&this.bolts.some(b=>dist(p,b)<40)){
          this.useSkill(p,s,true);
        }
      }else if(dist(p,goal)>7){
        p.angle=angleTo(p,goal);this.moveAlly(g,goal);
      }
    }
    this.tendLantern();
  }
}
