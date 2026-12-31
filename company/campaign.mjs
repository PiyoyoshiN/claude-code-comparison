import {newRun} from '../engine.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {gearIds,regularIds,starIds,originalIds,companySets,drawGear,catalog,legacyGear,
  legacyRegular,legacyIds,groupOf,groupItems,stack,upgrade,equip} from './gear.mjs';
import {statsFor,setsFor} from '../content/relics.mjs';
import {clamp,random,shuffled,HZ} from '../content/math.mjs';
import {ROLES,GUARDIAN_JOBS,availableRoles} from './roles.mjs';
import {contactReach} from './attacks.mjs';
export {ROLES} from './roles.mjs';

export const SAVE_KEY='afterbell.inheritance.v1';
export {gearIds};
const phases=new Set(['battle','inherit','reward','won']);
const whole=(v,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)?clamp(v,0,max):0;
export const lifeLevel=build=>1+build.vigor+(build.skips||0)+Object.values(build.relics).reduce((a,b)=>a+b,0);
export const currentRoom=run=>ROOMS[run.position];
export const mayHaveBird=room=>room.index>0&&!room.guardian&&!room.rest;
export const companyFoes=room=>room.foes[0]==='observer'?['observer','memory','memory']:room.foes;
const chambers=ROOMS.filter(mayHaveBird);
export const dodgeLevel=build=>Math.min(5,1+Math.floor((build.training||0)/2));
// Room, bird and loot use independent draws. Neither reloading nor another
// attempt in the same region changes which encounters are waiting there.
export function encounter(run){
  const room=currentRoom(run);
  if(!chambers.includes(room))return {stars:false,bird:false};
  const starRoll=random(run.seed^Math.imul(room.index,0x165667b1))();
  const birdRoll=random(run.seed^Math.imul(1+room.index,0x27d4eb2f))();
  return {stars:starRoll<.05,bird:birdRoll<.1};
}
const entrances=ROOMS.filter(r=>r.index===0||ROOMS[r.index-1].guardian).map(r=>r.index);
const regionStart=position=>entrances.findLast(index=>index<=position);
export function restartOptions(run){
  if(run.phase!=='inherit')return [];
  return run.position===ROOMS.length-1?[...entrances]:[regionStart(run.position)];
}
export function chooseRestart(run,position){
  if(run.position!==ROOMS.length-1||!restartOptions(run).includes(position))return false;
  run.retryAt=position;
  return true;
}
export function retryPosition(run){
  return run.retryAt!==undefined&&restartOptions(run).includes(run.retryAt)?run.retryAt:regionStart(run.position);
}
// Old saves did not record a start because the last fall fixed the entrance.
export function lifeStart(build,previous){
  if(!previous)return 0;
  if(previous.origin===ROOMS.length-1&&entrances.includes(build.lifeStart))return build.lifeStart;
  return regionStart(previous.origin);
}
export function fieldCompany(run) {
  const best=new Map();
  for(const build of run.company){
    const prior=best.get(build.role);
    if(!prior||lifeLevel(build)>=lifeLevel(prior))best.set(build.role,build);
  }
  return [...best.values()];
}
export function lifeStats(build) {
  const r=build.relics;
  const old=build.gearVersion===1;
  // Only unscaled legacy passives go through statsFor on a new run. Apply
  // percentage cards after role adjustments, including the two contact classes.
  const baseIds=old?originalIds:['edge','split','fang','brake','coil'];
  const original=Object.fromEntries(baseIds.filter(id=>r[id]).map(id=>[id,r[id]]));
  const s=statsFor({relics:original,marks:{}});
  const reach=contactReach(build.role);
  if(reach)s.reach=s.reach/79*reach;
  s.hp+=build.vigor;
  if(build.role==='blade'){s.power++;s.speed+=7;s.reach-=12;}
  if(build.role==='ward'){s.hp+=3;s.cooldown+=4;s.speed-=6;}
  if(build.role==='chime'){s.hp--;s.power--;s.reach+=46;s.cooldown-=2;}
  if(build.role==='weaver'){s.power--;s.reach+=29;s.speed+=3;}
  if(build.role==='smith'){s.hp+=2;s.power+=2;s.speed-=8;s.cooldown+=6;}
  if(build.role==='archer'){s.hp--;s.reach+=64;s.speed+=3;s.cooldown-=2;}
  if(build.role==='tide'){s.hp++;s.reach+=18;}
  if(build.role==='conductor'){s.reach+=32;s.cooldown+=2;}
  const factor=1+.12*(build.skips||0);
  const size=1+(old ? .15 : .20)*(r.wide||0);
  if(old){
    s.reach*=size*factor;
    s.speed*=(1+.12*(r.stride||0))*factor;
    s.cooldown=Math.max(1,Math.round(s.cooldown/((1+.12*(r.haste||0))*factor)));
    s.dashCd=Math.max(1,Math.round(s.dashCd/factor));
    s.crit=.1*(r.crit||0)*factor;
  }else{
    const points=key=>stack(r,key).total;
    const mobility=8*(r.glide||0);
    s.hp+=points('heart');
    s.forward=(1+points('reach')/100)*factor;
    s.reach*=s.forward;
    s.speed*=(1+(points('stride')+mobility)/100)*factor;
    s.cooldown=Math.max(1,s.cooldown/((1+points('haste')/100)*factor));
    const reduction=(points('spring')+mobility)/100;
    s.dashCd=Math.max(1,Math.round(s.dashCd*(1-reduction)/factor));
    s.crit=Math.min(1,points('crit')/100*factor);
    s.normalBonus=points('normal')/100;
    s.barrierRate=points('barrier')/100;
  }
  s.hp=(s.hp+25*(r.vessel||0))*factor;
  s.power*=factor;s.heavy*=factor;
  s.area=size*factor;
  if(r.blood)s.hp/=2;
  s.hp=Math.max(1,s.hp);
  if(r.giant)s.speed/=10;
  s.critMultiplier=(2+.3*(r.critPower||0))*factor;
  return s;
}
function equipLife(run,role) {
  run.role=role;run.relics={};run.vigor=0;run.cleanRooms=0;
  run.skips=0;run.drainCount=0;run.lucky=false;run.legacyOffer=false;
  run.hp=lifeStats(run).hp;
}
function locate(run) {
  const room=currentRoom(run);
  run.tower=room.tower;
  run.floor=room.index-regionStart(room.index);
  run.difficulty=['tower','forge','sky','tide','heart'].indexOf(room.tower);
}
function enterRoom(run,position){
  run.position=position;run.phase='battle';run.fallsHere=0;
  run.stars=false;run.bird=false;delete run.legacyLure;
  run.bonus=false;run.lucky=false;run.legacyOffer=false;run.newJob=false;
  locate(run);
}
// Version 1 used normalCount for the prefix imported from a normal win.
// Keep that save field for both modes. A prefix is not part of this life's route.
function donorStart(run,index){
  const member=run.company[index];
  if(index<(run.normalCount||0)&&member.lifeStart!==undefined)return member.lifeStart;
  return index===run.normalCount?0:lifeStart(member,run.company[index-1]);
}
function readSharedMember(member){
  return readCompanion(member,member?.gearVersion===1?1:2);
}
// Capture each donor's true starting room *before* removing older generations.
// A compact roster cannot reconstruct this from adjacent professions later.
export function sharedCompanyFor(save,run){
  const company=[];
  if(save?.version===1){
    if(Array.isArray(save.normalCompany)){
      const old={company:save.normalCompany.map(readSharedMember).filter(Boolean)};
      for(const [i,g] of old.company.entries())company.push({...g,lifeStart:donorStart(old,i)});
    }
    if(Array.isArray(save.roster)){
      let prior;
      for(const entry of save.roster){
        const g=readSharedMember(entry);
        if(!g)continue;
        g.lifeStart??=lifeStart(g,prior);
        company.push(g);prior=g;
      }
    }
  }
  if(run){
    for(const [i,member] of run.company.entries()){
      const g=readSharedMember(member);
      if(g)company.push({...g,lifeStart:donorStart(run,i)});
    }
  }
  return fieldCompany({company});
}
export function expedition(seed,role='blade',mastery=0,position=0,reprise=false,roster=[]) {
  mastery=whole(mastery,GUARDIAN_JOBS.length);
  if(!availableRoles(mastery).includes(role))throw Error('Unavailable role');
  const run=newRun(seed,{},'company');
  Object.assign(run,{gearVersion:2,position,company:[],fallsHere:0,bonus:false,mastery,stars:false,bird:false,
    newJob:false,
    reprise:mastery===GUARDIAN_JOBS.length&&reprise===true});
  // Keep mutable combat progress independent of the shared snapshot.
  if(position===0&&roster.length){
    const unlocked=availableRoles(mastery);
    run.company=sharedCompanyFor({version:1,roster}).filter(g=>unlocked.includes(g.role));
    if(run.company.length)run.normalCount=run.company.length;
  }
  equipLife(run,role);locate(run);
  return run;
}
export function recordLife(run,stats=lifeStats(run)) {
  const member={setRules:0,gearVersion:run.gearVersion,role:run.role,vigor:run.vigor,skips:run.skips||0,
    relics:{...run.relics},stats:{...stats},origin:run.position,training:0};
  if(run.lifeStart!==undefined)member.lifeStart=run.lifeStart;
  if(run.gearVersion===2&&run.relics.drain)member.drainCount=0;
  return member;
}
export function settleRoom(battle) {
  const run=battle.run;
  if(run.phase!=='battle')return false;
  if(battle.phase==='fallen'){
    run.company.push(recordLife(run,battle.stats));run.fallsHere++;
    run.phase='inherit';return true;
  }
  if(battle.phase!=='clear')return false;
  const room=currentRoom(run);
  if(!room.rest&&run.position<ROOMS.length-1){
    for(const g of battle.echoes||[])if(g.pose)g.build.training=Math.min(8,(g.build.training||0)+1);
  }
  if(run.gearVersion===2&&run.position<ROOMS.length-1){
    for(const g of battle.echoes||[])if(g.build.gearVersion!==1&&g.build.relics.drain)g.build.drainCount=g.actor.drainCount;
  }
  run.stars=!!battle.encounter?.stars;
  run.bird=!!battle.enemies?.some(e=>e.kind==='goldwing'&&!e.alive);
  const job=room.guardian?GUARDIAN_JOBS.findIndex(x=>x.tower===room.tower)+1:0;
  run.newJob=job>run.mastery;
  if(run.newJob)run.mastery=job;
  run.bonus=false;
  if(!room.rest && !run.fallsHere){
    run.cleanRooms++;
    if(run.cleanRooms%3===0 && run.vigor<3){run.vigor++;run.bonus=true;}
  }
  const maxHp=lifeStats(run).hp;
  run.hp=room.rest||room.guardian?maxHp:clamp(battle.player.hp+1+.15*(run.relics.restHeal||0),1,maxHp);
  run.drainCount=battle.player.drainCount||0;
  run.lucky=!!run.relics.sand&&battle.age<=30*HZ;
  run.phase=run.position===ROOMS.length-1?'won':'reward';
  return true;
}
// Count rooms cleared by this particular donor, even after an earlier restart.
export function inheritanceFor(run,role){
  if(run.phase!=='inherit')return null;
  const donor=fieldCompany(run).find(build=>build.role===role);
  if(!donor)return null;
  const index=run.company.indexOf(donor);
  const cleared=donor.origin-donorStart(run,index);
  const book=catalog(run);
  const imported=index<(run.normalCount||0);
  const owned=Object.keys(book).filter(id=>donor.relics[id]>0&&
    (run.reprise||book[id].tier!=='UR+')&&(!imported||!run.reprise||book[id].tier!=='N'));
  // The catalogue lists the three cards of each series in ascending order.
  const items=groupItems(owned,book).map(group=>group.at(-1));
  if(cleared<1||!items.length)return null;
  const limit=Math.min(items.length,5,1+Math.floor(cleared/6));
  return {generation:index+1,cleared,items,limit,gearVersion:run.gearVersion};
}
export function succeedLife(run,role,picks=[]) {
  if(run.phase!=='inherit'||!availableRoles(run.mastery).includes(role)||!Array.isArray(picks))return false;
  if(picks.length){
    const offer=inheritanceFor(run,role);
    if(!offer||picks.length>offer.limit||new Set(picks).size!==picks.length||
       picks.some(id=>!offer.items.includes(id)))return false;
  }
  equipLife(run,role);
  for(const id of picks)run.relics[id]=1;
  run.hp=lifeStats(run).hp;
  const start=retryPosition(run);
  // Keep the chosen entrance with the new life, never on the donor.
  if(run.position===ROOMS.length-1)run.lifeStart=start;
  else delete run.lifeStart;
  delete run.retryAt;
  enterRoom(run,start);
  return true;
}
function availableGear(run){
  const book=catalog(run);
  const pool=run.legacyOffer?originalIds:book===legacyGear?legacyRegular:regularIds;
  return pool.filter(id=>book[id].tier!==(run.reprise?'N':'UR+')&&upgrade(run.relics,id,book));
}
function lootSeed(run){
  // A new life changes the offers, while reloading a reward keeps the same choices.
  return run.seed^Math.imul(run.position+1,785347)^Math.imul(run.company.length,0x9e3779b1);
}
export function loot(run) {
  const pool=availableGear(run),rng=random(lootSeed(run));
  return run.legacyOffer?shuffled(pool,rng).slice(0,3):drawGear(pool,3,rng,run.lucky,catalog(run),run.reprise);
}
export function starLoot(run){
  if(!run.stars||run.phase!=='reward')return [];
  return shuffled(starIds.filter(id=>!run.relics[id]),random(lootSeed(run)^0x234af19)).slice(0,3);
}
export function lateReward(run){
  const room=currentRoom(run);
  return room.tower==='heart'&&!room.guardian;
}
export function bonusLoot(run,item,star=null){
  // The moon adds a separate slot even when a star replaces the late bonus.
  // A defeated bird reserves a separate high-rarity slot in every region.
  const late=lateReward(run);
  const count=Number(!!run.bird)+Number(late&&!star)+Number(!!run.relics.bounty);
  if(!count||!loot(run).includes(item))return [];
  const book=catalog(run),ids=book===legacyGear?legacyIds:gearIds;
  const pool=availableGear(run).filter(id=>groupOf(id,book)!==groupOf(item,book));
  const seed=lootSeed(run)^Math.imul(ids.indexOf(item)+1,0x85ebca6b);
  if(run.legacyOffer)return shuffled(pool,random(seed)).slice(0,count);
  const result=[],rng=random(seed);
  if(run.bird){
    const high=pool.filter(id=>!['N','R'].includes(book[id].tier));
    result.push(...drawGear(high.length?high:pool,1,rng,false,book,run.reprise));
  }
  const used=new Set(result.map(id=>groupOf(id,book)));
  const rest=pool.filter(id=>!used.has(groupOf(id,book)));
  return result.concat(drawGear(rest,count-result.length,rng,false,book,run.reprise));
}
// Only the replaceable final slot changes when a star is chosen.
export function rewardExtras(run,item,stars=starLoot(run)){
  const all=bonusLoot(run,item);
  const fixed=stars.length&&lateReward(run)?bonusLoot(run,item,stars[0]):all;
  return {fixed,fallback:all[fixed.length]};
}
export function advanceRoom(run,item,star=null) {
  if(run.phase!=='reward')return false;
  const options=loot(run);
  const skip=item==='skip'&&run.relics.bank&&options.length;
  if(!skip&&(options.length?!options.includes(item):item!=='rest'))return false;
  if(star!==null&&(skip||!starLoot(run).includes(star)))return false;
  const previous=lifeStats(run).hp;
  if(skip)run.skips++;
  else if(options.length){
    for(const id of [item,...bonusLoot(run,item,star)])equip(run.relics,id,catalog(run));
  }
  if(star)run.relics[star]=1;
  const after=lifeStats(run).hp;
  run.hp=Math.min(after,run.hp+Math.max(0,after-previous));
  enterRoom(run,run.position+1);
  return true;
}
function readBuild(raw,gearVersion) {
  if(!raw||!Object.hasOwn(ROLES,raw.role))return null;
  const relics={},book=catalog({gearVersion});
  for(const id of Object.keys(book)){
    const count=whole(raw.relics?.[id],book[id].max);
    // No per-copy loop over an untrusted count. Preserve every equipped tier.
    if(count)relics[id]=count;
  }
  return {role:raw.role,gearVersion,relics,vigor:whole(raw.vigor,3),skips:relics.bank?whole(raw.skips,ROOMS.length-1):0};
}
function readCompanion(raw,gearVersion) {
  const build=readBuild(raw,gearVersion);
  if(!build)return null;
  if(entrances.includes(raw.lifeStart)&&raw.lifeStart<=raw.origin)build.lifeStart=raw.lifeStart;
  const stats=lifeStats(build);
  // Old snapshots may contain the retired family bonus. Rebuild those once.
  if(gearVersion===2&&build.relics.drain)build.drainCount=whole(raw.drainCount,9);
  const counts=gearVersion===1?setsFor(build.relics):Object.fromEntries(
    Object.entries(companySets(build.relics,catalog(build))).map(([key,n])=>[key,n>=3]));
  // Retired gear can leave stale range, cooldown or set bonuses in old snapshots.
  if(Object.keys(raw.relics||{}).some(id=>!Object.hasOwn(catalog(build),id)||
    (gearVersion===2&&raw.relics[id]!==build.relics[id]))||
    (build.relics.chorus&&raw.stats?.hp<stats.hp))return {...build,setRules:0,stats,origin:whole(raw.origin,ROOMS.length-1),training:whole(raw.training,8)};
  // Keep the actual numbers from that life, including across balance updates.
  for(const [key,fallback] of Object.entries(stats)){
    // Older shields and hammers stored projectile range. Rebase only that stat.
    if(key==='reach'&&contactReach(build.role))continue;
    const saved=raw.stats?.[key];
    if(typeof fallback==='boolean'&&typeof saved==='boolean')stats[key]=saved;
    if(typeof fallback==='number'&&Number.isFinite(saved)&&saved>=0&&saved<=2000&&(fallback===0||saved>0))stats[key]=saved;
  }
  // Remove only the retired bonus from saved numbers, preserving the rest of
  // the historical build and avoiding a second subtraction on the next load.
  if(raw.setRules!==0){
    const factor=1+.12*(build.skips||0),saved=raw.stats||{};
    if(counts.blade&&Number.isFinite(saved.power))stats.power=Math.max(0,stats.power-factor);
    if(counts.bell&&Number.isFinite(saved.hp))stats.hp=Math.max(1,stats.hp-factor*(build.relics.blood?.5:1));
    if(counts.echo&&Number.isFinite(saved.echoPower))stats.echoPower=Math.max(0,stats.echoPower-1);
    if(counts.gear&&Number.isFinite(saved.dashCd))stats.dashCd=Math.max(1,Math.round(stats.dashCd/.85));
  }
  return {...build,setRules:0,stats,origin:whole(raw.origin,ROOMS.length-1),training:whole(raw.training,8)};
}
export function readExpedition(raw) {
  const r=raw?.run;
  // Old unversioned campaigns keep their catalogue and seeded offers until
  // completion, even when starting another life. Only a new run opts in.
  const gearVersion=r?.gearVersion??1;
  if(![1,2].includes(gearVersion))return null;
  const build=readBuild(r,gearVersion);
  if(raw?.version!==1||!build||!Number.isInteger(r.seed)||!Number.isInteger(r.position)||
    r.position<0||r.position>=ROOMS.length||!phases.has(r.phase)||!Array.isArray(r.company))return null;
  if((r.phase==='won'&&r.position!==ROOMS.length-1)||(r.phase==='reward'&&r.position===ROOMS.length-1))return null;
  const reached=ROOMS.filter(room=>room.guardian&&(room.index<r.position||
    (room.index===r.position&&['reward','won'].includes(r.phase)))).length;
  const mastery=Math.max(whole(r.mastery,GUARDIAN_JOBS.length),reached);
  if(!availableRoles(mastery).includes(build.role))return null;
  const run=Object.assign(expedition(r.seed,build.role,mastery,r.position,r.reprise),build);
  for(const key of ['position','fallsHere','ticks','kills','echoKills','crosscuts','cleanRooms'])run[key]=whole(r[key]);
  run.phase=r.phase;run.bonus=r.bonus===true;
  const imported=gearVersion===2?whole(r.normalCount,r.company.length):0;
  for(let i=0;i<r.company.length;i++){
    const member=i<imported?readSharedMember(r.company[i]):readCompanion(r.company[i],gearVersion);
    if(!member)continue;
    run.company.push(member);
    if(i<imported)run.normalCount=run.company.length;
  }
  if(run.phase==='inherit'&&run.company.length===(run.normalCount||0))return null;
  if(run.phase==='inherit')chooseRestart(run,r.retryAt);
  if(entrances.includes(r.lifeStart)&&r.lifeStart<=r.position)run.lifeStart=r.lifeStart;
  run.hp=clamp(Number.isFinite(r.hp)&&r.hp>0?r.hp:1,0,lifeStats(run).hp);
  run.drainCount=whole(r.drainCount,9);
  run.lucky=run.phase==='reward'&&!!run.relics.sand&&r.lucky===true;
  if(run.phase==='reward'){
    const seen=encounter(run);
    // Old cleared chambers used one seeded star per region. A pending choice
    // stays valid on repeated loads, without rerolling any future encounter.
    if(gearVersion===1&&mayHaveBird(currentRoom(run))){
      const area=chambers.filter(room=>room.tower===currentRoom(run).tower);
      const roll=random(run.seed^Math.imul(area[0].index,0x165667b1))();
      seen.stars||=currentRoom(run)===area[Math.floor(area.length*roll)];
      // Before the catalogue change a lure could raise the bird chance to 30%.
      // The retired relic itself is no longer present after the first load.
      if(!seen.bird&&r.bird===true&&(r.relics?.lure===1||r.legacyLure===true)&&
        random(run.seed^Math.imul(1+run.position,0x27d4eb2f))()<.3){
        run.legacyLure=true;seen.bird=true;
      }
    }
    run.stars=seen.stars&&r.stars===true;run.bird=seen.bird&&r.bird===true;
  }
  run.newJob=(run.phase==='reward'||run.phase==='won')&&currentRoom(run).guardian&&r.newJob!==false&&mastery===reached;
  // Preserve the seeded options on pending pre-expansion rewards.
  run.legacyOffer=gearVersion===1&&run.phase==='reward'&&r.legacyOffer!==false&&Object.keys(run.relics).every(id=>originalIds.includes(id));
  locate(run);return run;
}
