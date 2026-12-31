import {TAU,random} from '../content/math.mjs';
import {roleArt} from './roles.mjs';
import {layers,seed} from './arrival-fx.mjs';

// Only the final guardian uses a portrait, from the first-form combat HUD.
export function loadPortrait(){
  const face=new Image(),impact=new Image();
  face.src=roleArt('lord-1');
  impact.src=new URL('../assets/company/impact-heart.png',import.meta.url);
  return {face,impact};
}

function sample(curve,t){
  for(let i=1;i<curve.length;i++){
    const [b,y]=curve[i];
    if(t<=b){
      const [a,x]=curve[i-1];
      return x+(y-x)*(t-a)/(b-a);
    }
  }
  return curve.at(-1)[1];
}
// Bake only the birth parameters. The clock is local to the cut, independent
// of live combat time, frame rate, and the random stream that draws rewards.
function sparks(){
  const rng=random(seed),pick=([a,b])=>a+(b-a)*rng(),result=[];
  for(const layer of layers)for(const [time,count] of layer.bursts){
    for(let i=0;i<count;i++){
      const angle=rng()*TAU,r=layer.radius*Math.sqrt(layer.inner**2+(1-layer.inner**2)*rng());
      const travel=angle+(layer.direction==='tangent'?TAU/4:0),v=pick(layer.speed);
      result.push({layer,time,life:pick(layer.life),size:pick(layer.size),color:layer.colors[+(rng()>.5)],
        x:Math.cos(angle)*r,y:Math.sin(angle)*r,dx:v*Math.cos(travel),dy:v*Math.sin(travel),
        angle:layer.sprite==='line'?travel:pick(layer.rotation)*TAU/360,spin:pick(layer.spin)*TAU/360});
    }
  }
  return result;
}
let particles;
export function halo(c,t,accent){
  particles??=sparks();
  for(const p of particles){
    const age=t-p.time,u=age/p.life;
    if(u<0||u>=1)continue;
    const l=p.layer,size=p.size*sample(l.scale,u),width=size*l.aspect;
    c.save();c.translate(p.x+p.dx*age,p.y+p.dy*age);c.rotate(p.angle+p.spin*age);
    c.globalAlpha*=l.alpha*sample(l.fade,u);
    const ink=l.id==='cinders'||l.id==='toll'?accent:p.color;
    c.fillStyle=c.strokeStyle=ink;
    if(l.sprite==='ring'){
      c.beginPath();c.arc(0,0,size/2,0,TAU);c.lineWidth=2.4;c.stroke();
    }else if(l.sprite==='glow'){
      const glow=c.createRadialGradient(0,0,0,0,0,size/2);
      glow.addColorStop(0,ink);glow.addColorStop(.32,ink+'aa');glow.addColorStop(1,ink+'00');
      c.fillStyle=glow;c.fillRect(-size/2,-size/2,size,size);
    }else{
      c.beginPath();c.moveTo(-width/2,0);c.lineTo(0,-size/2);
      c.lineTo(width/2,0);c.lineTo(0,size/2);c.closePath();c.fill();
    }
    c.restore();
  }
}
function dial(c,t,color){
  c.save();c.rotate(t*.13);
  c.lineWidth=1.1;c.strokeStyle=color;c.fillStyle=color;c.globalAlpha*=.56;
  c.beginPath();c.arc(0,0,177,0,TAU);c.stroke();
  for(let i=0;i<60;i++){
    c.rotate(TAU/60);
    c.fillRect(-.8,180,1.6,i%5===0?11:4);
    if(i%15===0){
      c.save();c.translate(0,198);c.rotate(TAU/8);c.fillRect(-3,-3,6,6);c.restore();
    }
  }
  c.restore();
}
function burst(c,img,t,tile,x,y,span,alpha){
  if(!img?.naturalWidth||t<0||t>=1)return;
  const cols=img.naturalWidth/tile,i=Math.floor(t*cols*img.naturalHeight/tile);
  c.save();c.globalAlpha*=alpha;
  c.drawImage(img,i%cols*tile,Math.floor(i/cols)*tile,tile,tile,x-span/2,y-span/2,span,span);
  c.restore();
}
export function paintArrival(canvas,{face,impact},accent,t){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const scale=Math.min(2,devicePixelRatio||1,1440/w);
  if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(h*scale)){
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  }
  const c=canvas.getContext('2d');
  c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,w,h);
  const cx=w*.49,cy=h*.405;
  if(face.naturalWidth){
    const s=Math.min(w*.95,h*1.37)/face.naturalWidth;
    const iw=face.naturalWidth*s,ih=face.naturalHeight*s;
    c.translate(cx,cy);
    const unit=Math.min(w*.85,h*1.32)/512;c.scale(unit,unit);
    c.globalCompositeOperation='lighter';dial(c,t,accent);
    burst(c,impact,(t-.16)/.9,70,0,0,498,.76);
    c.globalCompositeOperation='source-over';c.drawImage(face,-iw*.52/unit,-ih*.44/unit,iw/unit,ih/unit);
  }else{
    c.translate(cx,cy);c.scale(h/420,h/420);dial(c,t,accent);
  }
  c.globalCompositeOperation='lighter';
  halo(c,t,accent);
  c.globalCompositeOperation='source-over';
}
