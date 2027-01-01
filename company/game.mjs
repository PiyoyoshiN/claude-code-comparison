import {dialogue} from './guardian-scenes.mjs';
import {arrivalPlayer,firstArrival,introductions} from './arrival.mjs';
import {canReplaceSignal} from '../ui/signal.mjs';
import {visitSounds} from '../content/field-sounds.mjs';
import {soundSettings,bindSoundSettings} from './listening.mjs';
import {icon} from '../art.mjs';
import {prepareLanternArt} from './lantern-art.mjs';
import {FieldRenderer} from './camera.mjs';
import {CompanyAudio} from './sound.mjs';
import {prepareStars} from './star-art.mjs';
import {titles,earnedTitles,battleTitles,titleList,titleName,titleNotice,previousTitles} from './honours.mjs';
import {createEpilogue,END_SECONDS} from './epilogue.mjs';
import {prepareCompanySprites} from './sprites.mjs';
import {prepareClockArt} from './clock.mjs';
import {prepareLordArt} from './lord-art.mjs';
import {suspended,lordArena} from './lord.mjs';
import {arenaFor} from '../content/arenas.mjs';
import {HZ} from '../content/math.mjs';
import {HARD} from '../content/enemies.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {scene,checkpointStatus,mapDetails,report,gearList,rewardCard,filterGear,bonusLabel} from './journal.mjs';
import {lifeName,buildCard,partyList,handleParty,carryChoices} from './party.mjs';
import {prepareHud,renderHud} from './hud.mjs';
import {guidePages,specimenPage,drawSpecimens,bindSpecimen} from '../ui/field-guide.mjs';
import {guideNotes,knownFoes,mergeSightings,species} from './bestiary.mjs';
import {lockedPortrait,hardUnlock} from './unlocks.mjs';
import {catalog} from './gear.mjs';
import {TOWERS,towerById} from '../content/towers.mjs';
import {CompanyBattle} from './battle.mjs';
import {SAVE_KEY,expedition,sharedCompanyFor,currentRoom,fieldCompany,lifeStats,lifeLevel,settleRoom,succeedLife,inheritanceFor,
  loot,advanceRoom,readExpedition,retryPosition,restartOptions,chooseRestart,rewardExtras,starLoot,lateReward} from './campaign.mjs';
import {ROLES,availableRoles,GUARDIAN_JOBS,roleArt} from './roles.mjs';

