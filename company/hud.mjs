import {HZ} from '../content/math.mjs';
import {ROLES,roleArt} from './roles.mjs';
import {ECHO_ABSENCE,suspended} from './lord.mjs';

const el=id=>document.getElementById(id);
const ratio=(a,b)=>Math.min(1,Math.max(0,a/b));
const text=(id,s)=>{const node=el(id);if(node.textContent!==s)node.textContent=s;};
const lastWords={shatter:'「すべての時を集めて、何が欲しかった……？」',erase:'「あなたを呼ぶ声も、わたしに頂戴。」',release:'「……やっと、一秒が過ぎた。」'};

export function hearts(hp,max){
  return Array.from({length:Math.ceil(max)},(_,i)=>{
    const value=ratio(hp-i,1);
    return '<i aria-hidden="true" class="heart-unit" style="--life:'+Math.round(value*100)+'%"></i>';
  }).join('');
}
const value=n=>n>0&&n<.01?'<0.01':String(Number(n.toFixed(2)));
function vitals(hp,max,shield){
  const ward=el('shield');
  ward.hidden=!shield;
  if(shield)text('shield','盾 '+value(shield));
  const node=el('hp');
  if(Number(node.getAttribute('aria-valuenow'))===hp&&Number(node.getAttribute('aria-valuemax'))===max)return;
  node.setAttribute('aria-valuenow',hp);node.setAttribute('aria-valuemax',max);
  node.setAttribute('aria-valuetext',value(hp)+' / '+value(max));
  node.classList.toggle('low',hp>0&&hp<=max*.25);
  node.title=value(hp)+' / '+value(max);
  node.innerHTML=max>13?hearts(hp>0?1:0,1)+'<span class="life-bar" aria-hidden="true"><i></i></span>':hearts(hp,max);
  if(max>13)node.style.setProperty('--health',100*ratio(hp,max)+'%');
}

export function prepareHud(battle){
  const boss=el('boss');
  el('touch-skill').disabled=!!battle.run.relics.double;
  boss.classList.toggle('lord',!!battle.lord);
  el('lord-words').hidden=true;
  el('foes').parentElement.hidden=true;
  el('control-meter').hidden=!!battle.lord||!battle.enemies.length||!!battle.room.guardian;
  el('signal').parentElement.classList.remove('above');
  delete boss.dataset.form;
  el('hero-face').src=roleArt(battle.player.role);
  el('companions').innerHTML=battle.echoes.map(g=>'<span><img src="'+roleArt(g.actor.role)+'" alt="'+ROLES[g.actor.role].name+'"><i></i></span>').join('');
  for(const kind of ['dash','skill']){
    const button=el('touch-'+kind);
    button.classList.remove('charging','ready-flash');
  }
}

function renderLord(e){
  const boss=el('boss'),form=String(e.form);
  if(boss.dataset.form!==form){
    boss.dataset.form=form;
    el('boss-face').src=roleArt('lord-'+form);
    text('boss-phase',e.form===2?'第二形態':'第一形態');
  }
}

export function controlRate(total,remaining){
  if(!total)return 0;
  return Math.floor(100*Math.max(0,Math.min(total,total-remaining))/total);
}

function renderControl(battle){
  const node=el('control-meter');
  if(node.hidden)return;
  const progress=controlRate(battle.enemies.length,battle.remaining);
  if(node.getAttribute('aria-valuenow')===String(progress))return;
  node.setAttribute('aria-valuenow',progress);
  node.style.setProperty('--claimed',progress+'%');
  text('control-value',progress+'%');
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
  vitals(p.hp,battle.stats.hp,p.shield);
  const e=battle.lord,counter=el('foes').parentElement;
  if(e){
    const returning=e.returnTicks>0&&!suspended(e);
    counter.hidden=!returning;
    if(returning){
      counter.style.setProperty('--return-progress',100*(1-e.returnTicks/ECHO_ABSENCE)+'%');
      text('foes',String(Math.ceil(e.returnTicks/HZ)).padStart(2,'0'));
    }
  }else renderControl(battle);
  const alive=battle.echoes.filter(g=>g.pose).length;
  el('sacrifice').hidden=!battle.run.relics.sacrifice||!alive||suspended(e);
  text('allies',alive+' / '+battle.echoes.length+'人');
  const slots=el('companions').children;
  battle.echoes.forEach(({actor,pose,erased},i)=>{
    const tile=slots[i];
    tile.classList.toggle('down',!pose);
    tile.style.setProperty('--health',100*ratio(actor.hp,actor.maxHp)+'%');
    tile.classList.toggle('erased',!!erased);
    tile.title=ROLES[actor.role].name+'　'+(pose?value(actor.hp)+' / '+value(actor.maxHp):erased?'帰還待ち':'離脱');
  });
  const lamp=el('lantern-status');
  lamp.hidden=!battle.canRecall||!battle.echoes.some(g=>!g.pose&&!g.sacrificed&&!g.erased);
  if(!lamp.hidden){
    text('lantern-status',recall.target?ROLES[recall.target.build.role].name+'を呼び戻し中':'魂灯の輪へ');
    lamp.style.setProperty('--recall',100*ratio(recall.ticks,HZ)+'%');
  }
  if(p.gear.double)text('skill-time','封印');
  else cooldown('skill',p.skillCd,p.skillTotal||ROLES[p.role].cooldown);
  cooldown('dash',p.dashCd,battle.stats.dashCd);
  if(p.gear.doubleDash&&p.dashStock)text('dash-time',p.dashStock+' / 2回');
  const chief=battle.enemies.find(e=>e.major&&e.alive);
  if(!chief)el('lord-words').hidden=true;
  el('boss').hidden=!chief;
  if(chief){
    el('boss').classList.toggle('enraged',!!chief.enraged);
    text('boss-name',chief.name);
    if(chief===battle.lord){
      renderLord(chief);
      const words=el('lord-words');
      words.hidden=!suspended(chief);
      if(!words.hidden)text('lord-words',lastWords[chief.mode]);
      el('signal').parentElement.classList.toggle('above',p.y>200);
    }
    else text('boss-phase',chief.enraged?'後半':'前半');
    const meter=el('boss').querySelector('.meter');
    meter.setAttribute('aria-valuenow',chief.hp);meter.setAttribute('aria-valuemax',chief.maxHp);
    meter.querySelector('i').style.transform='scaleX('+ratio(chief.hp,chief.maxHp)+')';
  }
}
