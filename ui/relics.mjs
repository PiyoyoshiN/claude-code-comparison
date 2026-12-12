import {RELICS,FAMILIES,SET_EFFECTS,familyCounts} from '../content/relics.mjs';
import {head,button,buttons} from './layout.mjs';

// The order of the 32 cells in assets/relics.png is independent of loot order.
const cells='edge tempo reach heart split spark siphon glide fang spine ribbon arc heel spring brake coil axle dial shade twin hush trail frost veil silver thread clapper cup choir knell pearl glass'.split(' ');
const cabinets={blade:{row:0,ink:'#f1a272'},gear:{row:1,ink:'#f2cf88'},echo:{row:2,ink:'#95e7d9'},bell:{row:3,ink:'#edb2ba'}};

export function relicIcon(id){
  const i=cells.indexOf(id);
  return `<i aria-hidden="true" class="relic-sprite" style="--col:${i%8};--row:${Math.floor(i/8)}"></i>`;
}

export function setPreview(owned,id){
  const family=RELICS[id].family,count=familyCounts(owned)[family];
  if(count>=3)return FAMILIES[family]+'の揃い発動中';
  if(count===2&&!owned[id])return FAMILIES[family]+'が3種揃う　'+SET_EFFECTS[family];
  return FAMILIES[family]+'の揃い　'+(count+(owned[id]?0:1))+' / 3種';
}

function itemStatus(meta,id){
  if(id===meta.carry)return '持ち込み中';
  return meta.found.includes(id)?'発見済み':'未発見';
}

function detail(meta,id){
  const item=RELICS[id],found=meta.found.includes(id),equipped=meta.carry===id;
  const action=found&&!equipped?`<button class="secondary" data-pack="${id}">持ち込み品にする</button>`:
    `<span class="pack-state">${equipped?'持ち込み品に設定済み':'遠征の報酬で選ぶと持ち込めます'}</span>`;
  return `${relicIcon(id)}<div><h3>${item.name}</h3><p>${item.desc}</p>${action}</div>`;
}

function cabinet(meta,id){
  const family=RELICS[id].family,style=cabinets[family];
  const items=cells.filter(key=>RELICS[key].family===family);
  const tabs=Object.entries(FAMILIES).map(([key,name])=>
    `<button data-family="${key}" aria-pressed="${key===family}">${name}</button>`).join('');
  const slots=items.map(key=>
    `<button data-inspect="${key}" aria-pressed="${key===id}">${relicIcon(key)}<span>${RELICS[key].name}</span><small>${itemStatus(meta,key)}</small></button>`).join('');
  return `<div class="relic-cabinet" style="--ink:${style.ink}">
    <div class="cabinet-tabs" role="group" aria-label="系統を選ぶ">${tabs}</div>
    <div class="cabinet-scene"><div class="cabinet-picture" aria-hidden="true" style="--row:${style.row}"></div>
    <div><h3>${FAMILIES[family]}の揃い</h3><p>同時に3種装備で<br><strong>${SET_EFFECTS[family]}</strong></p></div></div>
    <div class="cabinet-items" role="group" aria-label="遺物を調べる">${slots}</div>
    <div class="cabinet-detail" aria-live="polite">${detail(meta,id)}</div></div>`;
}

export function shelfHTML(meta){
  return head('遺物棚','gem','発見 '+meta.found.length+' / '+cells.length)+
    '<div class="shelf">'+cabinet(meta,meta.carry)+'</div>'+buttons(button('close','詰所に戻る'));
}

export function bindShelf(dialog,meta,pack){
  const shelf=dialog.querySelector('.shelf');
  shelf.addEventListener('click',event=>{
    const target=event.target.closest('button');
    if(!target)return;
    const {family,inspect,pack:id}=target.dataset;
    if(family){
      const selected=RELICS[meta.carry].family===family?meta.carry:
        meta.found.find(key=>RELICS[key].family===family)||cells.find(key=>RELICS[key].family===family);
      shelf.innerHTML=cabinet(meta,selected);
      shelf.querySelector(`[data-family="${family}"]`).focus({preventScroll:true});
      return;
    }
    const selected=inspect||id;
    if(!RELICS[selected])return;
    if(id&&meta.found.includes(id))pack(id);
    for(const slot of shelf.querySelectorAll('[data-inspect]')){
      slot.setAttribute('aria-pressed',String(slot.dataset.inspect===selected));
      slot.querySelector('small').textContent=itemStatus(meta,slot.dataset.inspect);
    }
    shelf.querySelector('.cabinet-detail').innerHTML=detail(meta,selected);
    if(id)shelf.querySelector(`[data-inspect="${id}"]`).focus({preventScroll:true});
  });
}