const el=id=>document.getElementById(id);
const field=el('field'),landing=el('landing'),canvas=el('arena'),dialog=el('company-dialog'),panel=el('panel');
const shell=document.querySelector('.company-shell');
const debug=new URLSearchParams(location.search).get('debug')==='1'?await import('./debug.mjs'):null;
// The binding and cancel gesture are under review. Keep them on the test route.
const autoAttack=debug?(await import('./attack-toggle.mjs')).attackToggle(el('touch-attack')):null;
const renderer=new FieldRenderer(canvas);
const trialSeen=new Set();
const soundKey=SAVE_KEY+'.sound';
let debugSettings=debug?.initialSettings,debugStep=0,trialTools;
let sightings=new Set(),pendingFoes=[];
let saved=null,rosterRecord=[],sound=true,earned=[],awarded=[],equipped='',film=null;
try{
  if(!debug){
    const data=JSON.parse(localStorage.getItem(SAVE_KEY));
    saved=readExpedition(data);
    rosterRecord=sharedCompanyFor(data,saved);
    if(data?.version===1){
      earned=earnedTitles(data.titles,saved);
      sightings=knownFoes(saved,earned,data.seen);
      if(earned.includes(data.equipped))equipped=data.equipped;
      if(saved?.phase==='battle'&&Array.isArray(data.pending))awarded=earned.filter(id=>data.pending.includes(id));
    }
  }
  sound=localStorage.getItem(soundKey)!=='off';
}catch{/* Storage is optional. */}
// Start the shared sprites and just the floor most likely to be entered.
prepareCompanySprites();
const first=saved&&saved.phase!=='won'?currentRoom(saved):ROOMS[0];
renderer.prepareRoom(first.foes[0]==='lord'?lordArena:arenaFor(first),first.tower);
const audio=new CompanyAudio(sound);
const levelsKey=soundKey+'.levels';
try{
  const levels=JSON.parse(localStorage.getItem(levelsKey));
  for(const key of Object.keys(audio.levels))audio.setLevel(key,levels?.[key]);
}catch{/* Keep the original balance. */}
const cover=el('living-cover');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const portraitScreen=matchMedia('(orientation: portrait)');
const touchLayout=matchMedia('(pointer: coarse), (max-width: 780px)');
const motionKey=SAVE_KEY+'.cover';
let motionAvailable=!!cover.canPlayType('video/mp4'),motionChoice=null;
try{motionChoice=localStorage.getItem(motionKey);}catch{/* Session only. */}
const motionEnabled=()=>motionChoice===null?!reducedMotion.matches&&!navigator.connection?.saveData:motionChoice==='on';
function autoCover(){
  if(!motionAvailable||!motionEnabled()||document.hidden||!titleMusic()){
    cover.pause();return;
  }
  if(!cover.hasAttribute('src'))cover.src=new URL('../assets/company/living-cover.mp4',import.meta.url).href;
  if(cover.paused)cover.play().catch(()=>{});
}
function toggleCover(){
  motionChoice=motionEnabled()?'off':'on';
  try{localStorage.setItem(motionKey,motionChoice);}catch{/* Session only. */}
  updateDisplayControls();autoCover();
}
cover.addEventListener('playing',()=>cover.classList.add('visible'));
cover.addEventListener('error',()=>{
  cover.classList.remove('visible');motionAvailable=false;updateDisplayControls();
});
reducedMotion.addEventListener('change',()=>{updateDisplayControls();autoCover();});
let run=null,battle=null,screen='',previous=0,debt=0,signalUntil=0,pauseOnEntry=false;
const keys=new Set(),buttonPointers={attack:new Set(),dash:new Set(),skill:new Set()};
let stickId=null,joyX=0,joyY=0,mouseId=null,mousePoint=null,attackEdge=false,dashEdge=false,skillEdge=false;
const two=n=>String(n).padStart(2,'0');
const btn=(action,label,kind='glass-action')=>'<button class="'+kind+'" data-action="'+action+'">'+label+'</button>';
const paint=(root=document)=>root.querySelectorAll('canvas[data-icon]').forEach(c=>icon(c,c.dataset.icon,c.dataset.ink));
const heading=(kicker,title)=>'<p class="dialog-kicker">'+kicker+'</p><h2 id="dialog-heading">'+title+'</h2>';
const copy=text=>'<p class="panel-copy">'+text+'</p>';
const actions=html=>'<div class="panel-actions">'+html+'</div>';
const roleName=build=>ROLES[build.role].name;
const portrait=id=>'<img class="portrait" src="'+roleArt(id)+'" alt="" decoding="async">';
const arrival=arrivalPlayer(el('arrival'),el('guardian-speech'),audio,reducedMotion,resetInput);
const active=()=>!arrival.open&&battle&&run.phase==='battle'&&!shell.inert&&!dialog.open&&!field.hidden;
function persist(equipOnly=false){
  if(debug||(!saved&&!equipOnly))return;
  try{
    // The expedition and the title book can be open in different tabs.
    let latest;
    try{latest=JSON.parse(localStorage.getItem(SAVE_KEY));}catch{/* Replace unreadable JSON at the next checkpoint. */}
    const data=equipOnly?latest:{version:1,run:saved};
    if(data?.version!==1)return;
    if(latest?.version===1){
      earned=earnedTitles(latest.titles,null,earned);
      if(!equipOnly&&Object.hasOwn(latest,'equipped'))equipped=earned.includes(latest.equipped)?latest.equipped:'';
    }
    data.seen=[...mergeSightings(sightings,latest?.seen)];
    const retired=previousTitles(latest);
    if(retired.length)data.retiredTitles=retired;
    data.titles=earned;
    data.equipped=equipped;
    if(!equipOnly){
      // Preserve a stronger representative saved in another tab too.
      const previous=sharedCompanyFor(latest,null);
      rosterRecord=sharedCompanyFor({version:1,roster:[...rosterRecord,...previous]},saved);
      if(rosterRecord.length)data.roster=rosterRecord;
      if(saved.phase==='battle'&&awarded.length)data.pending=awarded;
    }
    localStorage.setItem(SAVE_KEY,JSON.stringify(data));el('storage-note').hidden=true;
  }
  catch{el('storage-note').hidden=false;}
}
// A portal can announce an enemy several seconds before it appears.
// Persist only new sightings, without moving the checkpoint or consuming rewards.
function recordArrivals(){
  if(!pendingFoes.some(e=>e.mode!=='portal'))return;
  const first=firstArrival(pendingFoes);
  if(first){
    const guardian=pendingFoes.find(e=>e.kind===first&&e.mode!=='portal');
    const defeated=debug?debugSettings.defeated:run.mastery>0;
    const seen=debug?trialSeen.has(first)||(first==='boss'&&defeated):sightings.has(first);
    arrival.play(first,{
      lines:(debug?debug.dialogue:dialogue)(first,battle.echoes.length,defeated),first:!seen,
      focus:first==='lord'&&!debug?null:renderer.arrivalFocus(battle,guardian)
    });
    if(debug){trialSeen.add(first);pendingFoes=[];return;}
  }
  const count=sightings.size;
  for(const e of pendingFoes)if(e.mode!=='portal')sightings.add(e.kind);
  pendingFoes=pendingFoes.filter(e=>e.mode==='portal');
  if(sightings.size===count)return;
  try{
    const data=JSON.parse(localStorage.getItem(SAVE_KEY));
    if(data?.version!==1)return;
    data.seen=[...mergeSightings(sightings,data.seen)];
    localStorage.setItem(SAVE_KEY,JSON.stringify(data));
  }catch{el('storage-note').hidden=false;}
}
function writeCheckpoint(extra=[]){
  if(debug)return;
  // Carry notices for gear and inheritance to the next result, even across
  // a reload. Never interrupt the next fight or the ending with a popup.
  if(run.phase==='battle')awarded=[];
  const next=earnedTitles(earned,run,extra,false);
  awarded.push(...next.filter(id=>!earned.includes(id)));
  earned=next;
  saved=readExpedition({version:1,run});
  persist();
}
function setSound(enabled){
  sound=enabled;audio.setEnabled(sound);
  if(sound&&battle)prepareAudio();
  try{if(!debug)localStorage.setItem(soundKey,sound?'on':'off');}catch{/* Session only. */}
}
function sceneCue(){
  const r=currentRoom(run);
  if(battle.lord?.form===2)return 'eclipse';
  if(r.guardian)return {tower:'boss',forge:'warden',sky:'observer',tide:'priestess',heart:'lord'}[r.tower];
  return towerById[r.tower].cue;
}
function prepareAudio(){
  const room=currentRoom(run);
  audio.combat.prepare(visitSounds(battle));
  const cues=['pause','answer','footsteps',run.role,...battle.echoes.map(g=>g.build.role)];
  if(!debug){
    cues.push('title','complete','unlock');
    if(battle.lord)audio.prepareMusic(audio.tracks.credits);
    if(room.shelter)audio.prepareMusic(audio.tracks.post);
  }
  if(run.role!=='blade')audio.combat.prepare(['attack-'+run.role]);
  if(battle.lord)audio.prepareMusic(audio.tracks.eclipse);
  else if(room.guardian){
    cues.push('tell-'+room.tower);
    audio.combat.prepare(['phase-'+room.tower]);
  }
  if(battle.echoes.length)audio.combat.prepare(['ally-down','ally-return']);
  if(cues.includes('ward'))audio.combat.prepare(['ward-hit']);
  audio.prepare(cues);
}
function resetInput(){
  autoAttack?.reset();
  keys.clear();for(const pointers of Object.values(buttonPointers))pointers.clear();
  joyX=0;joyY=0;stickId=null;mouseId=null;mousePoint=null;
  attackEdge=false;dashEdge=false;skillEdge=false;el('stick').firstElementChild.style.transform='';
  for(const b of document.querySelectorAll('.touch-buttons .held'))b.classList.remove('held');
}
// WebKit can start a native pinch or a selection on the second finger.
// Only bind non-passive listeners during play so scrolling a menu stays native.
function guardField(e){
  if(!active()||!e.cancelable)return;
  // Preserve native taps on menu controls, but keep even a single finger
  // dragging the stick from panning an embedded browser's document.
  if(e.type==='touchstart'&&e.touches?.length===1&&!e.target.closest?.('#stick,.touch-buttons,#arena'))return;
  e.preventDefault();
}
function fieldInput(playing){
  document.body.classList.toggle('playing',playing);
  for(const event of ['contextmenu','selectstart','dragstart','gesturestart','gesturechange','gestureend','touchstart','touchmove']){
    if(playing)document.addEventListener(event,guardField,{passive:false});
    else document.removeEventListener(event,guardField);
  }
}
function dismiss(){
  if(dialog.open)dialog.close();
  screen='';resetInput();previous=performance.now();debt=0;
}
const closable=new Set(['resume','books','exit','journal','honours','abilities','guide','specimen','roster','codex','start','help','map','pause','leave','fresh','carry','sounds']);
let helpFromSettings=false,frameStopped=false;
const resting=()=>screen==='reward'&&!!battle?.room.shelter;
const titleMusic=()=>!debug&&!landing.hidden&&field.hidden&&!shell.inert&&!film&&screen!=='ended'&&screen!=='epilogue';
function playTitleMusic(){
  if(!titleMusic()||document.hidden)return;
  if(audio.track!==audio.tracks.menu)audio.beginFloor('menu');
  else audio.setMusicPlaying(true);
}
// Web Audio requires an initial trusted interaction on some browsers.
function wakeTitleAudio(){
  if(titleMusic()){playTitleMusic();audio.wake();}
}
document.addEventListener('click',wakeTitleAudio,true);
window.addEventListener('keydown',wakeTitleAudio,true);
function show(name,html){
  fieldInput(false);
  helpFromSettings=screen==='sounds'&&name==='help';
  dialog.dataset.screen=name;
  screen=name;resetInput();
  if(titleMusic())playTitleMusic();else audio.setMusicPlaying(resting()&&!document.hidden);
  autoCover();
  panel.innerHTML=html+(closable.has(name)&&name!=='pause'?'<button class="panel-close" aria-label="閉じる" data-action="close">×</button>':'');
  paint(panel);
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;(panel.querySelector('[autofocus]')||panel.querySelector('button:enabled'))?.focus({preventScroll:true});
}
function tell(message,duration=2250,kind=''){
  if(suspended(battle?.lord))return;
  if(!canReplaceSignal(el('signal').dataset.kind,signalUntil,performance.now(),kind))return;
  el('signal').dataset.kind=kind;
  el('signal').textContent=message;el('signal').hidden=false;signalUntil=performance.now()+duration;
}
const menu=landing.querySelector('.home-menu');
function selectMenu(button){
  if(!button||button.disabled||button.classList.contains('selected'))return;
  menu.querySelector('.selected')?.classList.remove('selected');
  button.classList.add('selected');
}
menu.addEventListener('focusin',e=>selectMenu(e.target.closest('button')));
menu.addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse')selectMenu(e.target.closest('button'));
});
function home(){
  if(frameStopped){frameStopped=false;requestAnimationFrame(frame);}
  const fromTitle=field.hidden&&dialog.open;
  fieldInput(false);dismiss();run=null;battle=null;field.hidden=true;landing.hidden=false;
  if(saved?.phase!=='battle')awarded=[];
  el('worn-title').hidden=!equipped;
  el('worn-title').textContent=titleName(equipped);
  el('load-error').hidden=true;
  document.body.classList.remove('in-field');audio.beginFloor(debug?null:'menu');
  if(document.hidden)audio.setMusicPlaying(false);
  else if(!debug)audio.wake();
  pendingFoes=[];
  if(debug){openDebug();return;}
  el('fresh').disabled=false;
  el('depart').disabled=!saved||saved.phase==='won';
  if(!fromTitle||!menu.querySelector('.selected:enabled'))selectMenu(menu.querySelector(':enabled'));
  autoCover();
}
function books(){
  const mastery=saved?.mastery||0;
  const entry=(id,icon,title,note,locked=false)=>
    '<button id="'+id+'" data-action="'+id+'"'+(locked?' disabled':'')+'><i class="gem '+icon+'"></i>'+
    '<b>'+title+'</b><small>'+note+'</small></button>';
  show('books',heading('鐘守の手帳','図鑑')+'<div class="book-index">'+
    entry('codex','book','職業図鑑',availableRoles(mastery).length+' / '+Object.keys(ROLES).length+' 職')+
    entry('bestiary','skull','魔物図鑑',sightings.size+' / '+species.length+' 種')+
    entry('abilities','chest','能力図鑑',mastery?'遺物一覧':'番人01撃破で解放',!mastery)+
    (field.hidden?'':entry('roster','book','隊員手帳','現在の装備・残響'))+'</div>'+
    actions(field.hidden?btn('home','タイトルへ'):btn('back','一時停止に戻る')));
}
function abilities(){
  if(!saved?.mastery)return;
  show('abilities',heading('図鑑','能力図鑑')+gearList(saved.phase==='inherit'?{}:saved.relics,catalog(saved),true,saved.mastery>=GUARDIAN_JOBS.length)+actions(btn('back','図鑑へ')));
}
function journal(){
  const cleared=saved?.mastery===GUARDIAN_JOBS.length;
  show('journal',heading('鐘守の手帳','プレイ記録')+report(saved)+
    btn('honours','<i class="gem bell"></i><b>称号</b><span>'+titleName(equipped)+'</span>'+
      (earned.length===titles.length?'全称号達成':earned.length+' / '+titles.length)+'　›','open-honours')+
    (cleared?btn('replay','星を眺める　▷　終幕を再生','replay-ending'):'')+
    actions(btn('home','タイトルへ')));
}
function honours(){
  const total=earned.length===titles.length?'全称号達成':'獲得　'+earned.length+' / '+titles.length;
  show('honours',heading(total,'称号')+
    '<div class="title-ribbon" role="status">'+wornLabel()+'</div>'+
    titleList(earned,saved?.mastery===GUARDIAN_JOBS.length,equipped)+
    actions(btn('back','プレイ記録へ')));
  panel.querySelector('.panel-close').focus({preventScroll:true});
}
function wornLabel(){
  return equipped?'名乗り中　<b>'+titleName(equipped)+'</b>':'称号なし';
}
function chooseTitle(target){
  const {title}=target.dataset;
  if(earned.includes(title)){
    equipped=equipped===title?'':title;
    for(const card of panel.querySelectorAll('[data-title]'))card.setAttribute('aria-pressed',String(card.dataset.title===equipped));
    panel.querySelector('.title-ribbon').innerHTML=wornLabel();
    persist(true);
  }
}
function area(index){
  const links=TOWERS.map((t,i)=>'<button data-area="'+i+'" aria-pressed="'+(index===i)+'">'+t.short+'</button>').join('');
  show('map',heading('プレイ記録','部屋一覧')+'<div class="area-tabs">'+links+'</div>'+
    mapDetails(saved,index)+actions(btn('back','プレイ記録へ')));
  panel.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
}
function fresh(){
  if(!saved||saved.phase==='won'){chooseFirst();return;}
  show('fresh',heading('初めから','最初の部屋から始めますか？')+
    copy('職を選ぶと今の進行を上書きします。各職の出撃残響、解放した職、称号は引き継ぎます。')+
    actions(btn('home','戻る')+btn('choose-first','職を選ぶ','gold-action')));
}
let selectedFoe='';
function guide(restore=false){
  const notes=guideNotes(saved?.mastery||0,sightings);
  const count=Object.values(notes).filter(n=>!n.locked).length;
  show('guide',heading('遭遇　'+count+' / '+species.length,'魔物図鑑')+guidePages(notes)+
    actions(btn('back','図鑑へ')));
  drawSpecimens(panel,notes);
  if(restore)panel.querySelector('[data-foe="'+selectedFoe+'"]')?.focus();
}
function inspectFoe(kind){
  const note=guideNotes(saved?.mastery||0,sightings)[kind];
  if(!note||note.locked)return;
  selectedFoe=kind;
  if(note.guardian)arrival.prepare(kind);
  show('specimen',heading(note.guardian?'番人':'魔物','魔物図鑑')+specimenPage(note)+
    actions((note.guardian?btn('replay-intro','登場演出を再生'):'')+btn('back','一覧へ')));
  bindSpecimen(panel,note);
}
// From the book or the test menu, render a throwaway encounter inside
// that menu. Never move the paused campaign camera or write a sighting.
let replayRenderer;
async function replayIntro(kind,lines){
  if(arrival.open||panel.inert)return;
  if(kind==='lord'){arrival.play(kind,{lines});return;}
  const room=ROOMS.find(r=>r.guardian&&r.foes[0]===kind);
  if(!room)return;
  const replay=el('field-replay'),speech=el('guardian-speech'),stage=speech.parentElement;
  const focus=document.activeElement,scroll=dialog.scrollTop;
  const sample=new CompanyBattle(expedition(412,'blade',0,room.index));
  replayRenderer??=new FieldRenderer(replay.querySelector('canvas'));
  panel.inert=true;
  const ready=await replayRenderer.prepareBattle(sample,[prepareCompanySprites()]);
  panel.inert=false;
  if(!ready||document.hidden){focus?.focus({preventScroll:true});return;}
  while(!firstArrival(sample.enemies)&&sample.age<2*HZ)sample.tick();
  const guardian=sample.enemies.find(e=>e.kind===kind);
  panel.hidden=true;replay.hidden=false;replay.append(speech);
  replayRenderer.enterRoom(room,false);replayRenderer.resize();replayRenderer.draw(sample);
  arrival.play(kind,{lines,focus:replayRenderer.arrivalFocus(sample,guardian),after:()=>{
    stage.append(speech);replay.hidden=true;panel.hidden=false;
    dialog.scrollTop=scroll;focus?.focus({preventScroll:true});
  }});
}
function openDebug(){
  const inBattle=battle?.phase==='active';
  show('debug',heading('開発用デバッグ','戦闘テスト')+copy('視野の変更は戦場だけに反映されます。遠征の記録は変わりません。')+
    '<div class="debug-intros">登場演出'+introductions.map(g=>
      '<button type="button" data-intro="'+g.kind+'" aria-label="'+g.boss+'の登場演出">'+g.number+'</button>').join('')+'</div>'+
    debug.screenings+debug.formMarkup(inBattle));
  debug.bindForm(el('debug-form'),debugSettings,startDebug);
  const listen=el('debug-listen');
  if(!sound)listen.textContent='音声オンで試聴';
  listen.onclick=async()=>{
    if(!sound)setSound(true);
    const name=el('debug-form').elements.clip.value;
    listen.disabled=true;listen.textContent='読込中';
    const played=await audio.combat.preview(name).catch(()=>false);
    listen.textContent=played?'再生する':'再試行';listen.disabled=false;
  };
}
function syncDebugFloor(){
  renderer.floorOverlay=debugSettings.showFloor?debug.drawFloor:null;
  el('debug-floor').setAttribute('aria-pressed',String(debugSettings.showFloor));
}
function startDebug(settings,step=0,transition=false){
  if(shell.inert)return;
  const position=debug.trialRooms(settings)[step];
  if(position===undefined)return;
  debugSettings=settings;debugStep=step;
  run=debug.createRun({...settings,position});
  syncDebugFloor();
  trialTools(settings,step);
  enter({transition});
}
function retryDebug(){startDebug(debugSettings,debugStep);}
function moveTrial(step){startDebug(debugSettings,step,true);}
function changeTrialView(view){
  if(!active()||battle.room.guardian)return;
  debugSettings={...debugSettings,view};
  renderer.setView(view,battle.age,true);
  trialTools(debugSettings,debugStep);
  renderer.draw(battle);canvas.focus({preventScroll:true});
}
function roleChoices(mastery){
  const roles=availableRoles(mastery);
  const fielded=new Map(run?.phase==='inherit'?fieldCompany(run).map(g=>[g.role,g]):[]);
  return '<div class="choices role-grid" style="--columns:'+Math.min(4,roles.length)+'">'+roles.map(id=>{
    const r=ROLES[id],s=lifeStats({role:id,relics:{},vigor:0});
    const legacy=fielded.has(id)?inheritanceFor(run,id):null;
    return '<button class="choice-btn role-choice" data-role="'+id+'" style="--ink:'+r.color+'">'+portrait(id)+
      '<span class="role-body"><strong>'+r.name+'</strong><span class="role-numbers"><i class="gem ruby"></i>体力 '+s.hp+
      '　攻撃 '+s.power+'</span><small>'+r.tactic+'</small>'+
      '<b>'+r.skill+'</b><small>'+r.ability+'</small>'+
      (legacy?'<small class="legacy-option">遺物を継承　最大'+legacy.limit+'種</small>':'')+'</span></button>';
  }).join('')+'</div>';
}
function chooseFirst(){
  const unlocked=availableRoles(saved?.mastery||0);
  const allies=rosterRecord.filter(g=>unlocked.includes(g.role)).length;
  const option=saved?.mastery===GUARDIAN_JOBS.length?
    '<label class="reprise-option"><input type="checkbox" id="reprise"><strong>ハード</strong><span>敵の攻撃力'+HARD.attack+'倍、HP'+HARD.hp+'倍（番人04のみ'+HARD.priestessHp+'倍）。一行の直撃は0.2秒後にもう一度命中。</span></label>':'';
  const company=allies?'<label class="solo-option"><input type="checkbox" id="solo-run">'+
    '<b>単独で出発</b><span>残響'+allies+'人の記録を保持します。</span></label>':'';
  show('start',heading('初めから','最初の職を選ぶ')+(company||copy('倒れた鐘守は、装備と技を持ったまま次の仲間になります。'))+
    option+roleChoices(saved?.mastery||0)+actions(btn('home','タイトルへ','plain-action')));
}
function codex(){
  const open=availableRoles(saved?.mastery||0);
  const cards=Object.entries(ROLES).map(([id,r])=>{
    if(!open.includes(id))return '<article class="codex-card locked-job">'+
      lockedPortrait(id)+
      '<div class="codex-info"><small>未解放</small><strong>？？？</strong></div></article>';
    return '<article class="codex-card" style="--ink:'+r.color+'">'+portrait(id)+
      '<div class="codex-info"><small>選択可能</small><strong>'+r.name+'</strong>'+
      '<b>'+r.skill+'</b><span>'+r.ability+'</span></div></article>';
  }).join('');
  show('codex',heading('図鑑','職業図鑑')+
    '<div class="codex-grid">'+cards+'</div>'+actions(btn('back','図鑑へ','plain-action')));
}
function unlockBanner(run){
  if(!run.newJob)return '';
  const room=currentRoom(run),job=GUARDIAN_JOBS.find(j=>j.tower===room.tower),r=ROLES[job.role];
  return '<div class="unlock-banner" style="--ink:'+r.color+';--guardian-art:url('+roleArt(room.tower==='heart'?'lord-2':'guardian-'+room.tower)+')">'+portrait(job.role)+'<div><small>'+job.boss+'の継承職</small>'+
    '<strong>'+r.name+'</strong>'+
    '<em>'+(run.phase==='won'?'次の遠征から':'次の命から')+(room.tower==='tower'?'　／　能力図鑑 解放':'')+'</em></div></div>';
}

