import {newRun} from '../engine.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {RELICS,statsFor} from '../content/relics.mjs';
import {clamp,random,shuffled} from '../content/math.mjs';
import {ROLES,GUARDIAN_JOBS,availableRoles} from './roles.mjs';
import {contactReach} from './attacks.mjs';
export {ROLES} from './roles.mjs';

export const SAVE_KEY='afterbell.inheritance.v1';
export const gearIds=['edge','heart','reach','tempo','glide','split','fang','arc','brake','coil','ribbon','spine','heel','spring'];
const phases=new Set(['battle','inherit','reward','won']);
const whole=(v,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)?clamp(v,0,max):0;
export const lifeLevel=build=>1+build.vigor+Object.values(build.relics).reduce((a,b)=>a+b,0);
export const maxUpgrades=3+gearIds.reduce((sum,id)=>sum+RELICS[id].max,0);
export const currentRoom=run=>ROOMS[run.position];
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
  const s=statsFor({relics:build.relics,marks:{}});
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
  return s;
}
function equipLife(run,role) {
  run.role=role;run.relics={};run.vigor=0;run.cleanRooms=0;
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
  run.bonus=false;run.changedRole=false;locate(run);
}
export function expedition(seed,role='blade',mastery=0,position=0) {
  mastery=whole(mastery,GUARDIAN_JOBS.length);
  if(!availableRoles(mastery).includes(role))throw Error('Unavailable role');
  const run=newRun(seed,{},'company');
  Object.assign(run,{position,company:[],fallsHere:0,bonus:false,mastery,changedRole:false});
  equipLife(run,role);locate(run);
  return run;
}
export function recordLife(run,stats=lifeStats(run)) {
  return {role:run.role,vigor:run.vigor,relics:{...run.relics},stats:{...stats},origin:run.position};
}
export function practice(role='blade') {
  const run=expedition(1212,role,GUARDIAN_JOBS.length);
  run.position=1;locate(run);
  const partners=[['ward',{heart:1}],['chime',{reach:1}],['blade',{edge:1}]];
  for(const [partner,relics] of partners.filter(([id])=>id!==role).slice(0,2)){
    run.company.push(recordLife({...run,role:partner,relics}));
  }
  return run;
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
  if(room.guardian)run.mastery=Math.max(run.mastery,GUARDIAN_JOBS.findIndex(x=>x.tower===room.tower)+1);
  run.bonus=false;
  if(!room.rest && !run.fallsHere){
    run.cleanRooms++;
    if(run.cleanRooms%3===0 && run.vigor<3){run.vigor++;run.bonus=true;}
  }
  const maxHp=lifeStats(run).hp;
  run.hp=room.rest||room.guardian?maxHp:clamp(battle.player.hp+1,1,maxHp);
  run.phase=run.position===ROOMS.length-1?'won':'reward';
  return true;
}
export function succeedLife(run,role) {
  if(run.phase!=='inherit'||!availableRoles(run.mastery).includes(role))return false;
  equipLife(run,role);
  enterRoom(run,retryPosition(run));
  return true;
}
export function adoptGuardianRole(run) {
  const room=currentRoom(run);
  if(run.phase!=='reward'||!room.guardian||run.changedRole)return false;
  const role=GUARDIAN_JOBS.find(job=>job.tower===room.tower)?.role;
  if(!role||run.role===role||!availableRoles(run.mastery).includes(role))return false;
  const fraction=run.hp/lifeStats(run).hp;
  run.role=role;run.hp=Math.max(1,Math.ceil(fraction*lifeStats(run).hp));run.changedRole=true;
  return true;
}
function availableGear(run){
  return gearIds.filter(key=>(run.relics[key]||0)<RELICS[key].max);
}
function lootSeed(run){
  // A new life changes the offers, while reloading a reward keeps the same choices.
  return run.seed^Math.imul(run.position+1,785347)^Math.imul(run.company.length,0x9e3779b1);
}
export function loot(run) {
  return shuffled(availableGear(run),random(lootSeed(run))).slice(0,3);
}
export function bonusLoot(run,item){
  const room=currentRoom(run);
  if(room.tower!=='heart'||room.guardian||!loot(run).includes(item))return [];
  const pool=availableGear(run).filter(id=>id!==item);
  const seed=lootSeed(run)^Math.imul(gearIds.indexOf(item)+1,0x85ebca6b);
  return shuffled(pool,random(seed)).slice(0,2);
}
export function advanceRoom(run,item) {
  if(run.phase!=='reward')return false;
  const options=loot(run);
  if(options.length?!options.includes(item):item!=='rest')return false;
  const previous=lifeStats(run).hp;
  if(options.length){
    for(const id of [item,...bonusLoot(run,item)])run.relics[id]=(run.relics[id]||0)+1;
  }
  run.hp+=lifeStats(run).hp-previous;
  enterRoom(run,run.position+1);
  return true;
}
function readBuild(raw) {
  if(!raw||!Object.hasOwn(ROLES,raw.role))return null;
  const relics={};
  for(const id of gearIds){
    const count=whole(raw.relics?.[id],RELICS[id].max);
    if(count)relics[id]=count;
  }
  return {role:raw.role,relics,vigor:whole(raw.vigor,3)};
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
  return {...build,stats,origin:whole(raw.origin,ROOMS.length-1)};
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
  const run=Object.assign(expedition(r.seed,build.role,mastery),build);
  for(const key of ['position','fallsHere','ticks','kills','echoKills','crosscuts','cleanRooms'])run[key]=whole(r[key]);
  run.phase=r.phase;run.bonus=r.bonus===true;run.company=r.company.map(readCompanion).filter(Boolean);
  run.changedRole=r.changedRole===true;
  if(run.phase==='inherit'&&!run.company.length)return null;
  run.hp=clamp(whole(r.hp),1,lifeStats(run).hp);
  locate(run);return run;
}
