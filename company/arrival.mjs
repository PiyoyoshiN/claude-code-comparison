import {ROOMS} from '../content/rooms.mjs';
import {towerById} from '../content/towers.mjs';
import {GUARDIAN_JOBS} from './roles.mjs';
import {loadPortrait,paintArrival} from './arrival-art.mjs';

export const introductions=GUARDIAN_JOBS.map(({tower,boss},i)=>{
  const room=ROOMS.find(r=>r.tower===tower&&r.guardian);
  const {name,accent}=towerById[tower];
  return {tower,kind:room.foes[0],boss,region:name,accent,number:String(i+1).padStart(2,'0')};
});
const byKind=new Map(introductions.map(g=>[g.kind,g]));
export function firstArrival(foes){
  // Never introduce a guardian while its summoning portal is still opening.
  return foes.find(e=>e.mode!=='portal'&&byKind.has(e.kind))?.kind;
}

export function arrivalPlayer(dialog,audio,reduced,resetInput){
  const canvas=dialog.querySelector('canvas');
  const quote=dialog.querySelector('p'),skip=dialog.querySelector('button');
  let current=null,ready;
  function showLine(line){
    quote.hidden=!line;quote.replaceChildren();
    if(line){
      for(const phrase of ('「'+line+'」').split('　')){
        if(quote.childElementCount)quote.append('　');
        const span=document.createElement('span');span.textContent=phrase;quote.append(span);
      }
    }
  }
  function requestSkip(){
    if(current&&!skip.hidden)finish();
  }
  function prepare(kind){
    const guardian=byKind.get(kind);
    if(!guardian)return;
    if(ready?.kind!==kind)ready={kind,art:loadPortrait(guardian.tower)};
    audio.prepare(['arrival']);
  }
  function finish(){
    if(!current)return;
    current.onFrame?.(current.duration,current.duration);
    audio.combat.stopVoices(v=>v.owner===current);
    current=null;
    dialog.close();
    resetInput();
  }
  function render(){
    const {art,guardian:g,time,duration}=current;
    current.onFrame?.(time,duration,reduced.matches);
    const step=current.script.findIndex(page=>time<page.until);
    if(step!==current.step){
      current.step=step;
      showLine(current.script[step]?.line);
    }
    const still=reduced.matches;
    const pos=still?1:Math.min(1,time/.26,(duration-time)/.23);
    dialog.style.setProperty('--reveal',1-(1-pos)**3);
    dialog.style.setProperty('--progress',still?1:time/duration);
    // Reduced motion keeps a single frame, repainted on image load or rotation.
    const stamp=[canvas.clientWidth,canvas.clientHeight,art.face.naturalWidth,art.impact?.naturalWidth].join('/');
    if(still&&stamp===current.stamp)return;
    current.stamp=still?stamp:null;
    paintArrival(canvas,art,g.tower,g.accent,still?.65:time);
  }
  function play(kind,{lines=[],onFrame,first=false}={}){
    const guardian=byKind.get(kind);
    if(!guardian||current)return;
    resetInput();
    prepare(kind);
    let duration=0;
    const script=lines.map(line=>{
      duration+=lines.length===1?3.25:Math.max(1.75,.95+line.length*.09);
      return {line,until:duration};
    });
    duration=(duration||2.42)+(kind==='observer'?.55:0);
    if(script.length)script.at(-1).until=duration;
    const visit=current={guardian,art:ready.art,time:0,duration,onFrame,script};
    skip.hidden=first;skip.disabled=first;
    dialog.dataset.kind=kind;
    dialog.style.setProperty('--accent',guardian.accent);
    dialog.querySelector('.arrival-index').textContent='番人 '+guardian.number;
    dialog.querySelector('.arrival-place').textContent=guardian.region;
    dialog.querySelector('h2').textContent=guardian.boss;
    showLine(script[0]?.line);
    visit.step=script.length?0:-1;
    dialog.showModal();
    render();
    audio.samples.get('arrival')?.then(buffer=>{
      if(!buffer||current!==visit||visit.time>.48||!audio.enabled||audio.context?.state!=='running')return;
      audio.combat.start(buffer,{},.68,1,{owner:visit});
    });
  }
  function advance(dt){
    if(!current||document.hidden)return;
    current.time+=dt;
    if(current.time>=current.duration)finish();
    else render();
  }
  dialog.addEventListener('cancel',e=>{e.preventDefault();requestSkip();});
  dialog.addEventListener('click',requestSkip);
  dialog.addEventListener('keydown',e=>{
    if(e.code==='Tab')return;
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    e.preventDefault();e.stopPropagation();
    if(!e.repeat&&['Enter','NumpadEnter','Space','Escape'].includes(e.code))requestSkip();
  });
  return {prepare,play,finish,advance,get open(){return !!current;}};
}
