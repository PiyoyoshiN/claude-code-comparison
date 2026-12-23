import {W,H,TAU,clamp,random} from '../content/math.mjs';

// Cache the view through the observatory. Only the moving lights and rings
// need painting each frame, at the same pixel scale as the battle.
export const END_SECONDS=11.4;
const {round,sin,cos,abs,sqrt,floor,exp}=Math;
const fade=(start,end,t)=>{
  const p=clamp((t-start)/(end-start),0,1);
  return p*p*(3-2*p);
};
function rect(c,x,y,w,h,color){
  c.fillStyle=color;c.fillRect(round(x),round(y),round(w),round(h));
}
function disc(c,x,y,r,color){
  r=round(r);
  for(let i=-r;i<=r;i++){
    const w=round(sqrt(r*r-i*i));rect(c,x-w,y+i,w*2+1,1,color);
  }
}
function glow(c,x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');rect(c,x-r,y-r,r*2,r*2,g);
}
function star(c,x,y,size,color='#fffada'){
  x=round(x);y=round(y);size=round(size);
  if(size>=3){
    glow(c,x,y,size*3,'#fff1af55');
    rect(c,x-1,y-1,3,3,color);
  }
  rect(c,x,y-size,1,size*2+1,color);rect(c,x-size,y,size*2+1,1,color);rect(c,x,y,1,1,'#ffffff');
}
function layer(height=H){
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=height;
  return canvas.getContext('2d');
}
function night(rng,top){
  const c=layer(H+top),img=c.createImageData(W,H+top),noise=Float32Array.from({length:65536},rng);
  const n=(x,y)=>noise[(x&255)+((y&255)<<8)];
  function cloud(x,y,k){
    x/=k;y/=k;
    const a=floor(x),b=floor(y),u=fade(0,1,x-a),v=fade(0,1,y-b);
    return (n(a,b)*(1-u)+n(a+1,b)*u)*(1-v)+(n(a,b+1)*(1-u)+n(a+1,b+1)*u)*v;
  }
  for(let y=-top;y<H;y++)for(let x=0;x<W;x++){
    const mist=cloud(x,y,36)*.51+cloud(x,y,14)*.29+cloud(x,y,5)*.13+cloud(x,y,2)*.07;
    const d=(y+x*.49-200+65*(mist-.5)+7*sin(.042*x))/38;
    const haze=top?exp(-(((y-x*.43+148)/44)**2))*mist:0;
    const galaxy=exp(-d*d)*(.1+Math.max(0,mist-.28)*2.5);
    const light=fade(0,211,y),rose=fade(134,207,y),dust=rng()*6+mist*10;
    const i=(x+(y+top)*W)*4;
    img.data[i]=3+dust+58*light+137*rose+galaxy*68+haze*62;
    img.data[i+1]=7+dust+62*light+51*rose+galaxy*83+haze*40;
    img.data[i+2]=26+dust+91*light+15*rose+galaxy*112+haze*102;
    img.data[i+3]=255;
  }
  c.putImageData(img,0,0);
  for(let i=0;i<1800+top*6;i++){
    const x=rng()*W,y=i<680?200-.49*x+(rng()+rng()-1)*52:rng()*(H+top)-top;
    rect(c,x,y+top,1,1,['#cbcdff44','#efdffc55','#b2e2ff88','#fff1bdac'][i%4]);
  }
  return c.canvas;
}

