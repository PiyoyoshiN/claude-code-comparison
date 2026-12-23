import {TAU,W,H,random} from '../content/math.mjs';

// The sprite sheet is a one-shot at 20 fps, exported from ParticleFX Studio.
let burst;
export function prepareStars(){
  if(burst)return;
  burst=new Image();burst.src=new URL('../assets/company/goldwing.png',import.meta.url);
}
const {sin,cos,round}=Math;
function pixel(c,x,y,w,h,ink){c.fillStyle=ink;c.fillRect(round(x),round(y),w,h);}
function sparkle(c,x,y,r,ink){
  pixel(c,x-r,y,2*r+1,1,ink);pixel(c,x,y-r,1,2*r+1,ink);
  pixel(c,x,y,1,1,'#fffdea');
}
function halo(c,x,y,r,ink){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,ink);g.addColorStop(1,ink.slice(0,7)+'00');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
const rng=random(85398);
const dust=Array.from({length:49},()=>[rng()*W,rng()*H,rng()*TAU]);
export function starFloor(c,t,reduced){
  c.save();
  const time=reduced?0:t;
  c.globalCompositeOperation='lighter';
  for(const [x,y,a] of dust){
    const shimmer=.5+.5*sin(a+time*.058);
    c.globalAlpha=.25+.55*shimmer;
    const px=(x+time*.055)%W,py=(y+H-time*.12%H)%H;
    if(shimmer>.83)halo(c,px,py,6,'#fbb46170');
    sparkle(c,px,py,shimmer>.93?2:shimmer>.65?1:0,'#fcd98b');
  }
  c.restore();
}

function wing(c,side,beat){
  c.save();c.scale(side,1);c.translate(4,0);c.rotate(beat*.63);
  const feather=['#9b4a20','#e68c27','#ffc858','#fff2b0'];
  for(let i=0;i<4;i++){
    const x=3-i,y=-6+i*3;
    pixel(c,x,y,10-i*2,4,'#4a271f');
    pixel(c,x,y,9-i*2,3,feather[3-i]);
    pixel(c,x+7-i*2,y-1,3,2,'#ffffc9');
  }
  c.restore();
}
function goldwing(c,e,t){
  const beat=sin(t*.36),outline='#512727',brass='#ffbc32',light='#fff8b0';
  halo(c,0,0,21,'#ffb121bc');
  for(const s of [-1,1])wing(c,s,beat);
  pixel(c,-5,-7,10,13,outline);pixel(c,-7,-5,14,10,outline);
  pixel(c,-4,-6,8,12,brass);pixel(c,-6,-4,12,8,'#f09a23');
  pixel(c,-3,-3,8,7,light);pixel(c,-2,-7,5,2,light);
  pixel(c,-3,-8,6,1,outline);pixel(c,-2,-11,1,4,brass);pixel(c,1,-11,1,4,brass);
  pixel(c,-2,-11,4,1,light);
  pixel(c,1,-3,3,4,outline);pixel(c,2,-3,1,1,'#fff');
  pixel(c,5,-1,4,2,outline);pixel(c,5,-2,3,2,'#ff6d23');
  pixel(c,-6,4,12,2,outline);pixel(c,-6,4,12,1,light);
  pixel(c,round(2*beat)-1,6,3,2,brass);
  sparkle(c,-10+beat*3,-9,2,'#ffda72');sparkle(c,10,-6-beat*4,1,'#fff8ce');
}

function memory(c,e,t){
  const lit=e.mode==='tell',edge=lit?'#ffdfb0':'#dfdbff';
  halo(c,0,0,20,lit?'#ce6af4bd':'#9570eff0');
  for(let i=0;i<5;i++){
    const x=i*3-6,dy=round(2*sin(.17*t+i));
    pixel(c,x,2,3,6+dy,'#7562be');
    pixel(c,x,3,2,6+dy,'#b9aeff');pixel(c,x,8+dy,1,2,edge);
  }
  for(let j=0;j<13;j++){
    const half=Math.min(7,3+j,15-j);
    pixel(c,-half,j-9,2*half+1,1,edge);
    pixel(c,-half+1,j-9,2*half-1,1,j<3?'#c4c0fc':'#8982d7');
  }
  pixel(c,-3,-5,8,7,'#362355');pixel(c,-4,-3,10,4,'#362355');
  pixel(c,-2,-3,2,3,edge);pixel(c,3,-3,2,3,edge);
  pixel(c,-6,3,12,2,'#8770d5');
  for(const s of [-1,1])pixel(c,s*(lit?9:7)-1,lit?-2:3,3,3,edge);
  sparkle(c,1,4,lit?3:1,'#f8c5ff');
  c.beginPath();c.ellipse(0,-11,6,1.8,0,0,TAU);c.lineWidth=.8;c.strokeStyle='#ffde9d';c.stroke();
}
export function drawVisitor(c,e,t,reduced){
  const bird=e.kind==='goldwing',time=reduced?0:t+e.variant;
  c.save();c.translate(round(e.x),round(e.y));
  c.fillStyle='#05072580';c.beginPath();c.ellipse(0,1,e.r+1,2,0,0,TAU);c.fill();
  c.translate(0,-11+round(1.7*sin(time*.12)));c.scale(cos(e.angle)<0?-1:1,1);
  if(e.hit>2)c.filter='brightness(1.7)';
  if(bird)goldwing(c,e,time);else memory(c,e,time);
  c.restore();
}
export function drawStarBeam(c,start,end,p,casting){
  const x=start.x,y=start.y,u=end.x,v=end.y;
  c.save();
  c.lineCap='round';c.beginPath();c.moveTo(x,y);c.lineTo(u,v);
  c.lineWidth=6;c.strokeStyle=casting?'#f350743d':'#dc97ffbc';c.stroke();
  c.lineWidth=casting?1.25:2;c.strokeStyle=casting?(p>.7?'#ffdf87':'#ff9178'):'#fff7fe';
  if(casting)c.setLineDash([3,2]);c.stroke();
  for(let i=1;i<=5;i++){
    const k=i/5;
    sparkle(c,x+(u-x)*k,y+(v-y)*k,casting?1+Number(k<=p):3,'#fff5be');
  }
  c.restore();
}
export function drawStarBurst(c,f,reduced){
  const frame=Math.min(15,Math.floor(16*(1-f.left/f.duration)));
  if(!burst?.naturalWidth||reduced){sparkle(c,f.x,f.y,4,'#ffdb7c');return;}
  c.save();c.globalCompositeOperation='lighter';
  c.drawImage(burst,frame%4*96,Math.floor(frame/4)*96,96,96,f.x-33,f.y-33,66,66);
  c.restore();
}
