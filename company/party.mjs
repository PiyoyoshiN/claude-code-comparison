import {HZ} from '../content/math.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {FAMILIES,SET_EFFECTS} from '../content/relics.mjs';
import {relicIcon} from '../ui/relics.mjs';
import {fieldCompany,lifeLevel,lifeStats,dodgeLevel} from './campaign.mjs';
import {ROLES,roleArt} from './roles.mjs';
import {catalog,label,weights,companySets,groupItems,series,stack,amount} from './gear.mjs';
import {scene,badge} from './journal.mjs';

export const lifeName=n=>n===1?'初代':'第'+n+'代';
const tiers=Object.keys(weights).reverse();
const ranked=(ids,gear)=>ids.slice().sort((a,b)=>tiers.indexOf(gear[a].tier)-tiers.indexOf(gear[b].tier));
const number=n=>Number(n.toFixed(2));
const face=role=>'<img class="portrait" alt="" src="'+roleArt(role)+'">';
const sets=(owned,gear)=>Object.entries(companySets(owned,gear)).filter(([,n])=>n>=3)
  .map(([family])=>FAMILIES[family]+'の揃い　'+SET_EFFECTS[family]);
const baseStats=s=>'体力 '+number(s.hp)+'　攻撃 '+number(s.power);
const training=member=>'回避 '+(dodgeLevel(member)===5?'MAX':'Lv.'+dodgeLevel(member)+'　'+(member.training||0)%2+' / 2室');

export function buildCard(build,caption){
  const role=ROLES[build.role],gear=catalog(build);
  const items=groupItems(ranked(Object.keys(build.relics),gear),gear).map(ids=>ids[0]);
  const icons=items.slice(0,4).map(id=>relicIcon(gear[id].icon)).join('');
  return '<div class="roster-row keeper" style="--ink:'+role.color+'">'+face(build.role)+
    '<div><strong>'+caption+'　'+role.name+' <b>Lv.'+lifeLevel(build)+'</b></strong>'+
    '<small>'+baseStats(build.stats||lifeStats(build))+'</small></div>'+
    (items.length?'<span class="keeper-items" aria-label="遺物'+items.length+'種">'+icons+(items.length>4?'＋'+(items.length-4):'')+'</span>':'')+'</div>';
}

function itemLine(id,gear,rank=1){
  const item=gear[id];
  return relicIcon(item.icon)+'<span class="item-info">'+badge(item.tier)+'<strong>'+label(id,gear)+'</strong>'+
    (rank>1?'<b> ×'+rank+'</b>':'')+(item.name?'<small>'+item.desc+'</small>':'')+'</span>';
}
export function carryChoices(offer){
  const gear=catalog(offer);
  return '<div class="carry-options">'+ranked(offer.items,gear).map(id=>
    '<button type="button" data-carry="'+id+'" data-tier="'+gear[id].tier+'" aria-pressed="false">'+
    itemLine(id,gear)+'<i aria-hidden="true"></i></button>').join('')+'</div>';
}

export function partyList(run){
  const deployed=new Set(fieldCompany(run));
  const row=(build,index,status)=>{
    const r=ROLES[build.role];
    return '<button type="button" class="roster-row" style="--ink:'+r.color+'" data-member="'+index+
      '" aria-controls="member-profile" aria-pressed="'+(build===run)+'">'+face(build.role)+
      '<span><small>'+lifeName(index+1)+'　'+status+'</small><strong>'+r.name+' <b>Lv.'+lifeLevel(build)+'</b></strong></span></button>';
  };
  const active=[],past=[];
  for(let i=run.company.length-1;i>=0;i--){
    const member=run.company[i],out=deployed.has(member);
    (out?active:past).push(row(member,i,out?'出撃':'記録'));
  }
  return '<div class="party-layout"><div class="party-selector" role="group" aria-label="隊員を選ぶ">'+
    row(run,run.company.length,run.phase==='won'?'帰還':'操作中')+active.join('')+
    (past.length?'<details><summary>過去の記録　'+past.length+'人</summary>'+past.join('')+'</details>':'')+
    '</div><div id="member-profile" aria-live="polite">'+profile(run,run.company.length)+'</div></div>';
}

