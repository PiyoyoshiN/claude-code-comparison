import {ROLES} from './roles.mjs';
import {waveRadius} from './attacks.mjs';

const white='#ffffed',mint='#99ffdf',tau=Math.PI*2;
// Each texture faces right. Keep this order independent of the roster menu.
const cells=['blade','ward','chime','weaver','smith','archer','tide','conductor'];
const hands={blade:12,ward:14,chime:19,weaver:18,smith:6,archer:16,tide:16,conductor:16};
const widths=[18,24,26,24,26,33,37,28];
let missiles,impacts;
export function prepareAttackArt(){
  missiles=new Image();impacts=new Image();
  missiles.src=new URL('../assets/company/attacks.webp',import.meta.url);
  impacts.src=new URL('../assets/company/impacts.webp',import.meta.url);
}

function line(c,x,y,u,v,color,width=1){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
function ring(c,x,y,rx,ry,color,width=1){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);c.stroke();
}
function spark(c,x,y,r,color){
  c.beginPath();
  for(let i=0;i<8;i++){
    const a=i*tau/8,d=i%2?r*.24:r;
    c.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d);
  }
  c.closePath();c.fillStyle=color;c.fill();
}
function note(c,x,y,s,ink){
  c.fillStyle=ink;c.beginPath();c.ellipse(x,y,2*s,1.4*s,-.35,0,tau);c.fill();
  line(c,x+1.45*s,y,x+1.45*s,y-6*s,ink,s);
  line(c,x+1.45*s,y-6*s,x+4*s,y-4*s,ink,s);
}
function dial(c,r,hand,ink){
  ring(c,0,0,r,r,ink);
  for(let i=0;i<12;i++){
    const a=i*tau/12,dx=Math.cos(a),dy=Math.sin(a),len=i%3?1:2.4;
    line(c,dx*(r-len),dy*(r-len),dx*r,dy*r,ink,.85);
  }
  line(c,0,0,0,-r*.55,white,1.2);
  line(c,0,0,r*.86*Math.cos(hand),r*.86*Math.sin(hand),white,1.1);
}
function burst(c,row,frame,size){
  if(!impacts?.naturalWidth)return;
  c.drawImage(impacts,frame*96,row*96,96,96,-size/2,-size/2,size,size);
}

// Local +x is the attack direction. Melee wind and the contact shapes share
// their dimensions, so changing reach cannot leave an old sweep behind.
function launch(c,f,t,ink,reduced){
  const k=reduced?.5:1-(1-t)**3,s=f.shape;
  c.rotate(f.angle);
  if(f.role==='blade'){
    const tip=-s.arc+2*s.arc*Math.min(1,.27+k),r=s.reach;
    const wash=c.createRadialGradient(0,0,r*.4,0,0,r);
    wash.addColorStop(0,ink+'00');wash.addColorStop(1,ink+'85');
    c.beginPath();c.moveTo(0,0);c.arc(0,0,r,-s.arc,tip);c.closePath();
    c.fillStyle=wash;c.fill();
    c.beginPath();c.arc(0,0,r,-s.arc,tip);
    for(let j=12;j>=0;j--){
      const a=-s.arc+(s.arc+tip)*j/12,d=r-Math.sin(j*Math.PI/12)*(f.heavy?6:4);
      c.lineTo(Math.cos(a)*d,Math.sin(a)*d);
    }
    c.fillStyle=ink;c.fill();
    c.beginPath();c.arc(0,0,r,-s.arc*.7,tip);c.strokeStyle=white;c.lineWidth=1.15;c.stroke();
    spark(c,r*Math.cos(tip),r*Math.sin(tip),3.4,white);
  }else if(f.role==='ward'){
    const x=s.reach-5*(1-k),h=s.half;
    c.fillStyle=ink+'3a';c.fillRect(5,-h,x-5,h*2);
    for(const side of [-1,1]){
      line(c,4,h*side,x-4,h*side,ink,1.4);
      line(c,x-4,h*side,x,(h-4)*side,white,1.4);
    }
    line(c,x,4-h,x,h-4,white,2);
    line(c,x-3,4-h,x-3,h-4,ink,1.2);
  }else if(f.role==='smith'){
    c.translate(s.reach,0);c.rotate(-f.angle);
    const r=s.radius;
    ring(c,0,0,r,r*.65,ink,1.5);
    if(!reduced)burst(c,0,Math.floor(t*8),r*2.7);
    for(const sign of [-1,1]){
      line(c,0,0,r*.4*sign,3,white,1.4);
      line(c,r*.4*sign,3,r*sign,0,ink,1.5);
    }
  }else if(f.role==='archer'){
    // The bow limbs stay on the actor. Only a string snap and point of
    // light remain at release, even if a point-blank arrow already struck.
    const x=16+2*k;
    for(const side of [-1,1])line(c,9,side*10,x,0,ink+'cc',.95);
    line(c,6,0,19,0,white,1.2);spark(c,x,0,5-3*k,white);
  }else if(f.role==='tide'){
    for(const sign of [-1,1]){
      c.strokeStyle=ink;c.lineWidth=1.2;c.beginPath();c.moveTo(4,5*sign);
      c.quadraticCurveTo(14,sign*(6-9*k),19+7*k,0);c.stroke();
    }
  }else if(f.role==='chime'){
    for(let j=0;j<2;j++){
      ring(c,13+7*k+j*5,0,2.5+j,5+k*4,ink,1.2);
    }
  }else if(f.role==='weaver'){
    c.translate(16,0);c.rotate(-f.angle);
    dial(c,7+4*k,-1.57+k*4.7,ink);
  }else{
    c.translate(12,0);c.rotate(-f.angle);
    note(c,-2,-4*k,1.2,ink);
    spark(c,6,-3-5*k,2.6,white);
  }
}