function restartPicker(){
  const selected=retryPosition(run);
  return '<fieldset class="restart"><legend>再出発する部屋</legend><div>'+restartOptions(run).map(index=>
    '<label><input type="radio" name="restart" value="'+index+'"'+(index===selected?' checked autofocus':'')+'>'+
    '<span>第'+(index+1)+'室</span><small>'+towerById[ROOMS[index].tower].short+'</small></label>'
  ).join('')+'</div></fieldset>';
}
function chooseLegacy(role,offer){
  const r=ROLES[role];
  show('carry',heading(lifeName(offer.generation)+'の'+r.name+'　／　'+offer.cleared+'室踏破','遺物の継承')+
    '<div class="carry-head" style="--ink:'+r.color+'">'+portrait(role)+'<span>各1段階ずつ継承</span>'+
    '<b id="carry-count" aria-live="polite">0 / '+offer.limit+'種</b></div>'+
    (restartOptions(run).length>1?copy('第'+(retryPosition(run)+1)+'室「'+ROOMS[retryPosition(run)].name+'」から再出発'):'')+
    carryChoices(offer)+actions(btn('previous','職を選び直す','plain-action')+
      '<button class="gold-action" data-continue="'+role+'">継承せず出発</button>'));
}

function toggleLegacy(button){
  const start=panel.querySelector('[data-continue]');
  const {limit}=inheritanceFor(run,start.dataset.continue);
  const selected=button.getAttribute('aria-pressed')==='true';
  const active=panel.querySelectorAll('[data-carry][aria-pressed=true]');
  if(!selected&&active.length===limit){
    if(limit!==1)return;
    active[0].setAttribute('aria-pressed','false');
  }
  button.setAttribute('aria-pressed',String(!selected));
  const count=panel.querySelectorAll('[data-carry][aria-pressed=true]').length;
  for(const option of panel.querySelectorAll('[data-carry]')){
    option.disabled=limit>1&&count===limit&&option.getAttribute('aria-pressed')==='false';
  }
  el('carry-count').textContent=count+' / '+limit+'種';
  start.textContent=count?'継承して出発':'継承せず出発';
}

