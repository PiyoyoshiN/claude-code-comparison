import {HZ} from '../content/math.mjs';
import {ROLES,roleArt} from './roles.mjs';
import {ECHO_ABSENCE,RECLAIM_WINDOW,suspended} from './lord.mjs';

const el=id=>document.getElementById(id);
const ratio=(a,b)=>Math.min(1,Math.max(0,a/b));
const text=(id,s)=>{const node=el(id);if(node.textContent!==s)node.textContent=s;};
const lordMoves={
  hands:['断刻の針','針の間へ','斜線を避けろ'],debt:['時の取り立て','足跡から離れろ'],
  prison:['逆巻く時牢','輪を踏むな','外へ逃げろ'],eclipse:['十二時の蝕','扇の隙間へ','隣の扇へ'],
  reprise:['永劫回帰','時計と線を避けろ','一秒前の足跡','二秒前の十字']
};
const lordStates={arrive:'直前の回避で時を奪い返せ',shatter:'天球の檻',erase:'残響消去',release:'時の解放',recover:'反撃の好機'};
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
  node.innerHTML=max>13?hearts(hp>0?1:0,1)+'<b></b>':hearts(hp,max);
  if(max>13)node.lastChild.textContent=value(hp)+' / '+value(max);
}

export function prepareHud(battle){
  const boss=el('boss');
  boss.classList.toggle('lord',!!battle.lord);
  el('lord-words').hidden=true;
  const counter=el('foes').parentElement;
  counter.classList.remove('returning');
  counter.querySelector('span').textContent=battle.lord?'帰還':'残敵';
  el('signal').parentElement.classList.remove('above');
  delete boss.dataset.form;
  if(battle.lord&&!el('lord-hp')){
    boss.querySelector('.meter').insertAdjacentHTML('afterend',
      '<span id="lord-hp" aria-hidden="true"></span><span id="lord-cast" role="status">'+
      '<b id="lord-move"></b><i aria-hidden="true"></i><b id="lord-hint"></b></span>');
  }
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
  text('lord-hp',Math.max(0,Math.ceil(e.hp))+' / '+e.maxHp);
  const cast=el('lord-cast'),move=e.mode==='tell'&&lordMoves[e.attack];
  const step=move&&e.beats.length>1?[' Ⅰ',' Ⅱ',' Ⅲ'][e.step]:'';
  text('lord-move',move?move[0]+step:'');
  text('lord-hint',move?move[1+e.step]:lordStates[e.mode]??'');
  cast.classList.toggle('casting',!!move);
  cast.classList.toggle('reclaim',!!move&&e.timer<=RECLAIM_WINDOW);
  if(move){
    cast.style.setProperty('--cast',100*(1-ratio(e.timer,e.tellLength))+'%');
    cast.style.setProperty('--window',100*ratio(RECLAIM_WINDOW,e.tellLength)+'%');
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
  vitals(p.hp,battle.stats.hp,p.shield);
  const e=battle.lord,counter=el('foes').parentElement;
  if(e){
    const returning=e.returnTicks>0&&!suspended(e);
    counter.classList.toggle('returning',returning);
    counter.hidden=!returning;
    if(returning){
      counter.style.setProperty('--return-progress',100*(1-e.returnTicks/ECHO_ABSENCE)+'%');
      text('foes',String(Math.ceil(e.returnTicks/HZ)).padStart(2,'0'));
    }
  }else{
    counter.hidden=false;
    text('foes',String(battle.remaining).padStart(2,'0'));
  }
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
  cooldown('skill',p.skillCd,p.skillTotal||ROLES[p.role].cooldown);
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