function impact(c,f,t,ink,reduced){
  const k=reduced?.42:1-(1-t)**2,frame=Math.floor(t*8);
  if(f.heavy)c.scale(1.24,1.24);
  if(f.role==='chime'){
    ring(c,0,0,5+12*k,5+12*k,ink,1.2);
    ring(c,0,0,2+10*k,2+10*k,white,.8);
  }else if(f.role==='weaver'){
    dial(c,8+4*k,k*tau-1.57,ink);
  }else if(f.role==='conductor'){
    for(const side of [-1,1])note(c,side*(3+6*k),2-k*(side===1?12:7),1.1,ink);
  }else if(f.role==='smith'||f.role==='tide'){
    if(!reduced)burst(c,f.role==='smith'?0:3,frame,f.role==='smith'?36:40);
    ring(c,0,0,4+10*k,2+6*k,ink,1.1);
  }else{
    c.rotate(f.angle);
    if(f.role==='blade'){
      line(c,-5,-9*k,6,10*k,white,2);
      for(const s of [-1,1])line(c,2,s*2,3+10*k,s*(3+7*k),ink,1.2);
    }else if(f.role==='ward'){
      if(!reduced)burst(c,1,frame,35);
      line(c,4,-7,4,7,ink,1.5);
    }else{
      if(!reduced)burst(c,2,frame,34);
      line(c,-8,0,4+7*k,0,ink,1.4);
      spark(c,3+5*k,0,4*(1-k)+1,white);
    }
  }
  if(t<.48)spark(c,0,0,(1-t*2)*(reduced?3:6),white);
}

export function drawAttack(c,f,reduced,opacity=1){
  const t=1-f.left/f.duration,hit=f.type==='hit';
  const ink=f.echo?mint:ROLES[f.role].color;
  c.save();c.imageSmoothingEnabled=true;c.lineCap='round';
  c.globalAlpha=opacity*(f.echo?.68:1)*Math.min(1,(1-t)*1.65)*(reduced?.72:1);
  c.translate(f.x,f.y-(hit?4:hands[f.role]));
  if(hit)impact(c,f,t,ink,reduced);
  else launch(c,f,t,ink,reduced);
  c.restore();
}

function trail(c,w,ink,r){
  const length=Math.min(w.distance,38),phase=w.distance*.19;
  if(w.role==='tide'||w.role==='conductor'){
    const staff=w.role==='conductor';
    for(let i=-1;i<=1;i+=staff?1:2){
      c.beginPath();
      for(let d=0;d<=length;d+=2){
        const wave=Math.sin(phase-d*.21+(staff?0:i))*(staff?1.8:3);
        c.lineTo(-d,wave+i*(staff?2:1.5));
      }
      c.lineWidth=.85;c.strokeStyle=ink+'ae';c.stroke();
    }
  }else if(w.role==='chime'){
    ring(c,0,0,r*.47,r,ink,1.1);
  }else if(w.role==='weaver'||w.role==='archer'){
    for(let j=1;j<=3;j++){
      const d=(w.distance+j*11)%32;
      if(d<length)spark(c,-d,Math.sin(j*4)*5,1+Math.sin(phase+j)*.6,ink);
    }
  }else if(w.role==='smith'){
    for(let i=1;i<=4;i++){
      c.fillStyle=i%2?ink:'#ffdc6a';c.fillRect(-length*i/5,Math.sin(i*5+phase)*6,1.6,1.6);
    }
  }
  if(w.heavy||w.echo)line(c,-length,0,0,0,ink+'a8',w.heavy?2:1);
}

export function drawWave(c,w,reduced,opacity=1){
  const r=waveRadius(w),role=w.role,ink=w.echo?mint:ROLES[role].color;
  c.save();c.imageSmoothingEnabled=true;
  const lift=(hands[role]-9)*Math.max(0,1-w.distance/58);
  c.translate(w.x,w.y-9-lift);c.rotate(w.angle);
  if(Math.cos(w.angle)<0)c.scale(1,-1);
  if(w.echo)c.globalAlpha=.78*opacity;
  if(w.distance<20)c.globalAlpha*=Math.min(1,Math.max(0,(w.distance-6)/12));
  if(!reduced)trail(c,w,ink,r);

  // Keep the point or striking face at the moving collider. Only the
  // trailing part of a long sprite unfolds as it clears the hand.
  const i=cells.indexOf(role),scale=w.heavy?1.22:1;
  const height=role==='archer'?10*scale:role==='tide'?11*scale:role==='chime'?r*1.6+4:r*2+3;
  const width=widths[i]*scale;
  let front=r+1;
  if(role==='chime')front=width/2;
  if(role==='conductor')front=7*scale;
  if(missiles?.naturalWidth){
    const visible=Math.min(width,w.distance+front+3),frac=visible/width;
    c.drawImage(missiles,(i%2+1-frac)*160,(i>>1)*80,160*frac,80,
      front-visible,-height/2,visible,height);
  }else if(role==='archer'||role==='tide'){
    const back=-Math.min(width,w.distance);
    line(c,back,0,1,0,white,1.5);
    for(const side of [-1,1]){
      line(c,front,0,-4,side*3,ink,1.8);
      if(role==='archer')line(c,back+6,0,back,side*2.5,ink,2);
    }
  }else if(role==='conductor')note(c,0,0,1.4,ink);
  else if(role==='weaver')dial(c,r,0,ink);
  else ring(c,0,0,r*.75,r,ink,2);
  c.restore();
}
