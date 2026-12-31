import {clamp,random,TAU} from '../content/math.mjs';
import {eye,band} from './epilogue.mjs';
import {halo} from './arrival-art.mjs';

const lines={
  boss:['おうおう　なんだなんだぁ！？','俺に挑みにきたんだな！','やっつけてやるよ！！'],
  rematch:['おうおう　さっきより増えてんじゃねぇか！！','こりゃ楽しくなりそうじゃねぇか！！'],
  axle:['なんだお前？　邪魔するんか？','ったく　だりぃなぁ','悪いな　死んでくれ'],
  observer:['星ハドコニアルノ'],
  priestess:['痛むのですね……','では　時を止めましょう'],
  lord:[]
};
export function dialogue(kind,echoes=0,defeated=false){
  return lines[kind==='boss'&&echoes>0&&!defeated?'rematch':kind];
}
export function observerLast(b){
  // Captured at the kill, before any further hits in this tick.
  return b.phase==='clear'&&b.room.foes[0]==='observer'&&b.shadowsFirst===true;
}
export const fade=(a,b,t)=>{
  const u=clamp((t-a)/(b-a),0,1);
  return u*u*(3-2*u);
};
function lastLight(canvas,portrait){
  const w=canvas.width=portrait?282:448,h=canvas.height=portrait?410:252;
  canvas.style.setProperty('--film-width',100*w/h+'dvh');
  const c=canvas.getContext('2d'),rng=random(213);
  const lights=Array.from({length:154},()=>[rng()*w,rng()*h,rng()*TAU]);
  const x=w/2,y=h/2;
  const sky=c.createRadialGradient(x,y,2,x,y,Math.max(w,h)*.54);
  sky.addColorStop(0,'#453369');sky.addColorStop(.45,'#211942');sky.addColorStop(1,'#050616');
  return t=>{
    c.fillStyle=sky;c.fillRect(0,0,w,h);
    for(const [sx,sy,angle] of lights){
      c.globalAlpha=.48+.37*Math.sin(t*2+angle);
      c.fillStyle='#eee5ff';c.fillRect(Math.round(sx),Math.round(sy-t*2),1,1);
    }
    c.save();
    c.globalAlpha=1;
    const turn=1.4*(1-Math.exp(-t*1.5)),close=fade(.92,2.38,t);
    for(const front of [false,true]){
      if(front)eye(c,x,y,48,1.48+.7*close,8*close);
      band(c,x,y,101,.96,0,turn,front,3);
      band(c,x,y,89,.56,-.72+.11*turn,-turn,front,2);
      band(c,x,y,87,.51,.75-.07*turn,turn,front,2);
    }
    c.translate(x,y);
    c.globalCompositeOperation='lighter';
    c.globalAlpha=.72;c.scale(.51,.51);
    halo(c,2.35-Math.min(2.35,t),'#bfa2ff');
    c.restore();
    // One point of light crosses the pupil just before the eyelid closes.
    const at=fade(.24,1.72,t),px=Math.round(x+16-26*at),py=Math.round(y-8+11*at);
    c.globalAlpha=fade(.12,.46,t)*(1-fade(1.5,1.99,t));
    c.fillStyle='#fffaea';c.fillRect(px-5,py,11,1);c.fillRect(px,py-6,1,13);
    c.globalAlpha=1-fade(0,.25,t)+fade(2.46,3.26,t);
    c.fillStyle='#040510';c.fillRect(0,0,w,h);c.globalAlpha=1;
  };
}

export const farewell={
  label:'天球儀の観測者が静かに眼を閉じる。',seconds:3.26,stillAt:1.1,create:lastLight
};
