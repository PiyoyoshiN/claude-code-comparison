import {mechanism,near,point,stationPoint,solved} from './common.mjs';
import {FRAME} from '../content/math.mjs';
export function createChimes(nodes,targets,label){return {label,nodes,targets,notes:new Map(),flashes:[],done:false};}
export function chimeAct(b,s,p,id){
  if(s.done||!(p.flags&FRAME.swing))return;
  const i=s.nodes.findIndex(n=>near(n,p,17));if(i<0)return;
  s.notes.set(id,{i,t:b.age});if((s.flashes[i]??-99)<b.age-10){s.flashes[i]=b.age;b.event('note',{index:i%3,pan:(p.x-224)/224});}
}
export function chimeTick(b,s){
  const lit=new Set([...s.notes.values()].filter(n=>b.age-n.t<65+b.stats.window).map(n=>n.i));
  if(s.targets.every(i=>lit.has(i)))solved(b,s);
}
export const chimes=mechanism(b=>{
  b.chimes=createChimes([stationPoint(b,148,160),stationPoint(b,300,160)],[0,1],'二重奏');
},(b,p,e,id)=>chimeAct(b,b.chimes,p,id),b=>{
  const was=b.chimes.done;chimeTick(b,b.chimes);
  if(!was&&b.chimes.done&&b.room.optionalChimes){b.bolts.length=0;for(const e of b.enemies)if(e.alive&&e.mode!=='portal'){b.strike(e,8,true,0);e.stunned=60;}}
},b=>b.room.optionalChimes||b.chimes.done);
export const rest=mechanism(b=>{
  b.restBell=point(224,135);b.rested=false;b.restChord=createChimes([point(148,160),point(300,160)],[0,1],'休憩の合奏');
},(b,p,echo,id)=>{chimeAct(b,b.restChord,p,id);if(!echo&&(p.flags&FRAME.swing)&&near(p,b.restBell)){b.rested=true;b.event('heal');}},b=>chimeTick(b,b.restChord),b=>b.rested);
