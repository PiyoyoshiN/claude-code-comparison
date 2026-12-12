import {HZ} from '../content/math.mjs';
import {ROLES,roleArt} from './roles.mjs';

const el=id=>document.getElementById(id);
const ratio=(a,b)=>Math.min(1,Math.max(0,a/b));
const text=(id,s)=>{const node=el(id);if(node.textContent!==s)node.textContent=s;};

export function hearts(hp,max){
  return Array.from({length:max},(_,i)=>{
    const value=ratio(hp-i,1);
    return '<i aria-hidden="true" class="heart-unit" style="--life:'+value*100+'%"></i>';
  }).join('');
}
function vitals(hp,max){
  const node=el('hp');
  if(Number(node.getAttribute('aria-valuenow'))===hp&&Number(node.getAttribute('aria-valuemax'))===max)return;
  node.setAttribute('aria-valuenow',hp);node.setAttribute('aria-valuemax',max);
  node.setAttribute('aria-valuetext',hp+' / '+max);
  node.classList.toggle('low',hp>0&&hp<=max*.25);
  node.innerHTML=hearts(hp,max);
}

export function prepareHud(battle){
  el('hero-face').src=roleArt(battle.player.role);
  el('companions').innerHTML=battle.echoes.map(g=>'<span><img src="'+roleArt(g.actor.role)+'" alt="'+ROLES[g.actor.role].name+'"><i></i></span>').join('');
  for(const kind of ['dash','skill']){
    const button=el('touch-'+kind);
    button.classList.remove('charging','ready-flash');
  }
}

function cooldown(kind,ticks,total){
  const button=el('touch-'+kind),waiting=ticks>0;
  const charged=!waiting&&button.classList.contains('charging');
  if(waiting||charged){
    button.style.setProperty('--shade',100*ratio(ticks,total)+'%');
    button.classList.toggle('charging',waiting);
    button.classList.toggle('ready-flash',charged);
  }
  text(kind+'-time',waiting?(Math.ceil(ticks*10/HZ)/10).toFixed(1)+'秒':'使用可');
}

export function renderHud(battle){
  const p=battle.player,recall=battle.recall;
  vitals(p.hp,battle.stats.hp);
  text('foes',String(battle.remaining).padStart(2,'0'));
  const alive=battle.echoes.filter(g=>g.pose).length;
  text('allies',alive+' / '+battle.echoes.length+'人');
  const slots=el('companions').children;
  battle.echoes.forEach(({actor,pose},i)=>{
    const tile=slots[i];
    tile.classList.toggle('down',!pose);
    tile.style.setProperty('--health',100*ratio(actor.hp,actor.maxHp)+'%');
    tile.title=ROLES[actor.role].name+'　'+(pose?actor.hp+' / '+actor.maxHp:'離脱');
  });
  const lamp=el('lantern-status');
  lamp.hidden=alive===battle.echoes.length||recall.used;
  if(!lamp.hidden){
    text('lantern-status',recall.target?ROLES[recall.target.build.role].name+'を呼び戻し中':'魂灯の輪へ');
    lamp.style.setProperty('--recall',100*ratio(recall.ticks,HZ)+'%');
  }
  cooldown('skill',p.skillCd,ROLES[p.role].cooldown);
  cooldown('dash',p.dashCd,battle.stats.dashCd);
  const chief=battle.enemies.find(e=>e.major&&e.alive);
  el('boss').hidden=!chief;
  if(chief){
    el('boss').classList.toggle('enraged',!!chief.enraged);
    text('boss-name',chief.name);
    text('boss-phase',chief.enraged?'後半':'前半');
    const meter=el('boss').querySelector('.meter');
    meter.setAttribute('aria-valuenow',chief.hp);meter.setAttribute('aria-valuemax',chief.maxHp);
    meter.querySelector('i').style.transform='scaleX('+ratio(chief.hp,chief.maxHp)+')';
  }
}
