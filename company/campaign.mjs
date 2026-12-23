import {newRun} from '../engine.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {gear,gearIds,regularIds,starIds,originalIds,companySets,drawGear} from './gear.mjs';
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
  if(run.practice||!chambers.includes(room))return {stars:false,bird:false};
  const area=chambers.filter(r=>r.tower===room.tower);
  const starRoll=random(run.seed^Math.imul(area[0].index,0x165667b1))();
  const birdRoll=random(run.seed^Math.imul(1+room.index,0x27d4eb2f))();
  return {stars:room===area[Math.floor(area.length*starRoll)],bird:birdRoll<(run.relics.lure?.3:.1)};
}
export function retryPosition(run){
  const {tower}=currentRoom(run);
  return ROOMS.findIndex(room=>room.tower===tower);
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
  const original=Object.fromEntries(originalIds.filter(id=>r[id]).map(id=>[id,r[id]]));
  const s=statsFor({relics:original,marks:{}});
  const old=setsFor(original),counts=companySets(r);
  if(!old.blade&&counts.blade>=3)s.power++;
  if(!old.gear&&counts.gear>=3)s.dashCd=Math.round(s.dashCd*.85);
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
  const size=1+.15*(r.wide||0);
  s.hp=(s.hp+25*(r.vessel||0))*factor;
  s.power*=factor;s.heavy*=factor;s.reach*=size*factor;
  s.speed*=(1+.12*(r.stride||0))*factor;
  s.cooldown=Math.max(1,Math.round(s.cooldown/((1+.12*(r.haste||0))*factor)));
  s.dashCd=Math.max(1,Math.round(s.dashCd/factor));
  s.area=size*factor;
  if(r.blood)s.hp/=2;
  if(r.chorus)s.hp-=2;
  s.hp=Math.max(1,s.hp);
  if(r.giant)s.speed/=10;
  if(r.anvil)s.cooldown=Math.round(s.cooldown*1.4);
  if(r.eclipse){s.cooldown*=2;s.area*=2;s.reach*=2;}
  if(r.horizon)s.reach*=3;
  s.crit=.1*(r.crit||0)*factor;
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
  run.floor=room.index-retryPosition(run);
  run.difficulty=['tower','forge','sky','tide','heart'].indexOf(room.tower);
}
function enterRoom(run,position){
  run.position=position;run.phase='battle';run.fallsHere=0;
  run.stars=false;run.bird=false;run.flawless=false;
  run.bonus=false;run.lucky=false;run.legacyOffer=false;locate(run);
}
export function expedition(seed,role='blade',mastery=0,position=0,reprise=false) {
  mastery=whole(mastery,GUARDIAN_JOBS.length);
  if(!availableRoles(mastery).includes(role))throw Error('Unavailable role');
  const run=newRun(seed,{},'company');
  Object.assign(run,{position,company:[],fallsHere:0,bonus:false,mastery,stars:false,bird:false,flawless:false,
    reprise:mastery===GUARDIAN_JOBS.length&&reprise===true});
  equipLife(run,role);locate(run);
  return run;
}
export function recordLife(run,stats=lifeStats(run)) {
  return {role:run.role,vigor:run.vigor,skips:run.skips||0,relics:{...run.relics},stats:{...stats},origin:run.position,training:0};
}
export function practice(role='blade') {
  const run=expedition(1212,role,GUARDIAN_JOBS.length);
  run.practice=true;run.position=1;locate(run);
  const partners=[['ward',{heart:1}],['chime',{reach:1}],['blade',{edge:1}]];
  for(const [partner,relics] of partners.filter(([id])=>id!==role).slice(0,2)){
    run.company.push({...recordLife({...run,role:partner,relics}),training:8});
  }
  return run;
}
// Standalone trials use the real rooms and seed rolls, with no checkpoint.
export function starTrial(scene,star){
  const observer=scene==='observer';
  const r=expedition(35,'archer',5,observer?16:1);
  r.sample=scene;
  r.relics={heart:observer?2:1};
  if(starIds.includes(star))r.relics[star]=1;
  r.hp=lifeStats(r).hp;
  r.company=['ward','chime'].map(role=>
    ({...recordLife({...r,role,relics:{heart:1}}),training:observer?4:0}));
  return r;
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
  run.stars=!!battle.encounter?.stars;
  run.bird=!!battle.enemies?.some(e=>e.kind==='goldwing'&&!e.alive);
  run.flawless=!!(run.relics.flawless&&!room.rest&&battle.wounded===false);
  if(room.guardian)run.mastery=Math.max(run.mastery,GUARDIAN_JOBS.findIndex(x=>x.tower===room.tower)+1);
  run.bonus=false;
  if(!room.rest && !run.fallsHere){
    run.cleanRooms++;
    if(run.cleanRooms%3===0 && run.vigor<3){run.vigor++;run.bonus=true;}
  }
  const maxHp=lifeStats(run).hp;
  run.hp=room.rest?maxHp:run.relics.flawless?Math.min(battle.player.hp>0?battle.player.hp:1,maxHp):
    room.guardian?maxHp:clamp(battle.player.hp+1+.15*(run.relics.restHeal||0),1,maxHp);
  run.drainCount=battle.player.drainCount||0;
  run.lucky=!!run.relics.sand&&battle.age<=30*HZ;
  run.phase=run.position===ROOMS.length-1?'won':'reward';
  return true;
}
// Each recorded origin is the room where that life ended. The previous
// fall tells us which regional entrance it started at, even in older saves.
export function inheritanceFor(run,role){
  if(run.phase!=='inherit')return null;
  const donor=fieldCompany(run).find(build=>build.role===role);
  if(!donor)return null;
  const index=run.company.indexOf(donor);
  const start=index?retryPosition({position:run.company[index-1].origin}):0;
  const cleared=donor.origin-start;
  const items=gearIds.filter(id=>donor.relics[id]>0);
  if(cleared<1||!items.length)return null;
  const limit=Math.min(items.length,5,1+Math.floor(cleared/6));
  return {generation:index+1,cleared,items,limit};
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
  enterRoom(run,retryPosition(run));
  return true;
}
function availableGear(run){
  return (run.legacyOffer?originalIds:regularIds).filter(key=>(run.relics[key]||0)<gear[key].max);
}
function lootSeed(run){
  // A new life changes the offers, while reloading a reward keeps the same choices.
  return run.seed^Math.imul(run.position+1,785347)^Math.imul(run.company.length,0x9e3779b1);
}
export function loot(run) {
  const pool=availableGear(run),rng=random(lootSeed(run));
  return run.legacyOffer?shuffled(pool,rng).slice(0,3):drawGear(pool,3,rng,run.lucky);
}
export function starLoot(run){
  if(!run.stars||run.phase!=='reward')return [];
  return shuffled(starIds.filter(id=>!run.relics[id]),random(lootSeed(run)^0x234af19)).slice(0,3);
}
export function bonusLoot(run,item){
  const room=currentRoom(run);
  const late=room.tower==='heart'&&!room.guardian;
  if((!late&&!run.bird&&!run.flawless)||!loot(run).includes(item))return [];
  const pool=availableGear(run).filter(id=>id!==item);
  const seed=lootSeed(run)^Math.imul(gearIds.indexOf(item)+1,0x85ebca6b);
  if(run.legacyOffer)return shuffled(pool,random(seed)).slice(0,2);
  const result=[],rng=random(seed);
  if(run.bird){
    const high=pool.filter(id=>!['N','R'].includes(gear[id].tier));
    result.push(...drawGear(high.length?high:pool,1,rng));
  }
  return result.concat(drawGear(pool.filter(id=>!result.includes(id)),(late?2:0)+Number(!!run.flawless),rng));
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
    for(const id of [item,...bonusLoot(run,item)])run.relics[id]=(run.relics[id]||0)+1;
  }
  if(star)run.relics[star]=1;
  const after=lifeStats(run).hp;
  run.hp=Math.min(after,run.hp+Math.max(0,after-previous));
  enterRoom(run,run.position+1);
  return true;
}
function readBuild(raw) {
  if(!raw||!Object.hasOwn(ROLES,raw.role))return null;
  const relics={};
  for(const id of gearIds){
    const count=whole(raw.relics?.[id],gear[id].max);
    if(count)relics[id]=count;
  }
  return {role:raw.role,relics,vigor:whole(raw.vigor,3),skips:relics.bank?whole(raw.skips,ROOMS.length-1):0};
}
function readCompanion(raw) {
  const build=readBuild(raw);
  if(!build)return null;
  const stats=lifeStats(build);
  // Keep the actual numbers from that life, including across balance updates.
  for(const [key,fallback] of Object.entries(stats)){
    // Older shields and hammers stored projectile range. Rebase only that stat.
    if(key==='reach'&&contactReach(build.role))continue;
    const saved=raw.stats?.[key];
    if(typeof fallback==='boolean'&&typeof saved==='boolean')stats[key]=saved;
    if(typeof fallback==='number'&&Number.isFinite(saved)&&saved>=0&&saved<=2000&&(fallback===0||saved>0))stats[key]=saved;
  }
  return {...build,stats,origin:whole(raw.origin,ROOMS.length-1),training:whole(raw.training,8)};
}
export function readExpedition(raw) {
  const r=raw?.run,build=readBuild(r);
  if(raw?.version!==1||!build||!Number.isInteger(r.seed)||!Number.isInteger(r.position)||
    r.position<0||r.position>=ROOMS.length||!phases.has(r.phase)||!Array.isArray(r.company))return null;
  if((r.phase==='won'&&r.position!==ROOMS.length-1)||(r.phase==='reward'&&r.position===ROOMS.length-1))return null;
  const reached=ROOMS.filter(room=>room.guardian&&(room.index<r.position||
    (room.index===r.position&&['reward','won'].includes(r.phase)))).length;
  const mastery=Math.max(whole(r.mastery,GUARDIAN_JOBS.length),reached);
  if(!availableRoles(mastery).includes(build.role))return null;
  const run=Object.assign(expedition(r.seed,build.role,mastery,r.position,r.reprise),build);
  for(const key of ['position','fallsHere','ticks','kills','echoKills','crosscuts','cleanRooms'])run[key]=whole(r[key]);
  run.phase=r.phase;run.bonus=r.bonus===true;run.company=r.company.map(readCompanion).filter(Boolean);
  if(run.phase==='inherit'&&!run.company.length)return null;
  run.hp=clamp(Number.isFinite(r.hp)&&r.hp>0?r.hp:1,0,lifeStats(run).hp);
  run.drainCount=whole(r.drainCount,9);
  run.lucky=run.phase==='reward'&&!!run.relics.sand&&r.lucky===true;
  if(run.phase==='reward'){
    const seen=encounter(run);
    run.stars=seen.stars&&r.stars===true;run.bird=seen.bird&&r.bird===true;
    run.flawless=!!run.relics.flawless&&!currentRoom(run).rest&&r.flawless===true;
  }
  // A pending pre-expansion choice keeps the original seeded item order and bundle.
  run.legacyOffer=run.phase==='reward'&&r.legacyOffer!==false&&Object.keys(run.relics).every(id=>originalIds.includes(id));
  locate(run);return run;
}
