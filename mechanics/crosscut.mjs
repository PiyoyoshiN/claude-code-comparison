import {FRAME,clamp,dist,angleTo} from '../content/math.mjs';
import {mechanism} from './common.mjs';

const contact=12;
export const CROSS_REACH=40;
const ally=g=>!!g.pose&&!g.stolen&&!g.erased;

// Intersect the two movements in relative coordinates. Starting on the same
// tile, or a guest jumping to the beginning of its tape, is not a crossing.
function crossing(from,to,g){
  if(!ally(g)||!g.previousPose||dist(g.previousPose,g.pose)>13)return null;
  const x=from.x-g.previousPose.x,y=from.y-g.previousPose.y;
  if(x*x+y*y<=contact*contact)return null;
  const dx=to.x-g.pose.x-x,dy=to.y-g.pose.y-y,length=dx*dx+dy*dy;
  if(!length)return null;
  const t=clamp(-(x*dx+y*dy)/length,0,1);
  return (x+dx*t)**2+(y+dy*t)**2<=contact*contact?t:null;
}
export function nearbyPartner(b){
  if(!b.crosscut||b.player.dashCd||b.final?.joined)return null;
  let closest=null,distance=50;
  for(const g of b.echoes)if(ally(g)){
    const d=dist(b.player,g.pose);
    if(d>contact && d<distance){closest=g;distance=d;}
  }
  return closest;
}
export const crosscut=mechanism(b=>{b.crosscut={spent:false};},undefined,b=>{
  const p=b.player;
  if(p.flags&FRAME.dashStart)b.crosscut.spent=false;
  if(!(p.flags&FRAME.dashing)||b.crosscut.spent||b.final?.joined||b.tape.length<2)return;
  const from=b.tape.at(b.tape.length-2);
  if(dist(from,p)<.5)return;
  let chosen=null,first=Infinity;
  for(const g of b.echoes){
    const t=crossing(from,p,g);
    if(t!==null && t<first){chosen=g;first=t;}
  }
  if(!chosen)return;
  b.crosscut.spent=true;
  const center={x:(p.x+chosen.pose.x)/2,y:(p.y+chosen.pose.y)/2};
  let hits=0,parries=0;
  for(const e of b.enemies){
    if(!e.alive||e.mode==='portal'||dist(center,e)>CROSS_REACH+e.r)continue;
    const hp=e.hp;b.strike(e,b.stats.power+2,false,angleTo(center,e));
    if(e.hp<hp){hits++;if(!e.major)e.stunned=Math.max(e.stunned,10);}
  }
  for(const bolt of b.bolts)if(!bolt.dead&&dist(center,bolt)<=CROSS_REACH){
    bolt.dead=true;parries++;b.effect('hit',bolt.x,bolt.y,8,{echo:true});
  }
  b.run.crosscuts++;
  b.effect('crosscut',center.x,center.y,24,{angle:p.dashAngle});
  b.event('crosscut',{hits,parries});
});
