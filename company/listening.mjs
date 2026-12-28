import {ROLES} from './roles.mjs';
import {soundLabels} from './sound-list.mjs';
import {fieldClips,soundGroups} from '../content/field-sounds.mjs';

const sections=[
  ['星降り・天球儀',soundGroups.map((title,i)=>[title,Object.keys(fieldClips).filter(k=>fieldClips[k].group===i)])],
  ['職業',['通常攻撃','固有技'].map((title,i)=>[title,i?Object.keys(ROLES):
    ['swing','heavy',...Object.keys(soundLabels).filter(k=>k.startsWith('attack-'))]])],
  ['戦闘',[
    ['攻撃・防御',['hit','hit-alt','heavy-hit','echo-hit','guard','ward-hit','hurt','kill','dash','projectile']],
    ['共闘・遺物',['crosscut','ally-down','ally-return','relic']],
    ['番人の予告',['tell-tower','tell-forge','tell-sky','tell-tide','tell-clock']],
    ['番人の攻撃',['gear-drop','tide-surge']],
    ['番人の後半・撃破',['phase-tower','phase-forge','phase-sky','phase-tide','guardian-fall']]
  ]],
  ['遠征',[
    ['共闘',['answer','footsteps']],
    ['記録',['title','complete','unlock']]
  ]]
];

function list(index){
  return sections[index][1].map(([title,keys])=>
    '<section class="cue-section"><h3>'+title+'</h3><div>'+keys.map(name=>
      '<button type="button" data-listen="'+name+'" aria-pressed="false">'+soundLabels[name]+'</button>'
    ).join('')+'</div></section>').join('');
}
export function listeningRoom(audio){
  const volume=(channel,label)=>'<label><span>'+label+'</span><input type="range" min="0" max="100" step="1" data-level="'+channel+
    '" value="'+audio.levels[channel]+'"><output>'+audio.levels[channel]+'%</output></label>';
  return '<div class="listening"><div class="levels"><div>'+volume('effects','効果音')+volume('music','BGM')+'</div>'+
    '<div><button type="button" data-audible aria-pressed="'+audio.enabled+'">音声'+(audio.enabled?'オン':'オフ')+'</button>'+
    '<button type="button" data-music aria-pressed="false">BGMを試聴</button></div></div>'+
    '<div class="cue-groups" role="group" aria-label="効果音の種類">'+sections.map(([title],index)=>
      '<button type="button" aria-pressed="'+(index===0)+'" data-group="'+index+'">'+title+'</button>').join('')+
    '</div><div class="cue-list">'+list(0)+'</div><div class="listen-status" role="status"></div></div>';
}

// Preview on user gestures only. Borrow the current music track while paused,
// restoring its previous playback position before the fight can resume.
export function bindListeningRoom(panel,audio,toggle,persist){
  const root=panel.querySelector('.listening'),status=root.querySelector('.listen-status');
  const mute=root.querySelector('[data-audible]'),music=root.querySelector('[data-music]');
  const mix=audio.combat,oldTrack=audio.track,oldOffset=audio.musicOffset;
  let selected=null,serial=0;
  const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
  function stopClip(){
    serial++;mix.stop();
    if(selected)pressed(selected,false);
    selected=null;status.textContent='';
  }
  function stopMusic(){
    audio.setMusicPlaying(false);audio.track=oldTrack;audio.musicOffset=oldOffset;
    pressed(music,false);music.textContent='BGMを試聴';
  }
  function stop(){stopClip();stopMusic();}
  function available(key){
    if(!audio.enabled){status.textContent='音声がオフです。';return false;}
    if(!audio.levels[key]){status.textContent=(key==='effects'?'効果音':'BGM')+'の音量が0です。';return false;}
    return true;
  }
  root.addEventListener('input',event=>{
    const slider=event.target,key=slider.dataset.level;
    if(!key)return;
    audio.setLevel(key,slider.valueAsNumber);persist();
    slider.nextElementSibling.textContent=audio.levels[key]+'%';
    if(!selected)status.textContent='';
  });
  root.addEventListener('click',async event=>{
    const button=event.target.closest('button');if(!button)return;
    const {group,listen}=button.dataset;
    if(button===mute){
      stop();toggle();pressed(mute,audio.enabled);
      mute.textContent='音声'+(audio.enabled?'オン':'オフ');return;
    }
    if(button===music){
      if(audio.musicWanted){stopMusic();return;}
      if(!available('music'))return;
      audio.wake();
      if(!audio.context){status.textContent='音声を再生できません。';return;}
      audio.track=oldTrack||audio.tracks.observer;
      audio.musicOffset=audio.track.start;
      if(audio.musicBuffers.get(audio.track.path)===false)audio.musicBuffers.delete(audio.track.path);
      audio.setMusicPlaying(true);pressed(music,true);music.textContent='BGMを停止';
      if(!selected)status.textContent='';return;
    }
    const current=selected;stopClip();
    if(group!=null){
      for(const tab of root.querySelectorAll('[data-group]'))pressed(tab,tab===button);
      root.querySelector('.cue-list').innerHTML=list(Number(group));return;
    }
    if(!listen||button===current||!available('effects'))return;
    selected=button;pressed(button,true);
    const id=serial;
    status.textContent=button.textContent;
    const finish=()=>{
      if(id!==serial)return;
      selected=null;pressed(button,false);status.textContent='';
    };
    const played=await mix.preview(listen,finish).catch(()=>false);
    if(!played&&id===serial){finish();status.textContent='読み込めませんでした。もう一度お試しください。';}
  });
  return stop;
}
