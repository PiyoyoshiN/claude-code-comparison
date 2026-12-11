import {REWIND_TICKS} from '../engine.mjs';
import {dist,angleTo} from '../content/math.mjs';
import {shielded} from '../mechanics/index.mjs';

// The reference player reads the arena and sends the same movement, aim, attack
// and rewind inputs as the browser. No position, recording or objective is injected.
function passable(a,z,props){
  const x=z.x-a.x,y=z.y-a.y,d=x*x+y*y;
  return props.every(o=>{
    const t=d?Math.min(1,Math.max(0,((o.x-a.x)*x+(o.y-a.y)*y)/d)):0;
    return Math.hypot(a.x+x*t-o.x,a.y+y*t-o.y)>=o.r+6;
  });
}
function navigate(b,goal){
  const p=b.player;
  if(passable(p,goal,b.plan.props))return goal;
  // Visibility graph around the solid pedestals. Extra clearance accounts for
  // the eight directions available on the keyboard.
  const nodes=[p,goal];
  for(const o of b.plan.props)for(let i=0;i<8;i++){
    const angle=i*Math.PI/4;nodes.push({x:o.x+Math.cos(angle)*(o.r+13),y:o.y+Math.sin(angle)*(o.r+13)});
  }
  const cost=nodes.map(()=>Infinity),first=[],pending=new Set(nodes.keys());cost[0]=0;
  while(pending.size){
    let at=-1;for(const i of pending)if(at<0||cost[i]<cost[at])at=i;
    if(!Number.isFinite(cost[at])||at===1)break;
    pending.delete(at);
    for(const i of pending){
      const a=nodes[at],z=nodes[i],next=cost[at]+dist(a,z);
      if(next<cost[i]&&passable(a,z,b.plan.props)){cost[i]=next;first[i]=at?first[at]:i;}
    }
  }
  return nodes[first[1]]||goal;
}
export function movement(b,goal){
  if(!goal||dist(b.player,goal)<3)return {x:0,y:0};
  const to=navigate(b,goal),angle=Math.round(angleTo(b.player,to)/(Math.PI/4))*Math.PI/4;
  return {x:Math.round(Math.cos(angle)),y:Math.round(Math.sin(angle))};
}
function opponent(b){
  const visible=b.enemies.filter(e=>e.alive&&e.mode!=='portal');
  return visible.sort((a,z)=>Number(shielded(b,a))-Number(shielded(b,z))||dist(b.player,a)-dist(b.player,z))[0];
}
function tickToward(b,goal,attack=true,evade=false){
  const e=opponent(b), input={...movement(b,goal),attack};
  if(e)input.aim=angleTo(b.player,e);
  if((evade||b.lockRewind&&b.final.left)&&!b.player.dashCd&&!b.player.inv){
    input.dash=b.bolts.some(z=>Math.hypot(z.x+Math.cos(z.angle)*z.speed*.11-b.player.x,z.y+Math.sin(z.angle)*z.speed*.11-b.player.y)<15)
      || b.enemies.some(z=>z.alive&&z.mode==='lunge'&&dist(z,b.player)<28);
  }
  b.tick(input);
}
function play(b,goal,ticks){
  for(let i=0;i<ticks&&b.phase==='active';i++)tickToward(b,goal);
}
function record(b,goal){
  if(b.phase!=='active')return;
  play(b,goal,260);
  if(b.phase==='advance'||b.phase==='clear')return;
  if(b.phase!=='active')throw Error('Could not record at '+JSON.stringify(goal));
  b.tick({attack:true,rewind:true});
  for(let i=0;i<REWIND_TICKS;i++)b.tick();
}
function until(b,goal,predicate,limit){
  for(let t=0;t<limit && !predicate() && b.phase==='active';t++)tickToward(b,goal);
  if(!predicate())throw Error('Unsolved at '+JSON.stringify(goal)+' player '+JSON.stringify([b.player.x,b.player.y,b.player.hp])+' age '+b.age);
}
function duel(b){
  for(let t=0;t<6500&&b.phase==='active';t++){
    const e=opponent(b);
    if(!e){tickToward(b,{x:224,y:176});continue;}
    const a=angleTo(e,b.player),range=dist(e,b.player),turn=Math.sin(b.age/95)>=0?1:-1;
    let target=e;
    if(range<=58){
      const step=range<28?.9:.53;
      target={x:e.x+48*Math.cos(a+step*turn),y:e.y+48*Math.sin(a+step*turn)};
      if(e.kind==='smith'){
        if(e.mode==='hunt'&&range>22)target=e;
        else if(e.mode!=='hunt')target={x:e.x-16*Math.cos(e.angle),y:e.y-16*Math.sin(e.angle)};
      }
    }
    tickToward(b,target,true,b.room.guardian&&!!b.plan.arena);
  }
  if(!['advance','clear'].includes(b.phase))throw Error('Combat '+b.phase+' age '+b.age+' hp '+b.player.hp+' foes '+JSON.stringify(b.enemies.filter(e=>e.alive).map(e=>[e.kind,e.hp,Math.round(e.x),Math.round(e.y)])));
}
function solveSection(b){
  if(b.restBell){until(b,b.restBell,()=>b.rested,200);return;}
  if(b.final?.form===2){
    const patrol=[{x:70,y:202},{x:70,y:58},{x:375,y:58},{x:375,y:202}];let next=0;
    while(b.age<3000&&b.phase==='active'){
      if(dist(b.player,patrol[next])<7)next=(next+1)%patrol.length;
      tickToward(b,patrol[next]);
    }
    until(b,b.final.bell,()=>b.final.done,260);return;
  }
  if(b.final?.form===1){
    record(b,b.final.trap);until(b,b.final.lever,()=>b.final.trapped>0,245);
  }else if(b.final?.form===0){
    const points=b.chimes.targets.map(i=>b.chimes.nodes[i]);
    record(b,points[0]);record(b,points[1]);until(b,points[2],()=>b.chimes.done,240);
  }else{
    const chime=b.room.optionalChimes?null:b.chimes;
    const left=b.hold?.lever||b.sync?.nodes[0]||chime?.nodes[0]||b.axes?.nodes[0];
    if(left)record(b,left);
    if(b.light)record(b,b.light.mirror);
    if(b.axes)record(b,b.axes.nodes[1]);
    if(b.phase!=='active')return;
    if(b.room.guardian&&b.plan.plates.length){record(b,b.plan.plates[0]);until(b,b.plan.plates[1],()=>b.resonance.used,225);}
    if(b.axes)until(b,b.axes.nodes[2],()=>b.axes.done,230);
    if(b.sync||chime){
      const right=b.sync?.nodes[1]||chime.nodes.at(-1);
      until(b,right,()=> (!b.sync||b.sync.done)&&(!chime||b.chimes.done),250);
    }
    if(b.hold)until(b,b.hold.wheel,()=>b.hold.done,240);
    if(b.light)until(b,b.light.crystal,()=>b.light.done,230);
  }
  duel(b);
}
export function solveRoom(b){
  do{
    if(b.phase==='advance')b.tick();
    try{solveSection(b);}catch(error){throw Error(b.room.name+' / '+b.room.station+' — '+error.message);}
  }while(b.phase==='advance');
}
