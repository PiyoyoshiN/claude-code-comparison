import {FIELD_GUIDE} from '../content/field-guide.mjs';
import {TYPES} from '../content/enemies.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {TOWERS,towerById} from '../content/towers.mjs';
import {head,button,buttons} from './layout.mjs';

function speciesIn(region){
  const rooms=ROOMS.filter(room=>room.tower===region);
  return [...new Set(rooms.flatMap(room=>room.foes))].filter(kind=>FIELD_GUIDE[kind]);
}

function specimen(kind){
  return '<span class="foe-sprite" aria-hidden="true" style="--row:'+FIELD_GUIDE[kind].row+'"></span>';
}

function entry(region,kind,notes){
  const page=notes[kind]||FIELD_GUIDE[kind];
  const rooms=ROOMS.filter(room=>room.tower===region&&room.foes.includes(kind));
  const backdrop=region==='tower'?'arena':region;
  return '<div class="specimen-plate" style="--landscape:url(./assets/'+backdrop+'.jpg)">'+
    '<div class="specimen-stage">'+specimen(kind)+'</div>'+
    '<button type="button" class="pose-toggle" data-pose aria-pressed="false">構えを見る</button></div>'+
    '<div class="specimen-notes"><h3>'+TYPES[kind].name+'</h3><p class="foe-attacks">'+page.attacks+'</p>'+
    '<dl><dt>予兆</dt><dd>'+page.tell+'</dd><dt>対処</dt><dd>'+page.counter+'</dd></dl>'+
    '<details><summary>出現する部屋 <small>'+rooms.length+'</small></summary><p>'+rooms.map(r=>r.name).join('・')+'</p></details></div>';
}

function pages(region,notes){
  const kinds=speciesIn(region),first=kinds[0];
  return '<label class="field-select foe-select">魔物<select data-species>'+
    kinds.map(kind=>'<option value="'+kind+'">'+TYPES[kind].name+'</option>').join('')+'</select></label>'+
    '<div class="field-spread"><article class="field-entry" aria-live="polite">'+entry(region,first,notes)+'</article>'+
    '<div class="foe-index" role="group" aria-label="魔物を選ぶ">'+kinds.map(kind=>
      '<button type="button" data-foe="'+kind+'" aria-pressed="'+(kind===first)+'">'+specimen(kind)+'<span>'+TYPES[kind].name+'</span></button>'
    ).join('')+'</div></div>';
}

export function guidePages(region,notes=FIELD_GUIDE){
  return '<section class="field-guide" style="--field-ink:'+towerById[region].accent+'">'+
    '<label class="field-select">出現地域<select data-region>'+TOWERS.map(t=>
      '<option value="'+t.id+'"'+(region===t.id?' selected':'')+'>'+t.name+'</option>'
    ).join('')+'</select></label><div class="field-pages">'+pages(region,notes)+'</div></section>';
}

export function fieldGuideHTML(region,inBattle){
  return head('魔物手帳','book','鐘守の観察記録')+guidePages(region)+buttons(button('close',inBattle?'一時停止に戻る':'詰所に戻る'));
}

export function bindFieldGuide(dialog,notes=FIELD_GUIDE){
  const guide=dialog.querySelector('.field-guide'),region=guide.querySelector('[data-region]');
  function selectFoe(kind){
    guide.querySelector('[data-species]').value=kind;
    for(const item of guide.querySelectorAll('[data-foe]')){
      item.setAttribute('aria-pressed',String(item.dataset.foe===kind));
    }
    guide.querySelector('.field-entry').innerHTML=entry(region.value,kind,notes);
  }
  guide.addEventListener('change',event=>{
    if(event.target===region){
      guide.style.setProperty('--field-ink',towerById[region.value].accent);
      guide.querySelector('.field-pages').innerHTML=pages(region.value,notes);
    }
    if(event.target.matches('[data-species]'))selectFoe(event.target.value);
  });
  guide.addEventListener('click',event=>{
    const item=event.target.closest('[data-foe]');
    if(item)selectFoe(item.dataset.foe);
    const toggle=event.target.closest('[data-pose]');
    if(toggle){
      const active=toggle.closest('.specimen-plate').classList.toggle('show-pose');
      toggle.setAttribute('aria-pressed',String(active));
      toggle.textContent=active?'通常の姿へ':'構えを見る';
    }
  });
}
