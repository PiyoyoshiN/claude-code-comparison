import {dist} from '../content/math.mjs';
export const near=(a,b,r=19)=>!!a&&dist(a,b)<=r;
export const point=(x,y)=>({x,y});
export function stationPoint(b,x,y){
  const dir=b.room.direction||0;
  if(dir===1)return point(448-x,y);
  if(dir===2)return point(x,255-y);
  return point(x,y);
}
export function solved(b,state){
  if(state.done)return;
  state.done=true;b.shake=2;b.effect('resonance',state.x??224,state.y??130,30,{radius:80,echo:true});
  if(b.run.relics.choir)b.player.hp=Math.min(b.stats.hp,b.player.hp+1);
  b.event('unsealed',{label:state.label});
}
export function mechanism(setup,onAct=()=>{},onTick=()=>{},isCleared=()=>true) {return {setup,onAct,onTick,isCleared};}
export function actors(b){return [b.player,...b.echoes.map(g=>g.pose).filter(Boolean)];}
export const waiting=state=>!!state&&!state.done;