function spire(c,x,y,w,h,stone,rim,rng){
  rect(c,x-w,y,2*w+1,h,stone);rect(c,x-w,y,1,h,rim);
  for(let i=0;i<w*3;i++){
    const d=floor(w*(1-i/(3*w))**1.45);
    rect(c,x-d,y-i,2*d+1,1,stone);rect(c,x-d,y-i,1,1,rim);
  }
  rect(c,x,y-3*w-5,1,8,rim);
  for(let k=0;k<2;k++){
    rect(c,x-w-2,y+10*k,w*2+5,3,stone);rect(c,x-w-2,y+10*k,w*2+4,1,rim);
  }
  for(let k=-w+2;k<w;k+=4){
    const b=rng()<.45?'#ffca85':'#776498';
    rect(c,x+k,y+4,1,5,b);
    if(b==='#ffca85')glow(c,x+k,y+6,6,'#fda57366');
  }
}
function skyline(rng,bottom){
  const c=layer(H+bottom);
  for(let i=0;i<66;i++){
    const x=W*rng(),y=147+rng()*55,w=4+31*rng();
    for(let j=0;j<4;j++)rect(c,x-4*j,y+j*2,w*(1+j/3),2,j?'#ffb8c02b':'#ffeabf55');
  }
  for(let i=0;i<3;i++){
    const stone=['#635484','#393660','#1e2244'][i],rim=['#a97c9e','#725c82','#4f446e'][i];
    let edge=188;
    for(let x=0;x<W;x++){
      edge+=(188-edge)*.035+rng()*3-1.5;
      const y=round(edge+19*i+11*sin(x*.021+i*1.3)+6*sin(x*.063+i*5)+8);
      rect(c,x,y,1,H,stone);if(rng()<.6)rect(c,x,y,1,1,rim);
    }
    for(let j=0;j<20;j++){
      spire(c,round(rng()*W),round(181+i*14+rng()*22),2+floor(rng()*4),74,stone,rim,rng);
    }
  }
  spire(c,349,150,12,120,'#171935','#81628c',rng);
  spire(c,366,177,5,100,'#201f3d','#5a4d72',rng);
  disc(c,349,174,9,'#463059');disc(c,349,174,8,'#e8a379');disc(c,349,174,7,'#312548');
  for(let i=0;i<12;i++)rect(c,349+6*sin(TAU*i/12),174+6*cos(TAU*i/12),1,1,'#ffe287');
  rect(c,349,169,1,6,'#ffe4a2');rect(c,349,174,4,1,'#ffe4a2');
  glow(c,349,174,20,'#ff87395c');
  if(bottom){
    for(let x=0;x<W;x+=10+floor(rng()*20)){
      const y=232+floor(rng()*34),w=5+round(rng()*5);
      spire(c,x,y,w,115,'#10132b','#3e3557',rng);
      for(let j=16;j<72;j+=9)for(let i=2-w;i<w;i+=4){
        if(rng()>.68)rect(c,x+i,y+j,1,3,rng()<.5?'#dd945d':'#855d60');
      }
    }
  }
  return c.canvas;
}
function terrace(rng,top,bottom){
  const c=layer(H+top+bottom);
  for(const mirrored of [false,true]){
    c.save();if(mirrored){c.translate(W,0);c.scale(-1,1);}
    if(top)c.translate(34,0);
    const ink='#0a0b20',side='#2c2142',rim='#81577d';
    for(let j=0;j<10;j++){
      const x=j*15-3,y=202+top+bottom+j*5;
      rect(c,x,y,16,65,ink);rect(c,x,y,16,2,rim);rect(c,x,y+2,16,3,side);
      rect(c,x+3,y+8,2,18,side);
      for(let i=0;i<10;i++)rect(c,x+floor(rng()*13),y-rng()*6,2,7,ink);
    }
    rect(c,0,0,31,c.canvas.height,ink);rect(c,20,0,11,c.canvas.height,side);rect(c,30,0,1,c.canvas.height,rim);
    for(let y=14;y<204+top+bottom;y+=19){
      rect(c,16,y,15,2,ink);rect(c,20,y+2,11,1,'#433055');
      rect(c,19+rng()*9,y+4,1,7,ink);
    }
    for(let k=0;k<3;k++){
      for(let x=24;x<111;x++){
        const y=round(102-sqrt(118**2-(x-142)**2))-k*8;
        if(y>0){rect(c,x,0,1,y,k===1?side:ink);rect(c,x,y,1,1,k===0?rim:'#443761');}
      }
    }
    for(const y of [65,72,172+top+bottom,187+top+bottom]){
      rect(c,0,y,39,7,ink);rect(c,0,y,39,1,rim);rect(c,8,y+1,31,2,side);
    }
    for(let i=0;i<21;i++){
      const x=30+rng()*41,y=Math.max(4,62-(x-30)*1.6)+rng()*19;
      rect(c,x,0,1,y,ink);rect(c,x-1,y,3,5,side);
    }
    c.restore();
  }
  return c.canvas;
}

