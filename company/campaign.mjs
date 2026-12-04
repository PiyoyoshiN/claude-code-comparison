import {newRun} from '../engine.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {RELICS,statsFor} from '../content/relics.mjs';
import {clamp,random,shuffled} from '../content/math.mjs';

export const SAVE_KEY='afterbell.inheritance.v1';
export const ROLES={
  blade:{name:'剣士',icon:'edge',color:'#ffae75',skill:'円月斬',cooldown:145,
    tactic:'敵陣に踏み込み、傷ついた敵から仕留める。',ability:'周囲の敵をまとめて斬り、近くの敵弾を払う。'},
  ward:{name:'盾衛',icon:'gear',color:'#86dfcc',skill:'護りの陣',cooldown:245,
    tactic:'迫る敵との間に立ち、攻撃を引き受ける。',ability:'2秒間、陣の中の味方を近接攻撃と敵弾から守る。'},
  chime:{name:'鐘術師',icon:'bell',color:'#c8b3ff',skill:'癒しの鐘',cooldown:300,
    tactic:'後列から遠くを撃ち、傷ついた仲間に寄り添う。',ability:'自分と周囲の味方の体力を2回復する。'}
};
const gearIds=['edge','heart','reach','tempo','glide','split','fang','arc','brake','coil','ribbon','spine','heel','spring'];
const phases=new Set(['battle','inherit','reward','won']);
const whole=(v,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)?clamp(v,0,max):0;
export const lifeLevel=build=>1+build.vigor+Object.values(build.relics).reduce((a,b)=>a+b,0);
export const currentRoom=run=>ROOMS[run.position];
export function lifeStats(build) {
  const s=statsFor({relics:build.relics,marks:{}});
  s.hp+=build.vigor;
  if(build.role==='blade'){s.power++;s.speed+=7;s.reach-=12;}
  if(build.role==='ward'){s.hp+=3;s.cooldown+=4;s.speed-=6;}
  if(build.role==='chime'){s.hp--;s.power--;s.reach+=46;s.cooldown-=2;}
  return s;
}
function equipLife(run,role) {
  run.role=role;run.relics={};run.vigor=0;run.cleanRooms=0;
  run.hp=lifeStats(run).hp;
}
function locate(run) {
  const room=currentRoom(run);
  run.tower=room.tower;
  run.floor=room.index-ROOMS.findIndex(r=>r.tower===room.tower);
  run.difficulty=['tower','forge','sky','tide','heart'].indexOf(room.tower);
}
export function expedition(seed,role='blade') {
  if(!Object.hasOwn(ROLES,role))throw Error('Unknown role');
  const run=newRun(seed,{},'company');
  Object.assign(run,{position:0,company:[],fallsHere:0,bonus:false});
  equipLife(run,role);locate(run);
  return run;
}
export function recordLife(run,stats=lifeStats(run)) {
  return {role:run.role,vigor:run.vigor,relics:{...run.relics},stats:{...stats},origin:run.position};
}
export function practice() {
  const run=expedition(1212,'blade');
  run.position=1;locate(run);
  for(const [role,relics] of [['ward',{heart:1}],['chime',{reach:1}]]){
    run.company.push(recordLife({...run,role,relics}));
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
  if(run.phase!=='inherit'||!Object.hasOwn(ROLES,role))return false;
  equipLife(run,role);run.phase='battle';return true;
}
export function loot(run) {
  const options=gearIds.filter(key=>(run.relics[key]||0)<RELICS[key].max);
  return shuffled(options,random(run.seed^Math.imul(run.position+1,785347))).slice(0,3);
}
export function advanceRoom(run,item) {
  if(run.phase!=='reward')return false;
  const options=loot(run);
  if(options.length?!options.includes(item):item!=='rest')return false;
  const previous=lifeStats(run).hp;
  if(options.length)run.relics[item]=(run.relics[item]||0)+1;
  run.hp+=lifeStats(run).hp-previous;
  run.position++;run.phase='battle';run.fallsHere=0;run.bonus=false;locate(run);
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
  const run=Object.assign(expedition(r.seed,build.role),build);
  for(const key of ['position','fallsHere','ticks','kills','echoKills','crosscuts','cleanRooms'])run[key]=whole(r[key]);
  run.phase=r.phase;run.bonus=r.bonus===true;run.company=r.company.map(readCompanion).filter(Boolean);
  if(run.phase==='inherit'&&!run.company.length)return null;
  run.hp=clamp(whole(r.hp),1,lifeStats(run).hp);
  locate(run);return run;
}
