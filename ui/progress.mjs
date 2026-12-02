import {Battle,Tape,newRun} from '../engine.mjs';
import {FLOORS,ROOMS,roomsFor,roomFor,capFor} from '../content/rooms.mjs';
import {TOWERS,towerById,isOpen} from '../content/towers.mjs';
import {RELICS,LEGACY} from '../content/relics.mjs';
export const SAVE_KEY='afterbell.belfry.save.v1';
const firstRelics=['edge','heart','reach','tempo','glide','spark','split','siphon'];
const integer=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)?Math.max(0,Math.min(n,max)):0;
const counts=(raw,defs)=>Object.fromEntries(Object.entries(defs).map(([id,d])=>[id,integer(raw?.[id],d.max??d.costs.length)]));
const quality={S:3,A:2,B:1};
export function freshMeta(){return {bank:0,best:0,wins:0,loops:0,scoreBest:0,scoreWins:0,scoreFastest:0,marks:{},sound:true,last:null,
  clears:[],shortcuts:{},ranks:{},inverseRanks:{},metrics:{},inscriptions:[],found:[...firstRelics],carry:'edge',assist:false,inverse:false,ending:false,inverseWins:0,memorial:null};}
function readSlot(saved,route){
  const r=saved?.run;
  if(!r||!Number.isInteger(r.seed)||!Array.isArray(saved.tapes))return null;
  const run=newRun(r.seed,counts(r.marks,LEGACY),route);
  run.tower=Object.hasOwn(towerById,r.tower)?r.tower:'tower';
  const rooms=roomsFor(run);
  if(!Number.isInteger(r.floor)||r.floor<0||r.floor>=rooms.length)return null;
  if(!['battle','choice','interlude'].includes(r.phase)||(r.phase!=='battle'&&r.floor===rooms.length-1))return null;
  Object.assign(run,{floor:r.floor,phase:r.phase,relics:counts(r.relics,RELICS),form:integer(r.form,2),assist:!!r.assist,inverse:!!r.inverse,
    step:integer(r.step,rooms[r.floor].circuits?.length||0),
    archive:(Array.isArray(r.archive)?r.archive:[]).filter(x=>typeof x?.data==='string'&&['S','A','B'].includes(x.rank)).slice(0,5),
    difficulty:integer(r.difficulty,2),lastRank:['S','A','B'].includes(r.lastRank)?r.lastRank:null});
  for(const k of ['rewinds','kills','echoKills','crosscuts','ticks','earned','roomTicks','roomRewinds','roomDeaths'])run[k]=integer(r[k]);
  run.loggedRoomTicks=integer(r.loggedRoomTicks,run.roomTicks);
  run.loggedRoomRewinds=integer(r.loggedRoomRewinds,run.roomRewinds);
  return {run,tapes:saved.tapes.filter(t=>typeof t==='string').slice(-capFor(run))};
}
export function readSave(raw){
  const meta=freshMeta(),slots={tower:null,score:null};if(!raw||![1,2].includes(raw.version))return {meta,slots};
  const m=raw.meta||{};
  for(const k of ['bank','best','wins','loops','scoreBest','scoreWins','scoreFastest','inverseWins'])meta[k]=integer(m[k]);
  meta.marks=counts(m.marks,LEGACY);meta.sound=m.sound!==false;meta.assist=!!m.assist;meta.ending=!!m.ending;meta.inverse=meta.ending&&!!m.inverse;
  if(m.last)meta.last=Object.fromEntries(['ticks','rewinds','echoKills'].map(k=>[k,integer(m.last[k])]));
  meta.clears=TOWERS.filter(t=>m.clears?.includes(t.id)||(raw.version===1&&t.id==='tower'&&meta.wins)).map(t=>t.id);
  meta.found=Object.keys(RELICS).filter(id=>firstRelics.includes(id)||m.found?.includes(id));meta.carry=meta.found.includes(m.carry)?m.carry:'edge';
  const lost=m.memorial;
  if(lost&&ROOMS.some(room=>room.id===lost.room)&&Array.isArray(lost.tapes))meta.memorial={room:lost.room,tapes:lost.tapes.filter(data=>typeof data==='string').slice(-5)};
  for(const t of TOWERS){const n=integer(m.shortcuts?.[t.id]);if(t.shortcuts.includes(n))meta.shortcuts[t.id]=n;}
  for(const room of ROOMS){
    for(const k of ['ranks','inverseRanks'])if(quality[m[k]?.[room.id]])meta[k][room.id]=m[k][room.id];
    if(m.inscriptions?.includes(room.id))meta.inscriptions.push(room.id);
    if(m.metrics?.[room.id]){const v=m.metrics[room.id];meta.metrics[room.id]=Object.fromEntries(['wins','deaths','ticks','echoes','attempts','fastest','assisted'].map(k=>[k,integer(v[k])]));}
  }
  slots.tower=readSlot(raw.slot,'tower');slots.score=readSlot(raw.scoreSlot,'score');return {meta,slots};
}
export function loadSave(){try{return readSave(JSON.parse(localStorage.getItem(SAVE_KEY)));}catch{return readSave(null);}}
export function createExpedition(meta,id,start,seed){
  if(!isOpen(id,meta.clears))throw Error('This tower is still locked');
  const run=newRun(seed,meta.marks);run.tower=id;run.inverse=meta.inverse;run.assist=meta.assist;
  run.floor=towerById[id].shortcuts.includes(start)&&start<=(meta.shortcuts[id]||0)?start:0;
  run.difficulty=Math.max(0,['forge','sky','tide'].indexOf(id));
  if((!run.floor||run.marks.luggage)&&meta.found.includes(meta.carry))run.relics[meta.carry]=1;
  return run;
}
export function battleFor(run,tapes=[]){
  let guests=[];
  if(roomFor(run).guardian){
    const selected=(run.archive||[]).slice(0,run.form===2?5:1);
    for(const r of selected){try{guests.push(Tape.decode(r.data));}catch{/* Drop only this damaged fragment. */}}
  }
  return new Battle(run,tapes,guests);
}
export function fallenTapes(meta,run){
  if(run.route==='score'||meta.memorial?.room!==roomFor(run).id)return [];
  const tapes=[];
  for(const data of meta.memorial.tapes.slice(-capFor(run))){try{tapes.push(Tape.decode(data));}catch{/* Ignore only the unreadable trace. */}}
  return tapes;
}
function retryTapes(b){
  if(b.lockRewind)return [];
  return [...b.tapes,b.tape].filter(t=>t.length).slice(-capFor(b.run)).map(t=>t.encode());
}
export function leaveEcho(meta,b,recordings=retryTapes(b)){
  if(b.run.route==='score'||b.final)return;
  meta.memorial={room:b.room.id,tapes:recordings};
}
export function retryCheckpoint(meta,b){
  const r=b.run;
  if(!b.lockRewind){r.rewinds++;r.roomRewinds++;meta.loops++;}
  r.roomDeaths++;
  measure(meta,b,false);
  if(meta.memorial?.room===b.room.id)meta.memorial=null;
  return {run:{...r,phase:'battle'},tapes:retryTapes(b)};
}
export function visit(meta,run){
  if(run.route==='score'){meta.scoreBest=Math.max(meta.scoreBest,run.floor+1);return;}
  const room=roomFor(run);meta.best=Math.max(meta.best,room.index+1);
  if(towerById[run.tower].shortcuts.includes(run.floor))meta.shortcuts[run.tower]=Math.max(meta.shortcuts[run.tower]||0,run.floor);
  if(!meta.inscriptions.includes(room.id))meta.inscriptions.push(room.id);
}
function rankRoom(b){
  const t=b.run.roomTicks/50,n=b.run.roomRewinds||0,expected=b.room.targetMinutes*60;
  const base=roomsFor(b.run)[b.run.floor];
  const voices=systems=>Number(systems.some(id=>['hold','sync','axes'].includes(id)||(id==='bell'&&base.tower!=='tower')))+Number(systems.includes('axes'))+Number(systems.includes('reflect'));
  const needed=base.mechanics.includes('finale')?3:base.mechanics.includes('plates')?Number(base.guardian):
    voices(base.mechanics)+base.circuits.reduce((sum,entry)=>sum+voices(entry[1].split(' ')),0);
  return t<=expected&&n<=needed+1?'S':t<=expected*1.65&&n<=needed+3?'A':'B';
}
// A short, unmodified excerpt of the actual play keeps five archived performers inexpensive.
function archiveTape(b,rank){
  const candidates=[b.tape,...b.tapes].filter(t=>t.length);
  if(!candidates.length)return;
  function sample(t){
    let best=0,score=-1;const width=900;
    for(let at=0;at<t.length;at+=width){
      let hits=0;for(let i=at;i<Math.min(t.length,at+width);i++)if(t.at(i).flags&1)hits++;
      if(hits>score){best=at;score=hits;}
    }
    return {t,best,score,width};
  }
  const part=candidates.map(sample).sort((a,z)=>z.score-a.score)[0], excerpt=new Tape();
  for(let i=part.best;i<Math.min(part.t.length,part.best+part.width);i++){const p=part.t.at(i);excerpt.add(p.x,p.y,p.angle,p.flags);}
  b.run.archive=[...b.run.archive.filter(x=>x.room!==b.room.id),{room:b.room.id,rank,data:excerpt.encode(),hits:part.score}]
    .sort((a,z)=>quality[z.rank]-quality[a.rank]||z.hits-a.hits).slice(0,5);
}
export function measure(meta,b,won){
  const r=b.run,id=b.room.id,rank=rankRoom(b);
  const m=meta.metrics[id]??={attempts:0,wins:0,ticks:0,deaths:0,echoes:0,fastest:0,assisted:0};
  m.attempts++;m.ticks+=Math.max(0,r.roomTicks-r.loggedRoomTicks);m.echoes+=Math.max(0,r.roomRewinds-r.loggedRoomRewinds);if(r.assist)m.assisted++;
  if(!won){m.deaths++;r.loggedRoomTicks=r.roomTicks;r.loggedRoomRewinds=r.roomRewinds;return;}
  m.wins++;m.fastest=m.fastest?Math.min(m.fastest,r.roomTicks):r.roomTicks;
  if(meta.memorial?.room===id)meta.memorial=null;
  const table=r.inverse?meta.inverseRanks:meta.ranks;
  r.lastRank=r.assist?null:rank;
  if(!r.assist&&quality[rank]>(quality[table[id]]||0))table[id]=rank;
  if(!b.room.guardian&&!b.room.rest)archiveTape(b,rank);
}
export function reward(meta,b){
  const r=b.run,guardian=b.room.guardian,earned=(guardian?5:b.room.rest?1:2)+(r.marks.crystal||0)+(r.relics.pearl||0);
  meta.bank+=earned;r.earned+=earned;
  if(guardian&&!meta.clears.includes(r.tower))meta.clears.push(r.tower);
  if(guardian&&r.tower==='heart'){meta.ending=true;if(r.inverse)meta.inverseWins++;}
  return earned;
}
export function exportMetrics(meta){
  return {version:2,tickRate:50,rooms:ROOMS.map(r=>({id:r.id,tower:towerById[r.tower].name,room:r.name,rank:meta.ranks[r.id]||null,inverseRank:meta.inverseRanks[r.id]||null,...(meta.metrics[r.id]||{})}))};
}
