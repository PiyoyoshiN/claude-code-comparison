// All entry points share the existing volume preferences and master switch.
export function soundSettings(audio){
  const level=(channel,label)=>{
    const value=audio.levels[channel];
    return '<div class="level-row"><label for="level-'+channel+'">'+label+'</label>'+
      '<output for="level-'+channel+'">'+value+'%</output>'+
      '<input type="range" min="0" max="100" step="1" id="level-'+channel+'" data-level="'+channel+
      '" value="'+value+'" aria-valuetext="'+value+'%" style="--value:'+value+'%"></div>';
  };
  return '<div class="levels"><div class="master-row"><span id="master-label">音声</span>'+
    '<button type="button" role="switch" data-audible aria-labelledby="master-label" aria-checked="'+audio.enabled+'">'+
    (audio.enabled?'オン':'オフ')+'<i aria-hidden="true"></i></button></div>'+
    level('effects','効果音')+level('music','BGM')+'</div>';
}

export function bindSoundSettings(panel,audio,setSound,persist){
  const root=panel.querySelector('.levels'),toggle=root.querySelector('[data-audible]');
  toggle.onclick=()=>{
    setSound(!audio.enabled);
    toggle.firstChild.textContent=audio.enabled?'オン':'オフ';
    toggle.setAttribute('aria-checked',String(audio.enabled));
  };
  root.oninput=event=>{
    const slider=event.target,key=slider.dataset.level;
    if(!key)return;
    audio.setLevel(key,slider.valueAsNumber);
    const value=audio.levels[key]+'%';
    slider.previousElementSibling.value=value;
    slider.setAttribute('aria-valuetext',value);
    slider.style.setProperty('--value',value);
    persist();
  };
}
