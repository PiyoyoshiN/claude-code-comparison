function specimen(note){
  const {kind,guardian,portrait,row}=note;
  if(guardian)return '<span class="guide-guardian" data-guardian="'+kind+'" aria-hidden="true" style="--row:'+row+'"></span>';
  if(portrait)return '<canvas class="foe-sprite" data-specimen="'+kind+'" aria-hidden="true" width="44" height="44"></canvas>';
  return '<span class="foe-sprite" aria-hidden="true" style="--row:'+row+'"></span>';
}

export function guidePages(notes){
  const entries=Object.values(notes);
  function group(guardian,label){
    const tiles=entries.filter(n=>n.guardian===guardian).map(note=>{
      const name=note.locked?'？？？':note.name;
      return '<button type="button" data-foe="'+note.kind+'" aria-label="'+name+'"'+(note.locked?' disabled':'')+'>'+
        '<span class="foe-art'+(note.locked?' silhouette':'')+'">'+specimen(note)+'</span><span class="foe-name">'+name+'</span></button>';
    });
    return '<section class="foe-group'+(guardian?' keepers':'')+'"><h3>'+label+'</h3>'+
      '<div class="foe-index">'+tiles.join('')+'</div></section>';
  }
  return '<div class="field-guide">'+group(false,'魔物')+group(true,'番人')+'</div>';
}

const lock='<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7">'+
  '<path d="M7 10V7a5 5 0 0 1 10 0v3M4 10h16v11H4zM12 14v4"/><circle cx="12" cy="14" r="1" fill="currentColor"/></svg>';
function memo(note){
  if(!note.guardian)return '';
  return note.memo?'<details class="keeper-memo"><summary>メモ</summary><p>'+note.memo+'</p></details>':
    '<div class="keeper-memo sealed">'+lock+'メモ<small>撃破で解放</small></div>';
}

function traits(page){
  return '<h3>'+page.name+'</h3><p class="foe-attacks">'+page.attacks+'</p><dl><dt>予兆</dt><dd>'+page.tell+'</dd></dl>';
}

export function specimenPage(note){
  if(!note||note.locked)return '';
  const region=note.regions[0],backdrop=region.id==='tower'?'arena':region.id;
  const control=note.second?'<button type="button" class="pose-toggle" data-guide-form aria-pressed="false">第二形態へ</button>':
    note.kind==='lord'?'':'<button type="button" class="pose-toggle" data-pose aria-pressed="false">構えを見る</button>';
  return '<article class="field-entry" style="--field-ink:'+region.accent+'">'+
    '<div class="specimen-plate" style="--landscape:url(./assets/'+backdrop+'.jpg)"><div class="specimen-stage">'+
    specimen(note)+'</div>'+control+'</div><div class="specimen-notes">'+
    '<div class="foe-traits" aria-live="polite">'+traits(note)+'</div>'+
    '<dl><dt>出現地域</dt><dd>'+note.regions.map(r=>'<span>'+r.name+'</span>').join('')+'</dd></dl>'+
    memo(note)+'</div></article>';
}

export function drawSpecimens(root,notes,ready=false){
  for(const canvas of root.querySelectorAll('[data-specimen]'))notes[canvas.dataset.specimen].portrait(canvas,ready);
}

export function bindSpecimen(root,note){
  const plate=root.querySelector('.specimen-plate'),button=plate.querySelector('button');
  const draw=ready=>{if(note.portrait)note.portrait(plate.querySelector('canvas'),ready);};
  draw(false);
  if(!button)return;
  button.onclick=()=>{
    const active=button.getAttribute('aria-pressed')!=='true';
    button.setAttribute('aria-pressed',String(active));
    if(note.second){
      root.querySelector('.foe-traits').innerHTML=traits(active?note.second:note);
      button.textContent=active?'第一形態へ':'第二形態へ';
    }else{
      plate.classList.toggle('show-pose',active);
      button.textContent=active?'通常の姿へ':'構えを見る';
      draw(active);
    }
  };
}