export function profile(run,index){
  const member=run.company[index]||run,r=ROLES[member.role],s=member.stats||lifeStats(member);
  const gear=catalog(member),owned=member.relics,groups=groupItems(ranked(Object.keys(owned),gear),gear);
  const origin=ROOMS[member.origin??run.position];
  const bonuses=sets(owned,gear);
  if(member.vigor)bonuses.push('生命力 ＋'+member.vigor);
  if(member.skips)bonuses.push('見送り '+member.skips+'回　全能力 ＋'+12*member.skips+'%');
  return '<div class="member-banner landscape" style="'+scene(origin.tower)+';--ink:'+r.color+'">'+face(member.role)+
    '<div><small>'+lifeName(index+1)+'　／　'+(member===run?'現在地':'最終到達')+' '+(origin.index+1)+'室</small><h3>'+r.name+' <b>Lv.'+lifeLevel(member)+'</b></h3>'+
    '<span>'+baseStats(s)+'</span></div></div>'+
    '<div class="member-skill"><i class="gem star"></i><div><strong>'+r.skill+'</strong>　'+r.ability+
    (member===run?'':'<small>'+training(member)+'　'+r.tactic+'</small>')+'</div></div>'+
    '<div class="member-tools"><strong>装備　'+groups.length+'種</strong><button data-copy="'+index+'">能力をコピー</button></div>'+
    '<div class="member-scroll" tabindex="0" aria-label="装備の詳細">'+
    (bonuses.length?'<div class="member-bonus">'+bonuses.join('<br>')+'</div>':'')+
    (groups.map(ids=>{
      const id=ids[0],item=gear[id],key=item.series;
      const line=!key||stack(owned,key).count===1?itemLine(id,gear,owned[id]):relicIcon(item.icon)+
        '<span class="item-info"><strong>'+series[key].title+amount(key,stack(owned,key).total)+'</strong>'+
        '<small>'+ids.map(k=>badge(gear[k].tier)+'×'+owned[k]).join('　')+'</small></span>';
      return '<div class="member-item" data-tier="'+item.tier+'">'+line+'</div>';
    }).join('')||
     '<p class="panel-copy">初期装備</p>')+'</div>';
}

export function memberText(run,index){
  const member=run.company[index]||run,s=member.stats||lifeStats(member),r=ROLES[member.role];
  const gear=catalog(member);
  const lines=[lifeName(index+1)+' '+r.name+' Lv.'+lifeLevel(member),baseStats(s)+'　射程 '+number(s.reach)+'　攻撃間隔 '+number(s.cooldown/HZ)+'秒',
    r.skill+'　'+r.ability,...sets(member.relics,gear)];
  if(member!==run)lines.push(training(member));
  if(member.skips)lines.push('見送り '+member.skips+'回　全能力 ＋'+12*member.skips+'%');
  if(member.vigor)lines.push('生命力 ＋'+member.vigor);
  for(const ids of groupItems(ranked(Object.keys(member.relics),gear),gear)){
    const id=ids[0],item=gear[id],rank=member.relics[id],key=item.series;
    if(key&&(ids.length>1||rank>1)){
      const detail=ids.map(k=>'['+gear[k].tier+'] ×'+member.relics[k]).join(' ');
      lines.push(series[key].title+amount(key,stack(member.relics,key).total)+'　'+detail);
    }else lines.push('['+item.tier+'] '+(item.name?item.name+'　':'')+item.desc+(rank>1?' ×'+rank:''));
  }
  return lines.join('\n');
}

export async function handleParty(panel,run,button){
  if(button.dataset.member!==undefined){
    for(const b of panel.querySelectorAll('[data-member]'))b.setAttribute('aria-pressed',String(b===button));
    panel.querySelector('#member-profile').innerHTML=profile(run,Number(button.dataset.member));
  }
  if(button.dataset.copy!==undefined){
    const value=memberText(run,Number(button.dataset.copy));
    try{
      await navigator.clipboard.writeText(value);
      button.textContent='コピーしました';
    }catch{
      const area=document.createElement('textarea');
      area.readOnly=true;area.value=value;area.setAttribute('aria-label','コピー用の能力一覧');
      button.closest('.member-tools').after(area);area.select();area.focus();
      button.hidden=true;
    }
  }
}
