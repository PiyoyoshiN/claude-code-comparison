import {dist,angleTo} from '../content/math.mjs';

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