async function beginLife(carried=0){
  const hint=touchLayout.matches?'剣で攻撃。星で':'Jで攻撃。Eで';
  writeCheckpoint(carried>=3?['heir']:[]);
  const joined=run.company.length>(run.normalCount||0)?run.company.at(-1):null;
  const message=!run.company.length&&!run.mastery?hint+ROLES[run.role].skill+'。':'';
  const started=await enter({message,joinedBuild:joined});
  if(started&&!entranceSound()){
    if(run.company.length)audio.cue('footsteps','joined');else audio.play('bell');
  }
}
function screenTest(scene){
  let after;
  if(!debug)return;
  const form=screen==='debug'?el('debug-form'):null,role=form?.elements.role.value||run?.role;
  const allies=form?new FormData(form).getAll('ally'):battle?.echoes.map(g=>g.actor.role);
  const preview=debug.previewFilm(scene,role,allies);
  if(!preview)return;
  if(form){
    const controls=[...panel.childNodes],scroll=dialog.scrollTop,focus=document.activeElement;
    after=()=>{
      show('debug','');
      panel.replaceChildren(...controls);dialog.scrollTop=scroll;
      focus?.focus({preventScroll:true});
    };
  }
  playFilm({...preview,title:'演出テスト',after,music:scene==='ending'});
}
function playEnding(replay=false){
  playFilm({
    title:'星を眺める',label:'真鍮の輪がほどけ、天球儀の観測者が流れ星を見上げる。',
    create:createEpilogue,seconds:END_SECONDS,stillAt:7.1,music:true,
    after:()=>{if(replay)journal();else{showResult({afterEnding:true});announceTitles();}}
  });
}
function playFilm(scene){
  show('epilogue','<h2 id="dialog-heading" hidden>'+scene.title+'</h2>'+
    '<canvas id="night-sky" role="img" aria-label="'+scene.label+'"></canvas>'+
    (scene.first?'':btn('end-film',reducedMotion.matches?'次へ':'スキップ','skip-film')));
  film={...scene,elapsed:0,frame:-1,still:reducedMotion.matches};
  frameEnding();
  if(debug&&film.music&&film.still){
    const activeFilm=film;
    prepareCompanySprites().decode().then(()=>{if(film===activeFilm)frameEnding();}).catch(()=>{});
  }
  if(film.music)audio.beginFloor('credits');
}
function frameEnding(){
  if(!film)return;
  film.draw=film.create(el('night-sky'),portraitScreen.matches);
  film.draw(film.still?film.stillAt:film.elapsed);
}
portraitScreen.addEventListener('change',frameEnding);
function endFilm(auto=false){
  if(!film||film.first&&!auto)return;
  const {after}=film;
  film=null;audio.beginFloor(null);
  after();
}
function advanceFilm(dt){
  if(document.hidden)return;
  film.elapsed+=dt;
  if(film.elapsed>=(film.still?Math.min(4,film.seconds):film.seconds)){endFilm(true);return;}
  if(!film.still&&film.frame!==Math.floor(film.elapsed*24)){
    film.frame=Math.floor(film.elapsed*24);film.draw(film.elapsed);
  }
}
function announceTitles(){
  if(!awarded.length)return;
  const unlock=awarded.includes('tower')||awarded.includes('heart');
  if(unlock)audio.cue('unlock','pick');
  audio.cue(earned.length===titles.length?'complete':'title','bell',false,unlock?.4:0);
}
function selectStar(item){
  const options=starLoot(run);
  const {fixed,fallback}=rewardExtras(run,item,options);
  const guaranteed=item==='rest'?[]:[item,...fixed];
  show('stars',heading('星降りの間','星の遺物をひとつ')+
    '<div class="choices relic-choices">'+options.map(id=>rewardCard(run.relics,id,[],null,catalog(run),guaranteed)).join('')+'</div>'+
    actions(btn('back','選び直す','plain-action')+btn('leave-star',fallback?'星を見送る　／　'+bonusLabel(run.relics,fallback,catalog(run)):'星の遺物を見送る')));
  panel.dataset.reward=item;
}
async function acceptReward(item,star=null){
  const passed=!star&&item!=='skip'&&starLoot(run).length>0;
  if(!advanceRoom(run,item,star))return;
  writeCheckpoint(passed?['pass']:[]);
  const started=await enter({equippedStar:!!star,transition:true});
  if(started&&!entranceSound(!!star))audio.play('pick');
}
function showResult({afterEnding=false}={}){
  if(debug){
    const course=debugSettings.course,cleared=battle.phase==='clear';
    const retry=btn('debug-retry',course?'この部屋で再戦':'同じ条件で再戦',cleared&&course?'glass-action':'gold-action');
    const restart=course?btn('debug-restart','連戦の最初から',cleared?'gold-action':'glass-action'):'';
    show('debug-end',heading('戦闘テスト',cleared?(course?'連戦クリア':'部屋をクリア'):'戦闘終了')+
      copy(currentRoom(run).name+'　／　'+roleName(run)+'　／　残響 '+run.company.length+'人')+
      actions((cleared?restart+retry:retry+restart)+btn('debug-settings','検証設定へ')+
        '<a class="plain-action" href="./index.html">通常版へ</a>'));
    return;
  }
  const notice=titleNotice(awarded,earned.length);
  if(run.phase==='inherit'){
    const last=run.company.at(-1),representative=fieldCompany(run).find(g=>g.role===last.role);
    const joined=representative===last;
    const note=joined?'':lifeName(run.company.indexOf(representative)+1)+'の'+roleName(last)+'（Lv.'+lifeLevel(representative)+'）が引き続き出撃します。';
    show('inherit',heading('第'+run.company.length+'の生涯　／　'+currentRoom(run).name,roleName(last)+(joined?'が仲間になった':'の生涯を記録した'))+
      notice+buildCard(last,lifeName(run.company.length))+
      (restartOptions(run).length>1?(note?copy(note):'')+restartPicker():
        copy(note+' 次の鐘守は第'+(retryPosition(run)+1)+'室「'+ROOMS[retryPosition(run)].name+'」から出発します。'))+
      roleChoices(run.mastery)+actions(btn('home','ここで中断','plain-action')));
  }else if(run.phase==='reward'){
    const room=currentRoom(run),next=ROOMS[run.position+1],options=loot(run),stars=starLoot(run);
    const choices=options.map(id=>{
      const {fixed,fallback}=rewardExtras(run,id,stars);
      return rewardCard(run.relics,id,fixed,fallback,catalog(run));
    }).join('')||btn('rest','次の部屋へ','gold-action');
    const skip=run.relics.bank&&options.length?btn('skip','報酬を見送る　全能力＋12%（累計＋'+(run.skips+1)*12+'%）'):'';
    const title=heading(two(run.position+1)+' / 30　'+room.name,room.shelter?'ひとときの休息':room.guardian?'番人を越えた':options.length?'遺物を選ぶ':'区画を踏破した');
    const late=lateReward(run);
    const perks=[];
    if(run.bird)perks.push(late?'金鈴鳥撃破':'金鈴鳥 ＋1');
    if(run.relics.bounty)perks.push('満ちる月 ＋1');
    if(late&&stars.length)perks.push('星の遺物も選択可能');
    if(stars.length&&!late)perks.push('このあと星の遺物を選択');
    if(run.lucky)perks.push('SR〜URの確率が2倍');
    if(room.shelter&&audio.track!==audio.tracks.post)audio.beginFloor('post',room);
    show('reward',(room.shelter?'<div class="atlas-banner landscape shelter" style="'+scene(room.tower)+'">'+title+
      '<span>'+room.shelter+'</span><span>ここで一息つき、体力が全回復した。</span></div>':title)+
      notice+unlockBanner(run)+
      (perks.length?'<p class="star-prize">'+perks.join('　／　')+'</p>':'')+
      (next.guardian?copy('次は番人　／　'+next.name):'')+
      (run.bonus?'<p class="inherit-note">3室踏破　最大体力＋1</p>':'')+
      '<div class="choices relic-choices">'+choices+'</div>'+actions(skip+btn('home','ここで中断','plain-action')));
  }else if(run.phase==='won'){
    show('won','<div class="return-scene">'+heading((run.reprise?'ハード　':'')+'全5地域・30室 踏破','最後の鐘を鳴らした')+'</div>'+
      hardUnlock(run,afterEnding)+notice+
      copy('鐘楼を抜けたのは、'+lifeName(run.company.length+1)+'の'+roleName(run)+'。'+
        (run.company.length?'帰還した残響は '+run.company.length+'人。仲間の手で '+run.echoKills+'体を倒しました。':'一度も倒れず、ひとりで帰還しました。'))+
      unlockBanner(run)+buildCard(run,titleName(equipped)||'最後の鐘守')+actions(btn('roster','歴代の仲間を見る','gold-action')+btn('home','タイトルへ')));
  }
}
function entranceSound(equippedStar=false){
  if(battle.lord)return null;
  if(equippedStar)return 'star-pick';
  if(battle.perks.freezeTicks)return 'ice-lock';
  return battle.encounter.stars?'star-room':null;
}
async function enter({message,joinedBuild,equippedStar=false,transition=false}={}){
  cover.pause();
  if(audio.track===audio.tracks.menu)audio.setMusicPlaying(false);
  if(run.phase==='battle'||(run.phase==='reward'&&currentRoom(run).shelter))audio.wake();
  sacrificeSlot=null;battle=new CompanyBattle(run);
  if(debug)debug.prepareBattle(battle,debugSettings);
  if(battle.echoes.length)prepareLanternArt();
  const joined=battle.echoes.find(g=>g.build===joinedBuild);
  if(joined)battle.markReturn(joined.actor);
  const room=currentRoom(run),role=ROLES[run.role];
  const preview=debug&&debugSettings.cut&&room.guardian&&!debugSettings.secondForm;
  // Replay on a new approach, never on a mid-room reload of a known guardian.
  const arriving=room.guardian&&(debug?preview:transition||!sightings.has(room.foes[0]));
  if(arriving&&run.phase==='battle')arrival.prepare(room.foes[0]);
  if(room.guardian||run.role==='weaver'||battle.echoes.some(g=>g.build.role==='weaver'))prepareClockArt();
  const images=[prepareCompanySprites()];
  if(battle.lord)images.push(prepareLordArt(battle));
  if(battle.encounter.bird)prepareStars();

  // Keep the previous screen until the first complete frame. Reward and class
  // choices are already checkpointed, so don't accept a second choice here.
  pauseOnEntry=document.hidden;
  shell.inert=panel.inert=true;
  field.setAttribute('aria-busy','true');
  const ready=await renderer.prepareBattle(battle,images);
  shell.inert=panel.inert=false;
  field.removeAttribute('aria-busy');
  if(!ready){
    home();
    if(!debug)el('load-error').hidden=false;
    return false;
  }
  dismiss();landing.hidden=true;field.hidden=false;document.body.classList.add('in-field');
  pendingFoes=run.phase!=='battle'?[]:battle.enemies.filter(e=>e.major?arriving:!debug&&!sightings.has(e.kind));
  if(room.guardian&&!battle.lord)el('boss-face').src=roleArt('guardian-'+room.tower);
  el('region').textContent=(debug?'戦闘テスト':(run.reprise?'ハード・':'')+towerById[room.tower].name)+'　／　'+two(run.position+1)+' / 30';
  el('room-name').textContent=room.name;el('skill-name').textContent=role.skill;
  el('field').classList.toggle('star-chamber',battle.encounter.stars);
  el('player-name').textContent=debug?role.name:lifeName(run.company.length+1)+' '+role.name;
  renderer.enterRoom(room,transition,debugSettings?.view);
  signalUntil=0;el('signal').hidden=true;prepareHud(battle);renderer.resize();renderer.draw(battle);renderHud(battle);
  if(run.phase!=='battle'){showResult();return false;}
  window.scrollTo(0,0);fieldInput(true);
  audio.beginFloor(sceneCue(),room);prepareAudio();
  canvas.focus({preventScroll:true});
  if(pauseOnEntry){openPause();return false;}
  recordArrivals();
  if(battle.lord){
    if(battle.lord.form===2)onEvent({type:'lord',form:2,cue:'awaken'});
    return true;
  }
  // Choose one entrance accent, even with several effects equipped.
  const cue=entranceSound(equippedStar);
  if(cue)audio.combat.field(cue);
  const rare=[battle.encounter.stars?'星降りの間':'',battle.encounter.bird?'金鈴鳥 出現':''].filter(Boolean).join('　／　');
  if(rare||message)tell(rare||message);
  return true;
}
function depart(){
  if(shell.inert||!saved||saved.phase==='won')return;
  const inherit=saved.phase==='inherit';
  const room=inherit?ROOMS[retryPosition(saved)]:currentRoom(saved);
  const allies=fieldCompany(saved);
  show('resume',heading('AFTERBELL','続きから')+
    '<div class="atlas-banner landscape" style="'+scene(room.tower)+'"><span id="journey-info">'+
    (saved.reprise?'ハード':'ノーマル')+'　／　'+towerById[room.tower].name+'</span>'+
    '<h3 id="saved-note">'+two(room.index+1)+'室　'+room.name+'</h3></div>'+
    '<div class="resume-hero">'+portrait(saved.role)+'<div><small>'+(inherit?'前の職':'職業')+'</small>'+
    '<b>'+roleName(saved)+'</b>　Lv.'+lifeLevel(saved)+'</div><span id="record-depth">'+checkpointStatus(saved)+'</span></div>'+
    '<div class="resume-team"><b>出撃残響　'+allies.length+'人</b>'+
    allies.map(g=>'<span>'+portrait(g.role)+roleName(g)+'</span>').join('')+'</div>'+
    actions(btn('home','戻る')+btn('resume','スタート','gold-action')));
  panel.querySelector('[data-action=resume]').focus({preventScroll:true});
}
function confirmExit(){
  const paused=!field.hidden;
  show('exit',heading('AFTERBELL','ゲームを終了しますか？')+
    (paused?copy('次回はこの部屋の入口から再開します。'):'')+
    actions(btn(paused?'back':'home','戻る')+btn('quit','終了')));
}
function confirmHome(){
  show('leave',heading('第'+two(run.position+1)+'室　'+currentRoom(run).name,'タイトルへ戻りますか？')+
    copy('「続きから」でこの部屋の入口から再開します。')+
    actions(btn('back','キャンセル')+btn('home','タイトルへ戻る')));
}
function quit(){
  // A regular browser tab can only be closed by its user.
  if(window.opener)window.close();
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  audio.combat.stop();
  show('ended',heading('AFTERBELL','ゲームを終了しました')+copy('このタブを閉じてください。')+actions(btn('home','タイトルへ')));
}
function roster(){
  const backLabel=run.phase==='won'?'帰還の記録へ':'図鑑へ';
  show('roster',heading('出撃残響　'+fieldCompany(run).length+'人　／　歴代　'+run.company.length+'人','隊員手帳')+
    partyList(run)+actions(btn('back',backLabel,'gold-action')));
}
function help(){
  const cleared=saved?.mastery===GUARDIAN_JOBS.length;
  show('help',heading('操作と継承','遊び方')+copy('5地域30室。敵を倒して遺物を選び、最後の部屋の番人を目指します。')+
    '<dl class="help-grid"><dt>移動</dt><dd>WASD・矢印キー ／ 左スティック</dd><dt>攻撃</dt><dd>J・Zまたは剣のボタンで攻撃。左クリック長押しで狙い撃ち。</dd>'+
    (autoAttack?'<dt>自動攻撃</dt><dd>Jか剣のボタンを0.6秒長押しで切り替えます。縁が薄黄色の間は、離しても攻撃を続けます。Zは押している間だけ手動で攻撃します。</dd>':'')+
    '<dt>回避</dt><dd>Space・K。残響を横切ると交差斬り。</dd><dt>固有技</dt><dd>E・X。画面右下のボタンでも発動。</dd>'+
    '<dt>犠牲の鐘</dt><dd>装備中はFまたは「犠牲」で仲間を選択。選んだ残響は次の部屋で復帰。</dd>'+
    '<dt>一時停止・再開</dt><dd>P・Esc ／ 画面のⅡで停止</dd></dl>'+
    copy('遺物は通常N〜UR'+(cleared?'、ハードはR〜UR＋':'')+'。能力値を上げる遺物は何枚でも重ねられます。会心は通常の2倍。仲間全体に働く同じ遺物は、出撃した中で最も高いランクが有効です。')+
    copy('通常戦ではカメラが鐘守を追います。画面の端の赤い矢印は敵、青緑の矢印は救出できる魂灯の方向です。番人戦では視野が広がります。')+
    copy('倒れると装備と能力はその残響に残り、次の鐘守は同じ地域の入口に戻ります。第30室で倒れたときは、各地域の入口から再出発できます。各職で最高レベルの一人が出撃し、同レベルなら新しい世代が引き継ぎます。')+
    copy('同じ職で再出発するときは、出撃中の同職の残響から遺物を各1段階ずつ継承できます。その残響が生前に1・6・12・18・24室を踏破するごとに、継承枠が1つずつ増えます。')+
    copy('仲間が倒れたら、魂灯の輪の中で1秒間戦線を守ると、体力半分で復帰します。呼び戻せるのは一室につき一人。離脱中の仲間も、次の部屋には全員そろいます。')+
    copy('星降りの間では星の遺物も選べます。第24〜29室は星を含めて基本2個。金鈴鳥の撃破で＋1個。'+(cleared?'ハード限定の「満ちる月」でさらに＋1個。':''))+
    copy('残響は戦闘終了時に生き残った部屋が2室増えるごとに回避が上達します。一時停止中に「図鑑」→「隊員手帳」で確認できます。')+
    copy('番人を倒すと次の命から新しい職を選べます。解放した職は次の遠征にも残ります。')+
    copy('同じ命で無倒の部屋を3つ抜けるごとに最大体力が1増えます（最大+3）。部屋の入口、死亡時、遺物選択時に自動保存します。')+actions(btn('back','戻る','gold-action')));
}
function manualPause(){
  if(!active())return;
  openPause();
  // Cue once on explicit input. Automatic pauses and submenus stay quiet.
  if(audio.enabled&&audio.levels.effects)audio.cue('pause','ui');
}
function openPause(){
  audio.combat.stop();
  const tip=battle.lord?'<details class="duel-tip"><summary>時の奪還</summary><p>足元の予兆が金色に変わる瞬間、範囲内で回避すると反撃し、全員の固有技の待ち時間が1秒縮まります。</p></details>':'';
  if(debug){
    show('pause',heading('戦闘テスト','一時停止')+tip+actions(btn('back','戦闘に戻る','gold-action')+
      btn('help','遊び方')+btn('debug-retry','同じ条件で再戦')+btn('debug-settings','検証設定へ')));
    return;
  }
  show('pause',heading('第'+two(run.position+1)+'室　'+currentRoom(run).name,'一時停止')+
    '<div class="pause-menu">'+btn('back','ゲームに戻る')+btn('sounds','設定')+btn('books','図鑑')+
    btn('leave','タイトルへ戻る')+btn('exit','ゲーム終了')+'</div>'+tip);
}
function settings(){
  const label=field.hidden?'タイトルへ':'一時停止に戻る';
  const display='<div class="display-controls">'+
    (field.hidden?'<button id="cover-motion" aria-controls="living-cover"></button>':'')+
    '<button id="display-fullscreen"></button></div>';
  show('sounds',heading('AFTERBELL','設定')+soundSettings(audio)+display+actions(btn('help','遊び方')+btn('back',label,'gold-action')));
  updateDisplayControls();
  if(el('cover-motion'))el('cover-motion').onclick=toggleCover;
  el('display-fullscreen').onclick=toggleFullscreen;
  bindSoundSettings(panel,audio,setSound,()=>{
    try{localStorage.setItem(levelsKey,JSON.stringify(audio.levels));}catch{/* Session only. */}
  });
}
function back(){
  if(screen==='ended'){home();return;}
  if(screen==='specimen'){guide(true);return;}
  if(screen==='map'||screen==='honours'){
    const titlesOpen=screen==='honours';
    journal();
    if(titlesOpen)panel.querySelector('[data-action=honours]').focus({preventScroll:true});
    return;
  }
  if(['codex','abilities','guide'].includes(screen)||(screen==='roster'&&run?.phase==='battle')){
    const origin=screen==='guide'?'bestiary':screen;
    books();el(origin).focus({preventScroll:true});return;
  }
  if(debug&&screen==='help'){openPause();return;}
  if(helpFromSettings){settings();panel.querySelector('[data-action=help]').focus({preventScroll:true});return;}
  if(!field.hidden&&['books','sounds','leave','exit'].includes(screen)){openPause();return;}
  if(screen==='carry'||screen==='stars'){showResult();return;}
  if(screen==='debug')audio.combat.stop();
  if(debug&&battle&&battle.phase!=='active'){showResult();return;}
  if(run?.phase==='won'){showResult();return;}
  if(!battle||field.hidden){home();return;}
  if(screen==='pause')audio.combat.stop();
  dismiss();fieldInput(true);audio.wake();audio.setMusicPlaying(!suspended(battle.lord));canvas.focus({preventScroll:true});
}
function onEvent(e){
  if(e.type==='lord'){
    if(e.cue==='shatter'||e.cue==='release'||e.cue==='erase'){
      el('signal').hidden=true;signalUntil=0;
      audio.setMusicPlaying(false);
    }
    if(e.cue==='awaken'){
      if(audio.track!==audio.tracks.eclipse)audio.beginFloor('eclipse',battle.room);
      tell('「……それでも、まだ足りない。」',1620);
    }
    audio.playEvent(e);return;
  }
  if(e.type==='duel'){
    audio.setMusicPlaying(true);
    return;
  }
  if(e.type==='echoesReturn'){
    tell('残響'+e.count+'人が帰還。最後の鐘を、共に。',1800,'reunion');
    audio.cue('answer','joined');return;
  }
  if(e.type==='reclaim'||e.type==='crosscut'){
    // Both move names can land in the first few frames of the reunion.
    if(el('signal').dataset.kind!=='reunion'||performance.now()>=signalUntil){
      if(e.type==='reclaim')tell('時を奪還',800);
      else tell('交差斬り',900);
    }
    audio.playEvent(e);return;
  }
  if(e.type==='clear'||e.type==='fallen'){
    if(!debug&&settleRoom(battle)){
      writeCheckpoint(battleTitles(battle));
      if(run.phase==='won'){playEnding();return;}
    }
    if(awarded.length)announceTitles();
    else if(e.type==='fallen'&&!debug&&fieldCompany(run).includes(run.company.at(-1)))audio.cue('answer','rewind');
    else audio.play(e.type==='clear'?'bell':'rewind');
    // Load the next room after the final frame and its events have finished.
    const nextTrial=debug&&e.type==='clear'&&debugStep+1<debug.trialRooms(debugSettings).length;
    if(nextTrial)return;
    showResult();return;
  }
  if(e.type==='goldwing')return;
  if(e.type==='skill'){
    if(!battle.lord&&!e.echo)tell(ROLES[e.role].skill,1050);
    audio.cue(e.role,e.role==='chime'?'heal':e.role==='ward'?'joined':'crosscut',!!e.echo);return;
  }
  if(e.type==='guardianTell'){audio.cue('tell-'+e.tower,'bell');return;}
  if(e.type==='shard'){tell('時の欠片　全員の攻撃力＋'+e.count*15+'%',1100);return;}
  if(e.type==='survive'){audio.combat.field('last-heart',{echo:e.echo});tell(e.role in ROLES?ROLES[e.role].name+'が食いしばった':'食いしばり',1000);return;}
  if(e.type==='allyDown'){
    if(e.sacrifice){tell(ROLES[e.role].name+'が離脱。次の部屋で復帰。');audio.play('ally-down');return;}
    audio.play('ally-down');
    tell(ROLES[e.role].name+'が離脱。'+(battle.recall.used?'次の入室で復帰。':'魂灯の輪に1秒とどまると復帰。'));return;
  }
  if(e.type==='allyReturn'){
    tell(ROLES[e.role].name+'が戦列に復帰');
    if(!audio.combat.play('ally-return'))audio.cue('answer','joined');
    return;
  }
  if(e.type==='enrage'){
    if(battle.lord){
      tell(battle.lord.form===1?'「一秒だって、渡さない。」':'「止まれ。もう、進むな……！」',1450);
      audio.play('bell');return;
    }
    if(!audio.combat.phase())audio.play('bell');
    return;
  }
  audio.playEvent(e);
}
let sacrificeSlot=null;
function chooseSacrifice(){
  if(!active()||battle.player.stillTicks||!run.relics.sacrifice||suspended(battle.lord))return;
  const choices=battle.echoes.filter(g=>g.pose).map(g=>
    '<button class="glass-action" data-sacrifice="'+g.i+'">'+roleName(g.build)+'　HP '+Number(g.actor.hp.toFixed(2))+'</button>');
  if(choices.length)show('sacrifice',heading('この部屋で離脱させる仲間を選択','犠牲の鐘')+
    copy('自分の最大HPの30%を回復し、全員の固有技を再使用可能にします。選んだ仲間は次の部屋で戻ります。')+
    actions(choices.join('')+btn('back','やめる','plain-action')));
}
el('sacrifice').onclick=chooseSacrifice;
function input(){
  const held=(...codes)=>codes.some(k=>keys.has(k));
  const primary=autoAttack?autoAttack.tick():held('KeyJ')||buttonPointers.attack.size>0;
  const command={x:joyX+Number(held('KeyD','ArrowRight'))-Number(held('KeyA','ArrowLeft')),
    y:joyY+Number(held('KeyS','ArrowDown'))-Number(held('KeyW','ArrowUp')),
    attack:attackEdge||primary||held('KeyZ')||mouseId!==null,dash:dashEdge,skill:skillEdge};
  if(sacrificeSlot!==null){command.sacrifice=sacrificeSlot;sacrificeSlot=null;}
  if(mousePoint){
    // The same screen pixel can point at a new spot as the camera follows.
    const aim=renderer.pointToWorld(mousePoint.x,mousePoint.y);
    if(mouseId===null)mousePoint=null;
    command.aim=Math.atan2(aim.y-battle.player.y,aim.x-battle.player.x);
  }
  attackEdge=false;dashEdge=false;skillEdge=false;return command;
}
function frame(time){
  if(screen==='ended'){frameStopped=true;return;}
  if(film)advanceFilm(Math.min(.1,Math.max(0,time-previous)/1000));
  if(arrival.open){
    arrival.advance(Math.min(.1,Math.max(0,time-previous)/1000));
    debt=0;
  }else if(active()){
    debt+=Math.min(100,Math.max(0,time-previous));
    while(debt>=1000/HZ&&active()){
      debt-=1000/HZ;battle.tick(input());
      if(pendingFoes.length)recordArrivals();
      for(const event of battle.events)onEvent(event);
      if(battle.age%3===0||battle.phase!=='active')renderHud(battle);
      if(debug&&battle.phase==='clear')break;
    }
    renderer.draw(battle);
    if(debug&&active()&&battle.phase==='clear')moveTrial(debugStep+1);
  }else debt=0;
  previous=time;if(time>signalUntil)el('signal').hidden=true;
  requestAnimationFrame(frame);
}
panel.addEventListener('change',event=>{
  if(screen==='inherit'&&event.target.name==='restart'&&chooseRestart(run,Number(event.target.value)))writeCheckpoint();
});
panel.addEventListener('click',event=>{
  if(shell.inert)return;
  const target=event.target.closest('button');if(!target)return;
  if(target.closest('.levels'))return;
  audio.wake();const {role,item,action}=target.dataset;
  if(debug&&screen==='debug'&&target.dataset.intro){
    const kind=target.dataset.intro;
    replayIntro(kind,debug.dialogue(kind,Number(target.hasAttribute('data-echo'))));return;
  }
  if(debug&&screen==='debug'&&target.dataset.scene){screenTest(target.dataset.scene);return;}
  if(screen==='specimen'&&action==='replay-intro'&&sightings.has(selectedFoe)){
    replayIntro(selectedFoe,dialogue(selectedFoe,saved?fieldCompany(saved).length:0,saved?.mastery>0));return;
  }
  if(screen==='resume'&&action==='resume'){run=readExpedition({version:1,run:saved});enter();return;}
  if(screen==='exit'&&action==='quit'){quit();return;}
  if(screen==='guide'&&target.dataset.foe){inspectFoe(target.dataset.foe);return;}
  if(screen==='books'){
    if(action==='codex'){codex();return;}
    if(action==='bestiary'){guide();return;}
    if(action==='abilities'){abilities();return;}
  }
  if(screen==='epilogue'){endFilm();return;}
  if(screen==='journal'&&action==='replay'&&saved?.mastery===GUARDIAN_JOBS.length){playEnding(true);return;}
  if(screen==='journal'&&action==='honours'){honours();return;}
  if(screen==='honours'&&!action){chooseTitle(target);return;}
  if(screen==='roster'&&(target.hasAttribute('data-member')||target.hasAttribute('data-copy'))){
    handleParty(panel,run,target);return;
  }
  if(screen==='carry'){
    if(action==='previous'||action==='close'){back();return;}
    if(target.dataset.carry){toggleLegacy(target);return;}
    if(target.dataset.continue){
      const picks=Array.from(panel.querySelectorAll('[data-carry][aria-pressed=true]'),b=>b.dataset.carry);
      if(succeedLife(run,target.dataset.continue,picks))beginLife(picks.length);
    }
    return;
  }
  if(target.dataset.filter){filterGear(target);return;}
  if(screen==='sacrifice'&&target.dataset.sacrifice!==undefined){
    back();sacrificeSlot=Number(target.dataset.sacrifice);return;
  }
  if(target.dataset.area!==undefined){area(Number(target.dataset.area));return;}
  if(action==='close'){back();return;}
  if(action==='sounds'){settings();return;}
  if(screen==='pause'){
    if(action==='books'){books();return;}
    if(action==='leave'){confirmHome();return;}
    if(action==='exit'){confirmExit();return;}
  }
  if(action==='help'){help();return;}
  if(action==='choose-first'){chooseFirst();return;}
  if(debug&&action==='debug-settings'){openDebug();return;}
  if(debug&&action==='debug-retry'){retryDebug();return;}
  if(debug&&action==='debug-restart'){startDebug(debugSettings);return;}
  if(role&&Object.hasOwn(ROLES,role)){
    if(screen==='start'){
      run=expedition(crypto.getRandomValues(new Uint32Array(1))[0],role,saved?.mastery||0,0,el('reprise')?.checked,el('solo-run')?.checked?[]:rosterRecord);
    }else if(screen==='inherit'){
      const offer=inheritanceFor(run,role);
      if(offer){chooseLegacy(role,offer);return;}
      if(!succeedLife(run,role))return;
    }else return;
    beginLife();return;
  }
  if(screen==='reward'&&(item||action==='rest'||action==='skip')){
    if(action!=='skip'&&starLoot(run).length)selectStar(item||action);
    else acceptReward(item||action);
    return;
  }
  if(screen==='stars'&&(item||action==='leave-star')){
    acceptReward(panel.dataset.reward,item||null);return;
  }
  if(action==='home')home();
  if(action==='back')back();
  if(action==='roster')roster();
});
dialog.addEventListener('cancel',event=>{
  if(panel.inert||shell.inert||arrival.open){event.preventDefault();return;}
  if(screen==='epilogue'){event.preventDefault();endFilm();return;}
  if(screen==='debug'){event.preventDefault();if(battle)back();return;}
  event.preventDefault();if(closable.has(screen)||['stars','sacrifice','ended'].includes(screen))back();
});
el('depart').onclick=depart;el('fresh').onclick=fresh;el('books').onclick=books;
el('journal').onclick=journal;el('menu-settings').onclick=settings;el('exit').onclick=confirmExit;
const full=el('fullscreen');
function updateDisplayControls(){
  const label=document.fullscreenElement?'全画面を終了':'全画面表示';
  full.hidden=!document.fullscreenEnabled;
  full.title=label;full.setAttribute('aria-label',label);
  const button=el('display-fullscreen'),motion=el('cover-motion');
  if(button){
    button.hidden=full.hidden;
    button.textContent=label;
    button.setAttribute('aria-pressed',String(!!document.fullscreenElement));
  }
  if(motion){
    motion.hidden=!motionAvailable;
    motion.textContent='表紙の再生　'+(motionEnabled()?'オン':'オフ');
    motion.setAttribute('aria-pressed',String(motionEnabled()));
  }
}
async function toggleFullscreen(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{
    if(el('display-fullscreen'))el('display-fullscreen').textContent='全画面を利用できません';
  }
  if(active())canvas.focus({preventScroll:true});
}
full.onclick=toggleFullscreen;
document.addEventListener('fullscreenchange',updateDisplayControls);
updateDisplayControls();
el('pause').onclick=manualPause;
if(debug){
  el('debug-tools').hidden=false;
  el('debug-settings').onclick=openDebug;
  el('debug-retry').onclick=retryDebug;
  trialTools=debug.setupTrialTools(el('debug-tools'),changeTrialView,moveTrial);
  el('debug-floor').onclick=()=>{
    debugSettings={...debugSettings,showFloor:!debugSettings.showFloor};
    syncDebugFloor();renderer.draw(battle);canvas.focus({preventScroll:true});
  };
}
const gameKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyJ','KeyZ','Space','KeyK','KeyE','KeyX']);
// A held dash may be released after the reward dialog took focus. Cancel
// native button activation on both edges, including repeats and numpad Enter.
function guardRelicChoice(e){
  if(!dialog.open||!['reward','stars','carry'].includes(screen))return;
  if(!['Space','Enter','NumpadEnter'].includes(e.code)&&e.key!==' '&&e.key!=='Enter')return;
  if(e.target.closest?.('[data-item],[data-carry],[data-continue],[data-action="skip"],[data-action="leave-star"]')){
    e.preventDefault();
  }
}
panel.addEventListener('keydown',guardRelicChoice);
panel.addEventListener('keyup',guardRelicChoice);
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing||shell.inert||panel.inert||arrival.open)return;
  if(screen==='pause'&&!debug&&['ArrowDown','ArrowUp'].includes(e.code)){
    e.preventDefault();
    const choices=[...panel.querySelectorAll('.pause-menu button')];
    const step=e.code==='ArrowDown'?1:-1;
    choices[(choices.indexOf(document.activeElement)+step+choices.length)%choices.length].focus();
    return;
  }
  if((e.code==='KeyP'||e.code==='Escape')&&(screen==='pause'||active())){
    e.preventDefault();
    if(!e.repeat){
      if(screen==='pause')back();
      else manualPause();
    }
    return;
  }
  // Navigate one menu level at a time. The browser can force-close a
  // reused dialog on successive Escape presses, even after a screen change.
  if(dialog.open&&e.code==='Escape'&&(closable.has(screen)||screen==='ended')){
    e.preventDefault();
    if(!e.repeat)back();
    return;
  }
  if(e.repeat&&(e.key==='Enter'||e.code==='Space')&&dialog.open){e.preventDefault();return;}
  if(dialog.open)return;
  if(!active()){
    if(landing.hidden||debug)return;
    const selected=menu.querySelector('.selected');
    if(e.code==='ArrowDown'||e.code==='ArrowUp'){
      e.preventDefault();
      const choices=[...menu.querySelectorAll(':enabled')];
      const next=choices.indexOf(selected)+(e.code==='ArrowDown'?1:-1);
      const button=choices[(next+choices.length)%choices.length];
      selectMenu(button);
      button.focus({preventScroll:true});
    }else if(e.key==='Enter'){
      e.preventDefault();
      if(!e.repeat)selected?.click();
    }
    return;
  }
  if(e.code==='KeyF'&&run.relics.sacrifice){e.preventDefault();if(!e.repeat)chooseSacrifice();return;}
  if(debug&&['Digit1','Digit2','Digit3'].includes(e.code)){
    e.preventDefault();
    if(!e.repeat)changeTrialView(debug.views[Number(e.code.at(-1))-1]);
    return;
  }
  if(!gameKeys.has(e.code)||e.target.closest?.('button,a'))return;
  e.preventDefault();
  if(e.repeat&&!keys.has(e.code))return;
  if(!e.repeat&&!keys.has(e.code)){
    if(e.code==='KeyJ')autoAttack?.press(e.code);
    if(e.code==='KeyJ'||e.code==='KeyZ')attackEdge=true;
    if(e.code==='Space'||e.code==='KeyK')dashEdge=true;
    if(e.code==='KeyE'||e.code==='KeyX')skillEdge=true;
  }
  keys.add(e.code);
});
window.addEventListener('keyup',e=>{keys.delete(e.code);autoAttack?.release(e.code);});
function leavePage(){
  cover.pause();arrival.finish();
  if(active()){openPause();return;}
  if(shell.inert)pauseOnEntry=true;
  resetInput();
  audio.combat.stop();
  audio.setMusicPlaying(false);
}
window.addEventListener('blur',()=>{
  // A mobile browser can briefly focus its own toolbar during a swipe.
  // A genuine app switch is handled by visibilitychange or pagehide.
  if(!document.hidden&&matchMedia('(pointer: coarse)').matches){
    keys.clear();autoAttack?.release('KeyJ');mouseId=null;mousePoint=null;
    return;
  }
  if(document.hidden||active()||shell.inert||arrival.open)leavePage();
});
window.addEventListener('pagehide',leavePage);
function returnToPage(){
  if(document.hidden)return;
  if(film||resting())audio.setMusicPlaying(true);
  else {if(titleMusic())playTitleMusic();autoCover();}
}
window.addEventListener('pageshow',returnToPage);
document.addEventListener('visibilitychange',()=>document.hidden?leavePage():returnToPage());
const aimPoint=e=>({x:e.clientX,y:e.clientY});
canvas.onpointerdown=e=>{
  if(!active()||e.pointerType==='touch'||e.button!==0)return;
  canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);mouseId=e.pointerId;attackEdge=true;
  mousePoint=aimPoint(e);
};
canvas.onpointermove=e=>{if(e.pointerId===mouseId)mousePoint=aimPoint(e);};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(e.pointerId!==mouseId)return;
  mouseId=null;
  // A quick click can end between two ticks. Keep its aim for that one shot.
  if(!attackEdge||e.type!=='pointerup')mousePoint=null;
};
const stick=el('stick');
function moveStick(e){
  const box=stick.getBoundingClientRect(),r=box.width*.38,x=(e.clientX-box.left-box.width/2)/r,y=(e.clientY-box.top-box.height/2)/r;
  const norm=Math.max(1,Math.hypot(x,y));joyX=x/norm;joyY=y/norm;
  stick.firstElementChild.style.transform='translate('+joyX*r*.72+'px,'+joyY*r*.72+'px)';
}
stick.onpointerdown=e=>{if(active()&&stickId===null){e.preventDefault();stickId=e.pointerId;stick.setPointerCapture(e.pointerId);moveStick(e);}};
stick.onpointermove=e=>{if(e.pointerId===stickId)moveStick(e);};
stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{if(e.pointerId===stickId){stickId=null;joyX=0;joyY=0;stick.firstElementChild.style.transform='';}};
for(const kind of ['attack','dash','skill']){
  const b=el('touch-'+kind),pointers=buttonPointers[kind];
  const trigger=()=>{
    if(kind==='attack')attackEdge=true;if(kind==='dash')dashEdge=true;if(kind==='skill')skillEdge=true;
  };
  b.onpointerdown=e=>{
    if(!active()||e.button!==0)return;
    e.preventDefault();b.setPointerCapture(e.pointerId);b.classList.add('held');pointers.add(e.pointerId);trigger();
    if(kind==='attack')autoAttack?.press(e.pointerId);
  };
  b.onclick=e=>{if(active()&&e.detail===0){trigger();canvas.focus({preventScroll:true});}};
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
    if(kind==='attack')autoAttack?.release(e.pointerId);
    if(pointers.delete(e.pointerId)&&!pointers.size)b.classList.remove('held');
  };
}
paint();home();
if(debug){
  const params=new URLSearchParams(location.search),preview=introductions[Number(params.get('intro'))-1];
  if(preview)replayIntro(preview.kind,debug.dialogue(preview.kind,Number(params.get('echo')),debugSettings.defeated));
  else if(params.has('scene'))screenTest(params.get('scene'));
}
requestAnimationFrame(frame);