// Each band is a tilted circle. Draw its rear arc behind the eye and its
// near arc over it. The clasps let go in sequence, then gravity takes over.
const brass=['#532a36','#864337','#ae6341','#d29150','#e8b769','#ffe39b','#fff7cc'];
function band(c,x,y,r,tilt,angle,turn,front,thick){
  const ct=cos(angle),st=sin(angle),steps=Math.ceil(r*4);
  // Lay the edge, face and engraving separately so adjacent pixels of
  // the outline cannot paint over gold at oblique angles.
  const dots=[];
  for(let j=0;j<=steps;j++){
    const a=(front?0:Math.PI)+j/steps*Math.PI;
    const u=cos(a),v=sin(a)*tilt,px=x+r*(u*ct-v*st),py=y+r*(u*st+v*ct);
    const shine=cos(3*a+turn*2+.4)*.6-sin(a+angle)*.3+.9;
    dots.push({px,py,a,k:clamp(floor(3*shine)+(front?1:0),1,5)});
    rect(c,px-thick,py-thick,thick*2+1,thick*2+1,'#291329');
  }
  for(const {px,py,k} of dots)rect(c,px-thick+1,py-thick+1,thick*2-1,thick*2-1,brass[k]);
  for(const {px,py,k,a} of dots){
    const tick=cos((a+turn)*48)>.93;
    rect(c,px,py-1,1,tick?thick:1,brass[tick?0:k+1]);
    if(cos(4*(a+turn))>.9996){
      disc(c,px,py,thick+2,'#633d35');disc(c,px,py,thick+1,'#ffda85');
      disc(c,px,py,thick-1,'#61415a');rect(c,px,py,1,1,'#fffcd6');
    }
  }
}
function eye(c,x,y,r,t){
  const look=fade(2.9,5.7,t),wide=1-fade(1.5,2.1,t)+fade(2.66,3.58,t);
  const dx=round(r*look*.36),dy=round(-r*look*.27),opening=wide*r*.52;
  const size=round(r*.41),ink='#190e35';
  glow(c,x,y,r*2.6,'#b275ffb8');disc(c,x,y,r,ink);
  for(let j=0;j<r;j++){
    const d=round(sqrt(r*r-j*j));
    rect(c,x-d,y-j,d*2+1,1,j>r*.86?'#8151a6':j>r*.6?'#4d2677':'#321450');
    rect(c,x-d,y+j,d*2+1,1,j>r*.86?'#552c79':j>r*.6?'#37194f':'#28113e');
  }
  glow(c,x+dx,y+dy,r,'#ce7dffaa');
  const rng=random(318);
  for(let i=0;i<r*2;i++){
    const a=rng()*TAU,d=r*(.65+.32*rng());
    rect(c,x+d*cos(a),y+d*sin(a),1,1,'#d699ff88');
  }
  for(let i=-r+2;i<=r-2;i++){
    const f=i/(r-2),arc=1-f*f;
    const h=round(opening*arc),middle=round(y+dy*arc*.86+1.5*arc);
    rect(c,x+i,middle-h-3,1,2*h+6,ink);
    rect(c,x+i,middle+h+2,1,1,'#c687f4');
    rect(c,x+i,middle-h-4,1,1,'#aa65d6');
    for(let j=-h;j<=h&&h;j++){
      const u=i-dx,v=middle+j-y-dy,d=sqrt(u*u+v*v)/size;
      const rays=cos(29*Math.atan2(v,u))*sin(d*3.4)*.08;
      let color=j<-h*.8?'#996ac3':abs(f)>.52?'#d7b0f6':'#ffdefa';
      if(d<1)color=d>.88?'#4c196e':d+rays>.76?'#943aca':d+rays>.66?'#c25ffe':d>.51?'#efacff':'#200d40';
      rect(c,x+i,middle+j,1,1,color);
    }
  }
  if(wide>.75){
    glow(c,x+dx+size*.37,y+dy-size*.4,7,'#ffffff88');
    star(c,x+dx+size*.37,y+dy-size*.4,r>25?2:1);
    rect(c,x+dx-size*.46,y+dy+size*.3,2,2,'#eadfff');
  }
}
// A single glint of the still-bound observer before the last duel.
export function drawOrrery(c,x,y,turn){
  for(const front of [false,true]){
    if(front)eye(c,x,y,11,1);
    band(c,x,y,24,.95,0,turn,front,2);
    band(c,x,y,21,.56,-.68,turn,front,1);
    band(c,x,y,20,.51,.69,-turn,front,1);
  }
}
function observer(c,t,pan){
  const x=round(224-99*pan),y=round(126+31*pan+2*sin(t*2)),r=round(39-20*pan);
  const bands=[[98,.97,.25,1.55,-1],[86,.84,-.5,1.83,1],[77,.4,.72,2.07,-1],[79,.39,-.69,2.35,1],[91,.23,.06,2.62,-1]];
  for(const front of [false,true]){
    if(front)eye(c,x,y,r,t);
    bands.forEach(([radius,tilt,base,start,dir],i)=>{
      const drop=Math.max(0,t-start);
      if(drop>1.6)return;
      const turn=(.24*t+drop*1.7)*dir;
      band(c,x+drop*dir*(93-i*8),y+drop*(173*drop-51),radius,tilt*cos(drop*2.3),
        base+.1*sin(t*2+i)+dir*drop*1.9,turn,front,i===0?4:2);
    });
  }
  if(t>1.48&&t<6){
    const rng=random(71);
    for(let i=0;i<94;i++){
      const k=t-1.48-rng()*1.42,a=TAU*rng(),d=75+rng()*k*80;
      if(k<=0||k>2.7)continue;
      const px=224+cos(a)*d,py=126+sin(a)*d+53*k*k;
      if(i%9===0)star(c,px,py,2);
      else rect(c,px,py,1,2,i%3===0?'#fff2b3':'#d5924b');
    }
  }
}
function meteor(c,t,x,y,length){
  if(t<0||t>1.55)return;
  c.save();c.globalAlpha=fade(0,.14,t)*(1-fade(.74,1.55,t));
  for(let i=70;i>=0;i--){
    const d=t*length-i;
    rect(c,x-d,y+d*.47,1,i<12?2:1,i>46?'#b3befb4c':i>24?'#c9ccff90':'#fff1cb');
  }
  star(c,x-t*length,y+t*length*.47,2);
  c.restore();
}
export function createEpilogue(canvas,portrait=false){
  const top=portrait?150:0,bottom=portrait?68:0;
  canvas.width=portrait?352:W;canvas.height=H+top+bottom;
  canvas.style.setProperty('--film-width',(100*canvas.width/canvas.height)+'dvh');
  const c=canvas.getContext('2d'),rng=random(312);
  const sky=night(rng,top),city=skyline(rng,bottom),stones=terrace(rng,top,bottom);
  c.translate((canvas.width-W)/2,top);
  const lights=Array.from({length:74+top/3},()=>[rng()*W,rng()*(172+top)-top,rng()*TAU]);
  return t=>{
    const pan=fade(3.1,6.9,t),rise=round((1-pan)*35);
    rect(c,0,-top,W,canvas.height,'#292442');
    c.drawImage(sky,0,rise-35-top);
    for(const [x,y,a] of lights){
      const s=sin(t*1.8+a);if(s>-.8)star(c,x,y+rise-35,s>.94?2:s>.55?1:0);
    }
    c.drawImage(city,0,rise*2);c.drawImage(stones,0,-top);
    rect(c,0,-top,W,canvas.height,'rgba(6,3,26,'+(.84*(1-fade(2.2,6.3,t)))+')');
    glow(c,279,63,26,'#c7deff77');star(c,279,63,4+sin(t*3));
    if(portrait)meteor(c,t-5.9,335,-130,131);
    meteor(c,t-6.35,402,3,147);meteor(c,t-7.25,337,-6,121);meteor(c,t-8.55,278,6,71);
    observer(c,t,pan);
    for(let i=0;i<20;i++){
      const k=(t*.12+i*.17)%1;
      const x=106+27*sin(i*2+t*.5),y=204-80*k;
      if(pan>.6&&k>.08&&k<.9)rect(c,x,y,1,1,k>.4?'#ffc974':'#ffed9b');
    }
    const shade=1-fade(0,.58,t)+fade(10.45,END_SECONDS,t);
    if(shade>0)rect(c,0,-top,W,canvas.height,'rgba(3,4,14,'+shade+')');
  };
}
