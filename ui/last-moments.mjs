import {HZ,W,H,clamp} from '../content/math.mjs';
import {MEMORY_TICKS} from '../mechanics/last-moments.mjs';
import {TYPES} from '../content/enemies.mjs';
import {capFor} from '../content/rooms.mjs';
import {head,button,buttons} from './layout.mjs';

const attacks={bite:'噛みつき',cleave:'なぎ払い',rush:'突進',shot:'魔弾',fan:'扇状弾',ring:'環状弾',beam:'光線',bubble:'水泡',spiral:'渦弾',copy:'写し斬り',trace:'写し斬り'};
const seconds=t=>(t/HZ).toFixed(1)+'秒';
export function fallHTML(b,slot){
  const source=b.finalHit,name=TYPES[source?.kind]?.name,attack=attacks[source?.attack];
  const cause=name&&attack?name+'の'+attack:name||'最後の被弾';
  const cap=capFor(b.run),locked=b.lockRewind;
  const count=locked?b.final.voices:slot.tapes.length;
  const note=locked?'巻き戻しを封じられた形態。これまでの合唱と、最後の一分に再挑戦できる。':
    '次はこの区画の入口から。今の動きが青緑の残響になり、同じ時刻に剣を振る。';
  const size=locked?'合唱 '+count+'人':'録音済み '+count+' / '+cap+'体';
  return head('最期の記録','hourglass',b.room.name+'　／　'+(b.final?'第'+(b.final.form+1)+'形態':b.room.station))+
    '<figure class="memory"><canvas id="memory-map" width="720" height="320" aria-label="倒れる直前の戦場と自分の動き"></canvas>'+
    '<figcaption><span>最後の一撃</span><b>'+cause+'</b></figcaption></figure>'+
    '<div class="memory-controls"><button type="button" data-action="memory-play" aria-label="記録を再生">▶</button>'+
    '<label class="sr" for="memory-time">倒れる直前の記録を巻き戻す</label><input id="memory-time" type="range" min="0" step="1">'+
    '<output for="memory-time" id="memory-clock"></output></div>'+
    '<p class="retry-note"><strong>'+size+'</strong>'+note+'</p>'+
    buttons(button('retry-here',locked?'この形態に再挑戦':'残響と再挑戦',true),button('fall-post','詰所へ帰る'));
}

// One camera for the whole clip keeps the positions meaningful while scrubbing.
function memoryView(b,start,end){
  let minX=W,maxX=0,minY=H,maxY=0;
  function include(p){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}
  for(let i=start;i<=end;i+=4)include(b.tape.at(i));
  include(b.tape.at(end));if(b.finalHit)include(b.finalHit);
  const aspect=720/320;
  const w=Math.max(166,maxX-minX+58,(maxY-minY+48)*aspect),h=w/aspect;
  const left=w>=W?(W-w)/2:clamp((minX+maxX-w)/2,0,W-w);
  const top=h>=H?(H-h)/2:clamp((minY+maxY-h)/2-6,0,H-h);
  return {left,top,w,h};
}
export class MemoryReplay {
  constructor(dialog,b,renderer,now){
    this.b=b;this.renderer=renderer;this.canvas=dialog.querySelector('#memory-map');
    this.slider=dialog.querySelector('#memory-time');this.clock=dialog.querySelector('#memory-clock');this.button=dialog.querySelector('[data-action="memory-play"]');
    this.end=b.tape.length-1;this.start=Math.max(0,this.end-MEMORY_TICKS);
    this.view=memoryView(b,this.start,this.end);
    this.slider.min=this.start;this.slider.max=this.end;
    this.playing=!renderer.reduced&&this.end>this.start;
    this.position=this.playing?this.start:this.end;this.lastTick=-1;this.previous=now;
    this.slider.addEventListener('input',()=>{this.playing=false;this.position=Number(this.slider.value);this.paint();});
    this.paint();
  }
  toggle(now){
    if(this.position>=this.end)this.position=this.start;
    this.playing=!this.playing;this.previous=now;this.paint();
  }
  update(now){
    if(!this.playing)return;
    this.position=Math.min(this.end,this.position+Math.max(0,now-this.previous)*HZ/1000);
    this.previous=now;if(this.position>=this.end)this.playing=false;
    this.paint();
  }
  paint(){
    const tick=Math.round(this.position);
    if(this.lastPlaying!==this.playing){
      this.lastPlaying=this.playing;
      this.button.textContent=this.playing?'Ⅱ':'▶';
      this.button.setAttribute('aria-label',this.playing?'記録を一時停止':'記録を再生');
    }
    if(this.lastTick===tick)return;
    this.lastTick=tick;this.slider.value=tick;
    const left=this.end-tick,value=left?'−'+seconds(left):'被弾';
    this.clock.textContent=value;this.slider.setAttribute('aria-valuetext',left?'被弾の'+seconds(left)+'前':'被弾の瞬間');
    this.renderer.drawMemory(this.canvas,this.b,tick,this.view);
  }
}
