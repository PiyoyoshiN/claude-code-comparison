import {dist,angleTo,FRAME} from '../content/math.mjs';
import {floorPoint} from '../content/arenas.mjs';
export const consumeTicks=(kind,relics)=>(kind==='greater'?41:66)+(relics.hush?30:0);
export function echoHunter(b,e){
  if(e.kind!=='eater' && e.kind!=='greater')return false;
  const g=b.echoes.filter(g=>g.pose&&!g.stolen&&!g.erased).sort((a,z)=>dist(e,a.pose)-dist(e,z.pose))[0];
  if(!g){
    e.consume=0;e.mode='hunt';
    const anchor=b.plan.spawns.find(s=>s.id===e.id)||e;
    const a=(b.age+e.variant)/125,target={x:anchor.x+24*Math.cos(a),y:anchor.y+17*Math.sin(a)};
    e.angle=angleTo(e,target);b.walk(e,e.angle,e.speed*.45);return true;
  }
  e.mode='hunt';e.angle=angleTo(e,g.pose);
  if(dist(e,g.pose)>14){e.consume=0;b.walk(e,e.angle,e.speed);return true;}
  if(++e.consume>=consumeTicks(e.kind,b.run.relics)){
    b.effect('alarm',g.pose.x,g.pose.y,22,{radius:16});g.erased=true;g.pose=null;e.consume=0;b.event('erased');
  }
  return true;
}
export function copyEnemy(b,e){
  if(e.kind!=='shade')return false;
  const source=b.echoes.find(g=>!g.erased)?.tape;
  if(!source)return false;
  const p=source.at((b.age-e.at)%source.length);if(!p)return false;
  if(b.plan.arena)Object.assign(p,floorPoint(b.plan.arena,p.x,p.y,e.r));
  e.x=p.x;e.y=p.y;e.angle=p.angle;e.mode='hunt';
  if(p.flags&FRAME.swing){b.effect('enemySlash',p.x,p.y-5,11,{angle:p.angle});if(dist(p,b.player)<25)b.hurt(1,{id:e.id,kind:e.kind,attack:'copy',x:p.x,y:p.y});}
  return true;
}
