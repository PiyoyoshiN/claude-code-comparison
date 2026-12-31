import {TAU,random,clamp} from '../content/math.mjs';
import {roleArt} from './roles.mjs';
import {layers,seed} from './arrival-fx.mjs';

// Positions in the existing guardian portraits, measured at the clock or eyes.
// The final guardian uses the first-form art from the combat HUD.
const portraits={
  tower:[.51,.37],forge:[.53,.23],sky:[.48,.48],tide:[.505,.245],heart:[.52,.44]
};
function image(file){
  const bitmap=new Image();
  bitmap.src=new URL('../assets/company/'+file,import.meta.url);
  return bitmap;
}
export function loadPortrait(tower){
  const face=new Image();
  face.src=roleArt(tower==='heart'?'lord-1':'guardian-'+tower);
  return {face,impact:tower==='tower'?null:image('impact-'+tower+'.png')};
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
function flare(c,ink,opacity){
  c.save();c.globalAlpha*=opacity;
  const glow=c.createRadialGradient(0,0,0,0,0,62);
  glow.addColorStop(0,'#fffbef');glow.addColorStop(.15,ink+'cc');glow.addColorStop(1,ink+'00');
  c.fillStyle=glow;c.fillRect(-62,-62,124,124);
  c.scale(3,.11);c.fillRect(-62,-62,124,124);c.restore();
}
function burst(c,img,t,tile,x,y,span,alpha){
  if(!img?.naturalWidth||t<0||t>=1)return;
  const cols=img.naturalWidth/tile,i=Math.floor(t*cols*img.naturalHeight/tile);
  c.save();c.globalAlpha*=alpha;
  c.drawImage(img,i%cols*tile,Math.floor(i/cols)*tile,tile,tile,x-span/2,y-span/2,span,span);
  c.restore();
}
export function paintArrival(canvas,{face,impact},tower,accent,t){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const scale=Math.min(2,devicePixelRatio||1,1440/w);
  if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(h*scale)){
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  }
  const c=canvas.getContext('2d');
  c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,w,h);
  const [fx,fy]=portraits[tower],lord=tower==='heart';
  const cx=w*.49,cy=h*(tower==='sky'?.49:.405);
  // Keep the subject still. The rings, glints and afterimages each move on
  // their own track around it. Avoid stretching the face on phone rotation.
  if(face.naturalWidth){
    const s=lord?Math.min(w*.95,h*1.37)/face.naturalWidth:
      Math.max(1.08*w/face.naturalWidth,1.08*h/face.naturalHeight);
    const iw=face.naturalWidth*s,ih=face.naturalHeight*s;
    const y=lord?cy-ih*fy:clamp(cy-ih*fy,h-ih*.973,-ih*.027);
    if(!lord)c.drawImage(face,cx-iw*fx,y,iw,ih);
    c.translate(cx,y+ih*fy);
    const unit=Math.min(w*.85,h*1.32)/512;c.scale(unit,unit);
    c.globalCompositeOperation='lighter';dial(c,t,accent);
    if(lord){
      burst(c,impact,(t-.16)/.9,70,0,0,498,.76);
      c.globalCompositeOperation='source-over';c.drawImage(face,-iw*fx/unit,-ih*fy/unit,iw/unit,ih/unit);
    }
  }else{
    c.translate(cx,cy);c.scale(h/420,h/420);dial(c,t,accent);
  }
  c.globalCompositeOperation='lighter';
  halo(c,t,accent);
  if(tower==='sky'){
    burst(c,impact,(t-.12)/2.16,96,0,0,451,.86);
    flare(c,accent,.12+.82*Math.exp(-(((t-.82)*4)**2)));
  }else if(tower==='tide'){
    burst(c,impact,(t-.18)/1.52,96,-119,118,290,.72);
    burst(c,impact,(t-.37)/1.52,96,121,118,290,.72);
  }else if(tower==='forge'){
    burst(c,impact,(t-.21)/.73,96,-96,94,237,.93);
    burst(c,impact,(t-.41)/.75,96,107,76,248,.86);
  }else if(tower==='tower')flare(c,accent,.5*Math.exp(-(((t-.38)*6)**2)));
  c.globalCompositeOperation='source-over';
}
