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

const approach=.48,retreat=.46;
function showLine(quote,line){
  quote.hidden=!line;quote.replaceChildren();
  if(!line)return;
  for(const phrase of ('「'+line+'」').split('　')){
    if(quote.childElementCount)quote.append('　');
    const span=document.createElement('span');span.textContent=phrase;quote.append(span);
  }
}

export function arrivalPlayer(dialog,speech,audio,reduced,resetInput){
  const canvas=dialog.querySelector('canvas');
  const field=speech.closest('#field');
  const controls=field.querySelectorAll('.field-title,.company-rail,#debug-tools');
  let current=null,art;
  function requestSkip(){
    if(current&&!current.first)finish();
  }
  function prepare(kind){
    if(!byKind.has(kind))return;
    if(kind==='lord')art??=loadPortrait();
    audio.prepare(['arrival']);
  }
  function finish(){
    if(!current)return;
    const visit=current;
    current=null;
    visit.focus?.(0);
    audio.combat.stopVoices(v=>v.owner===visit);
    if(visit.surface===dialog)dialog.close();
    else{
      showLine(visit.quote,null);
      speech.hidden=true;
      if(visit.after)visit.after();
      else{
        for(const node of controls)node.inert=false;
        field.querySelector('#arena').focus({preventScroll:true});
      }
    }
    resetInput();
  }
  function render(){
    const {guardian:g,time,duration,lead,tail,script,surface}=current;
    const still=reduced.matches;
    const progress=Math.min(1,time/approach,(duration-time)/retreat);
    current.focus?.(still?0:progress);
    // The line only occupies the hold. The camera travels in silence on
    // either side, with no change of scene or advance of simulation time.
    const step=time<lead||time>=duration-tail?-1:script.findIndex(page=>time<page.until);
    if(step!==current.step){
      current.step=step;
      showLine(current.quote,script[step]?.line);
    }
    if(surface!==dialog)return;
    const pos=still?1:Math.min(1,time/.26,(duration-time)/.23);
    dialog.style.setProperty('--reveal',1-(1-pos)**3);
    dialog.style.setProperty('--progress',still?1:time/duration);
    const stamp=[canvas.clientWidth,canvas.clientHeight,art.face.naturalWidth,art.impact.naturalWidth].join('/');
    if(still&&stamp===current.stamp)return;
    current.stamp=still?stamp:null;
    paintArrival(canvas,art,g.accent,still?.65:time);
  }
  function play(kind,{lines=[],focus,first=false,after}={}){
    const guardian=byKind.get(kind);
    if(!guardian||current)return;
    resetInput();
    prepare(kind);
    const surface=kind==='lord'?dialog:speech;
    const quote=surface.querySelector('p'),skip=surface.querySelector('button');
    const move=surface===speech&&!reduced.matches;
    const lead=move?approach:0,tail=move?retreat:0;
    let duration=lead;
    const script=lines.map(line=>{
      duration+=lines.length===1?3.25:Math.max(1.75,.95+line.length*.09);
      return {line,until:duration};
    });
    duration=(script.length?duration:lead+2.42)+tail;
    const visit=current={guardian,surface,quote,first,time:0,lead,tail,duration,focus,script,after};
    skip.hidden=first;skip.disabled=first;
    surface.dataset.kind=kind;
    if(surface===dialog){
      dialog.style.setProperty('--accent',guardian.accent);
      dialog.querySelector('.arrival-index').textContent='番人 '+guardian.number;
      dialog.querySelector('.arrival-place').textContent=guardian.region;
      dialog.querySelector('h2').textContent=guardian.boss;
      dialog.showModal();
    }else{
      if(!after)for(const node of controls)node.inert=true;
      speech.hidden=false;
    }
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
  speech.addEventListener('click',requestSkip);
  window.addEventListener('keydown',e=>{
    if(!current||e.code==='Tab'||e.altKey||e.ctrlKey||e.metaKey)return;
    e.preventDefault();e.stopPropagation();
    if(!e.repeat&&['Enter','NumpadEnter','Space','Escape'].includes(e.code))requestSkip();
  },true);
  return {prepare,play,finish,advance,get open(){return !!current;}};
}
