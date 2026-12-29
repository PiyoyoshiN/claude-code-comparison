import {FIELD_GUIDE} from '../content/field-guide.mjs';
import {TYPES} from '../content/enemies.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {TOWERS,towerById} from '../content/towers.mjs';

const regularFoes=room=>room.foes;
function speciesIn(region,notes,foes){
  const rooms=ROOMS.filter(room=>room.tower===region);
  return [...new Set(rooms.flatMap(foes))].filter(kind=>FIELD_GUIDE[kind]||notes[kind]?.portrait||notes[kind]?.guardian);
}

const foeName=(kind,notes)=>notes[kind]?.locked?'？？？':TYPES[kind].name;
function specimen(kind,notes){
  const page=notes[kind];
  if(page?.guardian)return '<span class="guide-guardian'+(page.locked?' silhouette':'')+
    '" data-guardian="'+kind+'" aria-hidden="true" style="--row:'+page.row+'"></span>';
  if(notes[kind]?.portrait)return '<canvas class="foe-sprite" data-specimen="'+kind+'" aria-hidden="true" width="44" height="44" style="background:none"></canvas>';
  return '<span class="foe-sprite" aria-hidden="true" style="--row:'+FIELD_GUIDE[kind].row+'"></span>';
}

function entry(region,kind,notes,second=false){
  const base=notes[kind]||FIELD_GUIDE[kind],page=second?base.second:base;
  const backdrop=region==='tower'?'arena':region;
  const plate='<div class="specimen-plate" style="--landscape:url(./assets/'+backdrop+'.jpg)">'+
    '<div class="specimen-stage">'+specimen(kind,notes)+'</div>';
  if(page.locked)return plate+'</div><div class="specimen-notes"><h3>？？？</h3><p>この地域の番人を倒すと記録されます。</p></div>';
  const control=base.second?
    '<button type="button" class="pose-toggle" data-guide-form aria-pressed="'+second+'">'+(second?'第一形態へ':'第二形態へ')+'</button>':
    '<button type="button" class="pose-toggle" data-pose aria-pressed="false">構えを見る</button>';
  return plate+control+'</div>'+
    '<div class="specimen-notes"><h3>'+(second?page.name:foeName(kind,notes))+'</h3><p class="foe-attacks">'+page.attacks+'</p>'+
    '<dl><dt>予兆</dt><dd>'+page.tell+'</dd><dt>対処</dt><dd>'+page.counter+'</dd></dl></div>';
}

function pages(region,notes,foes){
  const kinds=speciesIn(region,notes,foes),first=kinds[0];
  return '<label class="field-select foe-select">魔物<select data-species>'+
    kinds.map(kind=>'<option value="'+kind+'">'+foeName(kind,notes)+'</option>').join('')+'</select></label>'+
    '<div class="field-spread"><article class="field-entry" aria-live="polite">'+entry(region,first,notes)+'</article>'+
    '<div class="foe-index" role="group" aria-label="魔物を選ぶ">'+kinds.map(kind=>
      '<button type="button" data-foe="'+kind+'" aria-pressed="'+(kind===first)+'">'+specimen(kind,notes)+'<span>'+foeName(kind,notes)+'</span></button>'
    ).join('')+'</div></div>';
}

export function guidePages(region,notes=FIELD_GUIDE,foes=regularFoes){
  return '<section class="field-guide" style="--field-ink:'+towerById[region].accent+'">'+
    '<label class="field-select">出現地域<select data-region>'+TOWERS.map(t=>
      '<option value="'+t.id+'"'+(region===t.id?' selected':'')+'>'+t.name+'</option>'
    ).join('')+'</select></label><div class="field-pages">'+pages(region,notes,foes)+'</div></section>';
}

export function bindFieldGuide(dialog,notes=FIELD_GUIDE,foes=regularFoes){
  const guide=dialog.querySelector('.field-guide'),region=guide.querySelector('[data-region]');
  function drawSpecimens(root,ready=false){
    for(const canvas of root.querySelectorAll('[data-specimen]'))notes[canvas.dataset.specimen].portrait(canvas,ready);
  }
  drawSpecimens(guide);
  function selectFoe(kind,second=false){
    guide.querySelector('[data-species]').value=kind;
    for(const item of guide.querySelectorAll('[data-foe]')){
      item.setAttribute('aria-pressed',String(item.dataset.foe===kind));
    }
    const article=guide.querySelector('.field-entry');
    article.innerHTML=entry(region.value,kind,notes,second);
    drawSpecimens(article);
  }
  guide.addEventListener('change',event=>{
    if(event.target===region){
      guide.style.setProperty('--field-ink',towerById[region.value].accent);
      guide.querySelector('.field-pages').innerHTML=pages(region.value,notes,foes);
      drawSpecimens(guide);
    }
    if(event.target.matches('[data-species]'))selectFoe(event.target.value);
  });
  guide.addEventListener('click',event=>{
    const item=event.target.closest('[data-foe]');
    if(item)selectFoe(item.dataset.foe);
    const form=event.target.closest('[data-guide-form]');
    if(form){
      selectFoe(guide.querySelector('[data-species]').value,form.getAttribute('aria-pressed')!=='true');
      guide.querySelector('[data-guide-form]').focus({preventScroll:true});
    }
    const toggle=event.target.closest('[data-pose]');
    if(toggle){
      const active=toggle.closest('.specimen-plate').classList.toggle('show-pose');
      drawSpecimens(toggle.closest('.specimen-plate'),active);
      toggle.setAttribute('aria-pressed',String(active));
      toggle.textContent=active?'通常の姿へ':'構えを見る';
    }
  });
}
