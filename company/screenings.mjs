// Only the battle test offers this alternate ending and opening line for 05.
import {FRAME} from '../content/math.mjs';
import {createEpilogue,END_SECONDS} from './epilogue.mjs';
import {drawCrewSprite} from './sprites.mjs';
import {halo} from './arrival-art.mjs';
import {dialogue as approved,fade,farewell} from './guardian-scenes.mjs';

export function dialogue(kind,echoes,defeated){
  return kind==='lord'?['一秒だって　渡さない']:approved(kind,echoes,defeated);
}
export const screenings='<div class="debug-screenings">'+
  '<button type="button" data-intro="boss" data-echo>01 残響あり</button>'+
  '<button type="button" data-scene="last">03 撃破</button>'+
  '<button type="button" data-scene="ending">終幕案</button></div>';

function keeperEnding(canvas,portrait,role,allies){
  // The test party takes the foreground. Keep the terrace and the real sky.
  const y=portrait?270:220;
  return createEpilogue(canvas,portrait,(c,t)=>{
    const walk=fade(.48,4.25,t),x=Math.round(105+76*walk);
    c.save();
    c.fillStyle='#0c0c20';c.fillRect(61,y,326,55);
    c.fillStyle='#936282';c.fillRect(61,y,326,2);
    for(let i=0;i<18;i++){
      c.fillStyle=i%2?'#312042':'#322744';c.fillRect(60+i*19,y+2,18,5);
      c.fillStyle='#17152a';c.fillRect(60+i*19,y+9,18,32);
    }
    c.fillStyle='#ffd895';c.fillRect(x-11,y,29,1);
    const waiting=1-fade(1.75,5.85,t);
    // Let the companions' lights reach the keeper one by one.
    for(const [i,ally] of allies.entries()){
      const k=fade(1.3+i*.27,4.55+i*.27,t);
      if(k===1)continue;
      const sx=x-(31+18*i)*(1-k),sy=y-4-Math.round(26*Math.sin(k*Math.PI));
      c.globalAlpha=(1-k)*.8;
      drawCrewSprite(c,{role:ally,x:sx,y:sy},0,1,true,true);
    }
    c.globalCompositeOperation='lighter';c.translate(x,y-31);c.scale(.32,.32);
    c.globalAlpha=.85;halo(c,(t-1.12)*.57,'#99f6eb');
    c.restore();
    c.save();
    c.translate(x,y);c.scale(2.1,2.1);c.globalAlpha=1-waiting*.21;
    const striding=walk>.015&&walk<.985;
    drawCrewSprite(c,{role,x:0,y:0,flags:striding?FRAME.walking:0},walk*36,1,false,true);
    c.restore();
  });
}

export function previewFilm(scene,role='blade',allies=[]){
  if(scene==='last')return farewell;
  if(scene==='ending')return {label:'鐘守が仲間の光とともに星空を見上げる。',seconds:END_SECONDS,stillAt:7.1,
    create:(canvas,portrait)=>keeperEnding(canvas,portrait,role,allies)};
}
