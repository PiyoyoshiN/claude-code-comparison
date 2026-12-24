import {visitSounds} from '../content/field-sounds.mjs';
import {listeningRoom,bindListeningRoom} from './listening.mjs';
import {icon} from '../art.mjs';
import {CompanyRenderer,prepareLanternArt} from './lantern-art.mjs';
import {CompanyAudio} from './sound.mjs';
import {prepareStars} from './star-art.mjs';
import {titles,earnedTitles,titleList,titleNotice} from './honours.mjs';
import {createEpilogue,END_SECONDS} from './epilogue.mjs';
import {prepareCompanySprites} from './sprites.mjs';
import {prepareClockArt} from './clock.mjs';
import {prepareLordArt} from './lord-art.mjs';
import {suspended} from './lord.mjs';
import {HZ} from '../content/math.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {FAMILIES,SET_EFFECTS} from '../content/relics.mjs';
import {renderMap,mapDetails,report,companyNotes,guideFoes,gearList,rewardCard,filterGear} from './journal.mjs';
import {lifeName,buildCard,partyList,handleParty,carryChoices} from './party.mjs';
import {prepareHud,renderHud} from './hud.mjs';
import {guidePages,bindFieldGuide} from '../ui/field-guide.mjs';
import {companySets,label,starIds} from './gear.mjs';
import {TOWERS,towerById} from '../content/towers.mjs';
import {CompanyBattle} from './battle.mjs';
import {SAVE_KEY,expedition,practice,currentRoom,fieldCompany,lifeStats,lifeLevel,settleRoom,succeedLife,inheritanceFor,
  loot,advanceRoom,readExpedition,retryPosition,bonusLoot,starLoot,starTrial} from './campaign.mjs';
import {ROLES,availableRoles,GUARDIAN_JOBS,roleArt} from './roles.mjs';

const el=id=>document.getElementById(id);
const field=el('field'),landing=el('landing'),canvas=el('arena'),dialog=el('company-dialog'),panel=el('panel');
const renderer=new CompanyRenderer(canvas),soundKey=SAVE_KEY+'.sound';
const debug=new URLSearchParams(location.search).get('debug')==='1'?await import('./debug.mjs'):null;
const sample=new URLSearchParams(location.search).get('trial');
let debugSettings=debug?.initialSettings;
let saved=null,sound=true,earned=[],awarded=[],film=null;
try{
  if(!debug){
    const data=JSON.parse(localStorage.getItem(SAVE_KEY));
    saved=readExpedition(data);
    if(saved)earned=earnedTitles(data.titles,saved);
  }
  sound=localStorage.getItem(soundKey)!=='off';
}catch{/* Storage is optional. */}
const audio=new CompanyAudio(sound);
const levelsKey=soundKey+'.levels';
try{
  const levels=JSON.parse(localStorage.getItem(levelsKey));
  for(const key of Object.keys(audio.levels))audio.setLevel(key,levels?.[key]);
}catch{/* Keep the original balance. */}
const cover=el('living-cover'),motion=el('cover-motion');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const portraitScreen=matchMedia('(orientation: portrait)');
const touchLayout=matchMedia('(pointer: coarse), (max-width: 780px)');
let triedCover=false;
motion.hidden=!cover.canPlayType('video/mp4');
function playCover(){
  if(motion.hidden||landing.hidden)return;
  if(!cover.hasAttribute('src'))cover.src=new URL('../assets/company/living-cover.mp4',import.meta.url).href;
  if(cover.ended)cover.currentTime=0;
  cover.play().catch(()=>{});
}
function autoCover(){
  if(triedCover||document.hidden||landing.hidden||dialog.open||reducedMotion.matches||navigator.connection?.saveData)return;
  triedCover=true;playCover();
}
cover.addEventListener('playing',()=>{cover.classList.add('visible');motion.textContent='表紙を一時停止';});
cover.addEventListener('pause',()=>{motion.textContent='表紙を再生';});
cover.addEventListener('ended',()=>{cover.classList.remove('visible');motion.textContent='表紙をもう一度';});
cover.addEventListener('error',()=>{cover.classList.remove('visible');motion.hidden=true;});
motion.onclick=()=>{triedCover=true;if(cover.paused)playCover();else cover.pause();};
reducedMotion.addEventListener('change',()=>{if(reducedMotion.matches)cover.pause();});
let run=null,battle=null,trial=false,screen='',previous=0,debt=0,signalUntil=0;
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
const active=()=>battle&&run.phase==='battle'&&!dialog.open&&!field.hidden;
function writeCheckpoint(){
  if(trial||debug)return;
  saved=readExpedition({version:1,run});
  try{localStorage.setItem(SAVE_KEY,JSON.stringify({version:1,run:saved,titles:earned}));el('storage-note').hidden=true;}
  catch{el('storage-note').hidden=false;}
}
function syncSound(){
  const label=sound?'音声をオフにする':'音声をオンにする';
  el('sound').title=label;el('sound').setAttribute('aria-label',label);el('sound').setAttribute('aria-pressed',String(sound));
  icon(el('sound').querySelector('canvas'),sound?'sound':'mute','#d7deca');
}
function sceneCue(){
  const r=currentRoom(run);
  if(battle.lord?.form===2)return 'eclipse';
  if(r.guardian&&r.tower==='sky')return 'observer';
  return r.rest?'post':r.guardian?(r.tower==='heart'?'lord':r.tower==='tower'?'boss':'warden'):towerById[r.tower].cue;
}
function prepareAudio(){
  const room=currentRoom(run);
  audio.combat.prepare(visitSounds(battle));
  const cues=['answer','footsteps',run.role,...battle.echoes.map(g=>g.build.role)];
  if(!trial&&!debug){
    cues.push('title','complete','unlock');
    if(battle.lord)audio.prepareMusic(audio.tracks.credits);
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
  keys.clear();for(const pointers of Object.values(buttonPointers))pointers.clear();
  joyX=0;joyY=0;stickId=null;mouseId=null;mousePoint=null;
  attackEdge=false;dashEdge=false;skillEdge=false;el('stick').firstElementChild.style.transform='';
  for(const b of document.querySelectorAll('.touch-buttons .held'))b.classList.remove('held');
}
// WebKit can start a native pinch or a selection on the second finger.
// Only bind non-passive listeners during play so scrolling a menu stays native.
function guardField(e){
  if(!active()||!e.cancelable)return;
  if(e.touches&&(e.touches.length<2||e.target.closest?.('.field-tools')))return;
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
let returnToPause=false,soundOrigin='',stopListening=null;
function show(name,html){
  fieldInput(false);
  returnToPause=screen==='pause'&&['help','guide','roster'].includes(name);
  dialog.dataset.screen=name;
  screen=name;resetInput();audio.setMusicPlaying(false);cover.pause();
  const close=['journal','guide','roster','codex','start','help','map','pause','fresh','carry','sounds'].includes(name);
  panel.innerHTML=html+(close?'<button class="panel-close" aria-label="閉じる" data-action="close">×</button>':'');
  paint(panel);
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;(panel.querySelector('[autofocus]')||panel.querySelector('button'))?.focus({preventScroll:true});
}
function tell(message,duration=2250){
  if(suspended(battle?.lord))return;
  el('signal').textContent=message;el('signal').hidden=false;signalUntil=performance.now()+duration;
}
function home(){
  fieldInput(false);dismiss();run=null;battle=null;trial=false;field.hidden=true;landing.hidden=false;
  document.body.classList.remove('in-field');audio.beginFloor(null);
  document.querySelector('.company-bar nav').append(el('sound'),el('fullscreen'));
  renderMap(saved);paint(el('route'));
  if(debug){openDebug();return;}
  autoCover();
  const resume=saved&&saved.phase!=='won';
  el('depart').innerHTML='<i class="gem bell"></i>'+(resume?'遠征を再開する':saved?'もう一度遠征する':'遠征を始める')+'<b aria-hidden="true">→</b>';
  el('saved-note').parentElement.hidden=!saved;
  el('fresh').hidden=!resume;
  if(saved){
    const room=saved.phase==='inherit'?ROOMS[retryPosition(saved)]:currentRoom(saved);
    el('saved-note').textContent=(saved.reprise?'逆時計　':'')+(resume?two(room.index+1)+'室　'+room.name+'　／　残響 '+fieldCompany(saved).length+'人':'全30室踏破　／　8職解放');
  }
}
function journal(){
  const cleared=saved?.mastery===GUARDIAN_JOBS.length;
  show('journal',heading('鐘守の手帳','遠征記録')+report(saved)+titleList(earned,cleared)+
    (saved?.mastery?gearList(saved.phase==='inherit'?{}:saved.relics):'')+
    (cleared?btn('replay','星を眺める　▷　終幕を再生','replay-ending'):'')+
    actions(btn('depart',saved&&saved.phase!=='won'?'遠征を再開する':'遠征を始める','gold-action')+btn('sounds','音量・試聴')+
      (saved&&saved.phase!=='won'?btn('fresh','最初から登る'):'')+btn('home','戻る','plain-action')));
}
function area(index){
  const links=TOWERS.map((t,i)=>'<button data-area="'+i+'" aria-pressed="'+(index===i)+'">'+t.short+'</button>').join('');
  show('map',heading('全5地域・30室','遠征の道のり')+'<div class="area-tabs">'+links+'</div>'+
    mapDetails(saved,index)+actions(btn('home','タイトルへ','glass-action')));
  panel.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
}
function fresh(){
  if(!saved||saved.phase==='won'){chooseFirst();return;}
  show('fresh',heading('遠征のやり直し','最初の部屋から登りますか？')+
    copy('次の画面で職を選ぶと、今の遠征と残響の記録を置き換えます。解放した職は引き継ぎます。')+
    actions(btn('home','戻る')+btn('choose-first','職を選ぶ','gold-action')));
}
function guide(){
  const region=currentRoom(run||saved||{position:0}).tower;
  show('guide',heading('鐘守の手帳','魔物手帳')+guidePages(region,companyNotes,guideFoes)+
    actions(btn('back',field.hidden?'タイトルへ':'一時停止に戻る')));
  bindFieldGuide(panel,companyNotes,guideFoes);
}
function openDebug(){
  const inBattle=battle?.phase==='active';
  show('debug',heading('開発用デバッグ','戦闘テスト')+copy('部屋と編成を選んで一戦だけ試せます。遠征の進行は保存されません。')+
    debug.formMarkup(inBattle));
  debug.bindForm(el('debug-form'),debugSettings,startDebug);
  const listen=el('debug-listen');
  if(!sound)listen.textContent='音声オンで試聴';
  listen.onclick=async()=>{
    if(!sound)el('sound').click();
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
function startDebug(settings){
  debugSettings=settings;trial=true;run=debug.createRun(settings);
  syncDebugFloor();enter();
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
  const option=saved?.mastery===GUARDIAN_JOBS.length?
    '<label class="reprise-option"><input type="checkbox" id="reprise"><strong>逆時計</strong><span>一行の直撃が0.2秒後にもう一度響く。敵の体力は1.5倍、番人は3倍。</span></label>':'';
  show('start',heading('遠征の支度','最初の職を選ぶ')+copy(saved&&saved.phase!=='won'?'職を選ぶと今の遠征を置き換えます。':'最初はひとり。倒れた鐘守は、装備と技を引き継いだ仲間になります。')+
    option+roleChoices(saved?.mastery||0)+actions(btn('home','タイトルへ','plain-action')));
}
function codex(){
  const open=availableRoles(saved?.mastery||0);
  const cards=Object.entries(ROLES).map(([id,r])=>{
    const job=GUARDIAN_JOBS.find(job=>job.role===id);
    const status=open.includes(id)?'遠征で選択可':job.boss+'を倒すと解放';
    return '<button class="codex-card" style="--ink:'+r.color+'" data-preview="'+id+'" aria-label="'+r.name+'で試遊">'+
      portrait(id)+'<span class="codex-info"><small>'+status+'</small><strong>'+r.name+'</strong>'+
      '<b>'+r.skill+'</b><span>'+r.ability+'</span><em>この職で試遊　→</em></span></button>';
  }).join('');
  show('codex',heading('鐘守の手帳','職業図鑑')+copy('職を選ぶと、残響二人と一部屋だけ試せます。遠征の記録はそのままです。')+
    '<div class="codex-grid">'+cards+'</div>'+actions('<a class="plain-action" href="./assets/company/battle-poses.webp" target="_blank" rel="noopener">戦闘ポーズ ↗</a>'+
      '<a class="plain-action" href="./attacks.html" target="_blank" rel="noopener">通常攻撃を比べる ↗</a>'+btn('home','タイトルへ','plain-action')));
}
function unlockBanner(run){
  const room=currentRoom(run),job=GUARDIAN_JOBS.find(j=>j.tower===room.tower),r=ROLES[job.role];
  return '<div class="unlock-banner" style="--ink:'+r.color+';--guardian-art:url('+roleArt(room.tower==='heart'?'lord-2':'guardian-'+room.tower)+')">'+portrait(job.role)+'<div><small>'+job.boss+'の継承職</small>'+
    '<strong>'+r.name+'</strong><p>'+r.skill+'　'+r.ability+'</p>'+
    '<em>'+(run.phase==='won'?'次の遠征から':'次の命から')+(room.tower==='tower'?'　／　能力図鑑 解放':'')+'</em></div></div>';
}

function chooseLegacy(role,offer){
  const r=ROLES[role];
  show('carry',heading(lifeName(offer.generation)+'の'+r.name+'　／　'+offer.cleared+'室踏破','遺物の継承')+
    '<div class="carry-head" style="--ink:'+r.color+'">'+portrait(role)+'<span>各1段階ずつ継承</span>'+
    '<b id="carry-count" aria-live="polite">0 / '+offer.limit+'種</b></div>'+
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

function beginLife(){
  const hint=touchLayout.matches?'剣を長押しで攻撃。星で':'J長押しで攻撃。Eで';
  writeCheckpoint();enter(run.company.length?'残響 '+fieldCompany(run).length+'人と再出発':hint+ROLES[run.role].skill+'。',run.company.at(-1));
  if(!entranceSound()){
    if(run.company.length)audio.cue('footsteps','joined');else audio.play('bell');
  }
}
function playEnding(replay=false){
  show('epilogue','<h2 id="dialog-heading" hidden>星を眺める</h2>'+
    '<canvas id="night-sky" role="img" aria-label="真鍮の輪がほどけ、天球儀の観測者が流れ星を見上げる。"></canvas>'+
    btn('end-film',reducedMotion.matches?'次へ':'スキップ','skip-film'));
  film={replay,elapsed:0,frame:-1,still:reducedMotion.matches};
  frameEnding();audio.beginFloor('credits');
}
function frameEnding(){
  if(!film)return;
  film.draw=createEpilogue(el('night-sky'),portraitScreen.matches);
  film.draw(film.still?7.1:film.elapsed);
}
portraitScreen.addEventListener('change',frameEnding);
function endFilm(){
  if(!film)return;
  const replay=film.replay;
  film=null;audio.beginFloor(null);
  if(replay){journal();return;}
  showResult();announceTitles();
}
function advanceFilm(dt){
  if(document.hidden)return;
  film.elapsed+=dt;
  if(film.elapsed>=(film.still?4:END_SECONDS)){endFilm();return;}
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
function trialRelics(page=0){
  const pages=Math.ceil(starIds.length/3),index=page%pages;
  show('stars',heading('星降りの間　／　試遊　'+(index+1)+' / '+pages,battle?'星の遺物で再挑戦':'星の遺物をひとつ')+
    '<div class="choices relic-choices">'+starIds.slice(index*3,index*3+3).map(id=>rewardCard({},id,[])).join('')+'</div>'+
    actions(btn('next-stars','次の3つ')+btn('sample','初期装備で挑戦')+btn('home','タイトルへ','plain-action')));
  panel.dataset.page=index;
}
function selectStar(item){
  const chosen=item==='rest'?'':label(item)+'を獲得　／　';
  show('stars',heading('星降りの間','星の遺物をひとつ')+
    copy(chosen+'追加の遺物は見送っても構いません。')+
    '<div class="choices relic-choices">'+starLoot(run).map(id=>rewardCard(run.relics,id,[])).join('')+'</div>'+
    actions(btn('back','選び直す','plain-action')+btn('leave-star','星の遺物を見送る')));
  panel.dataset.reward=item;
}
function acceptReward(item,star=null){
  if(!advanceRoom(run,item,star))return;
  writeCheckpoint();enter(undefined,undefined,!!star);
  if(!entranceSound(!!star))audio.play('pick');
}
function showResult(){
  if(debug){
    show('debug-end',heading('戦闘テスト',battle.phase==='clear'?'部屋をクリア':'戦闘終了')+
      copy(currentRoom(run).name+'　／　'+roleName(run)+'　／　残響 '+run.company.length+'人')+
      actions(btn('debug-retry','同じ条件で再戦','gold-action')+btn('debug-settings','検証設定へ')+
        '<a class="plain-action" href="./index.html">通常版へ</a>'));
    return;
  }
  if(trial){
    const clear=battle.phase==='clear';
    if(run.sample){
      if(run.sample==='stars')trialRelics(Number(panel.dataset.page)||0);
      else show('trial-end',heading('共闘の試遊',clear?'天球儀の眼を越えた':'試遊を終えた')+
        actions(btn('sample','もう一度試す','gold-action')+btn('home','タイトルへ')));
      return;
    }
    show('trial-end',heading('共闘の試遊',clear?'三人で戦場を抜けた':'試遊を終えた')+
      copy('この一戦で残響が倒した敵は '+run.echoKills+'体。遠征では、一人ひとりが自分の育てた仲間になります。')+
      actions(btn('depart',saved&&saved.phase!=='won'?'自分の遠征を再開':'自分の遠征を始める','gold-action')+btn('trial','同じ職で再試遊')+btn('codex','職業図鑑')+btn('home','タイトルへ','plain-action')));
    return;
  }
  const notice=titleNotice(awarded,earned.length);
  if(run.phase==='inherit'){
    const last=run.company.at(-1),representative=fieldCompany(run).find(g=>g.role===last.role);
    const joined=representative===last;
    const note=joined?'':lifeName(run.company.indexOf(representative)+1)+'の'+roleName(last)+'（Lv.'+lifeLevel(representative)+'）が引き続き出撃します。';
    show('inherit',heading('第'+run.company.length+'の生涯　／　'+currentRoom(run).name,roleName(last)+(joined?'が仲間になった':'の生涯を記録した'))+
      notice+buildCard(last,lifeName(run.company.length))+copy(note+' 次の鐘守は第'+(retryPosition(run)+1)+'室「'+ROOMS[retryPosition(run)].name+'」から出発します。')+
      roleChoices(run.mastery)+actions(btn('home','ここで中断','plain-action')));
  }else if(run.phase==='reward'){
    const room=currentRoom(run),options=loot(run);
    const choices=options.map(id=>rewardCard(run.relics,id,bonusLoot(run,id))).join('')||btn('rest','次の部屋へ','gold-action');
    const skip=run.relics.bank&&options.length?btn('skip','報酬を見送る　全能力＋12%（累計＋'+(run.skips+1)*12+'%）'):'';
    show('reward',heading(two(run.position+1)+' / 30　'+room.name,room.rest?'休息の鐘が鳴った':room.guardian?'番人を越えた':'区画を踏破した')+
      notice+(room.guardian?unlockBanner(run):'')+
      (run.bird||run.flawless||starLoot(run).length?'<p class="star-prize">'+
        [run.bird?'金鈴鳥　追加報酬＋1':'',run.flawless?'無傷　追加報酬＋1':'',starLoot(run).length?'星降り　このあと星の遺物を選択':''].filter(Boolean).join('　／　')+'</p>':'')+
      copy((options.length?roleName(run)+'の遺物を選択　／　':'')+'次の部屋　'+ROOMS[run.position+1].name)+
      (run.bonus?'<p class="inherit-note">無倒で3室踏破　この命の最大体力 +1</p>':'')+
      (run.lucky?'<p class="inherit-note">貪欲な砂時計　SR以上の出現率が2倍</p>':'')+
      '<div class="choices relic-choices">'+choices+'</div>'+actions(skip+btn('home','ここで中断','plain-action')));
  }else if(run.phase==='won'){
    show('won','<div class="return-scene">'+heading((run.reprise?'逆時計　':'')+'全5地域・30室 踏破','最後の鐘を鳴らした')+'</div>'+
      notice+(awarded.includes('heart')?'<p class="reprise-unlocked">逆時計 解放　／　次の遠征から選択可</p>':'')+
      copy('鐘楼を抜けたのは、'+lifeName(run.company.length+1)+'の'+roleName(run)+'。'+
        (run.company.length?'帰還した残響は '+run.company.length+'人。仲間の手で '+run.echoKills+'体を倒しました。':'一度も倒れず、ひとりで帰還しました。'))+
      unlockBanner(run)+buildCard(run,'最後の鐘守')+actions(btn('roster','歴代の仲間を見る','gold-action')+btn('home','タイトルへ')));
  }
}
function entranceSound(equippedStar=false){
  if(battle.lord)return null;
  if(equippedStar)return 'star-pick';
  if(battle.perks.freezeTicks&&!battle.room.rest)return 'ice-lock';
  return battle.encounter.stars?'star-room':null;
}
function enter(message,joinedBuild,equippedStar=false){
  awarded=[];
  dismiss();landing.hidden=true;field.hidden=false;document.body.classList.add('in-field');
  cover.pause();prepareCompanySprites();
  const tools=document.querySelector('.field-tools');
  tools.insertBefore(el('sound'),el('pause'));tools.insertBefore(el('fullscreen'),el('pause'));
  sacrificeSlot=null;battle=new CompanyBattle(run);
  if(debug)debug.prepareBattle(battle,debugSettings);
  if(battle.echoes.length)prepareLanternArt();
  const joined=battle.echoes.find(g=>g.build===joinedBuild);
  if(joined)battle.markReturn(joined.actor);
  const room=currentRoom(run),role=ROLES[run.role];
  if(room.guardian||run.role==='weaver'||battle.echoes.some(g=>g.build.role==='weaver'))prepareClockArt();
  if(battle.lord)prepareLordArt(battle);
  else if(room.guardian)el('boss-face').src=roleArt('guardian-'+room.tower);
  el('region').textContent=(debug?'戦闘テスト':trial?'共闘の試遊':(run.reprise?'逆時計・':'')+towerById[room.tower].name)+'　／　'+two(run.position+1)+' / 30';
  el('room-name').textContent=room.name;el('skill-name').textContent=run.relics.double?'固有技封印':role.skill;
  el('field').classList.toggle('star-chamber',battle.encounter.stars);
  if(battle.encounter.bird||[...battle.party()].some(p=>p.gear.rewind||p.gear.seal))prepareStars();
  el('player-name').textContent=trial?role.name:lifeName(run.company.length+1)+' '+role.name;
  el('signal').hidden=true;prepareHud(battle);renderer.resize();renderer.draw(battle);renderHud(battle);
  if(run.phase!=='battle'){showResult();return;}
  window.scrollTo(0,0);fieldInput(true);
  audio.wake();audio.beginFloor(sceneCue(),room);prepareAudio();
  canvas.focus({preventScroll:true});
  if(battle.lord){
    if(battle.lord.form===2)onEvent({type:'lord',form:2,cue:'awaken'});
    return;
  }
  // Choose one entrance accent, even with several effects equipped.
  const cue=entranceSound(equippedStar);
  if(cue)audio.combat.field(cue);
  const rare=[battle.encounter.stars?'星降りの間':'',battle.encounter.bird?'金鈴鳥 出現':''].filter(Boolean).join('　／　');
  tell(rare||message||(room.rest?'休息の鐘で、一行の体力が戻る。':room.guardian?'番人が待ち受けている。':room.name));
}
function depart(){
  if(debug){openDebug();return;}
  trial=false;
  if(saved&&saved.phase!=='won'){run=readExpedition({version:1,run:saved});enter();return;}
  chooseFirst();
}
function startTrial(role='blade'){
  trial=true;run=practice(role);
  enter(ROLES[role].name+'を操作。'+(touchLayout.matches?'右下の星で':'Eで')+ROLES[role].skill+'。');
}
function inviteSample(){
  if(!debug&&sample==='sounds'){listen();return;}
  if(debug||!['stars','observer'].includes(sample))return;
  const sky=sample==='observer';
  show('sample','<div class="return-scene '+(sky?'sky-sample':'star-sample')+'">'+
    heading('共闘の試遊　／　'+ROLES.archer.name,sky?'天球儀の観測者':'星降りの間')+'</div>'+
    copy(sky?'残影が放つ光の線をかわし、仲間と観測者を倒す。<br>♪ ただ、星が見たかった':'金鈴鳥が飛び交う一室。星の遺物をひとつ選び、何度でも試せます。')+
    actions(btn('sample','この一戦を試す','gold-action')+(sky?'':btn('browse-stars','星の遺物を選ぶ'))+btn('home','タイトルへ','plain-action')));
}
function roster(){
  const backLabel=screen==='pause'?'一時停止に戻る':run.phase==='won'?'帰還の記録へ':'戦場へ戻る';
  show('roster',heading('出撃残響　'+fieldCompany(run).length+'人　／　歴代　'+run.company.length+'人','隊員手帳')+
    partyList(run)+actions(btn('back',backLabel,'gold-action')));
}
function help(){
  show('help',heading('操作と継承','遊び方')+copy('5地域30室。敵を倒して遺物を選び、最後の部屋の番人を目指します。')+
    '<dl class="help-grid"><dt>移動</dt><dd>WASD・矢印キー ／ 左スティック</dd><dt>攻撃</dt><dd>J・Z長押しで自動照準。左クリック長押しで狙い撃ち。</dd>'+
    '<dt>回避</dt><dd>Space・K。残響を横切ると交差斬り。</dd><dt>固有技</dt><dd>E・X。画面右下のボタンでも発動。</dd>'+
    '<dt>犠牲の鐘</dt><dd>装備中はFまたは「犠牲」で仲間を選択。選んだ残響は次の部屋で復帰。</dd>'+
    '<dt>一時停止</dt><dd>Esc・P ／ Ⅱ</dd></dl>'+
    copy('遺物はN・R・SR・SSR・URの5段階。NとRには効果を直接表示します。会心は通常の2倍。仲間全体に働く同じ遺物は、出撃した中で最も高いランクが有効です。')+
    copy('倒れると装備と能力はその残響に残り、次の鐘守は同じ地域の入口に戻ります。各職で最高レベルの一人が出撃し、同レベルなら新しい世代が引き継ぎます。第24〜29室では報酬を一度に最大3つ受け取れます。')+
    copy('同じ職で再出発するときは、出撃中の同職の残響から遺物を各1段階ずつ継承できます。その残響が生前に1・6・12・18・24室を踏破するごとに、継承枠が1つずつ増えます。')+
    copy('仲間が倒れたら、魂灯の輪の中で1秒間戦線を守ると、体力半分で復帰します。呼び戻せるのは一室につき一人。離脱中の仲間も、次の部屋には全員そろいます。')+
    copy('各地域に1室だけ「星降りの間」があり、通常報酬のあとで星の遺物を選べます。金鈴鳥を倒すと追加の遺物が手に入ります。')+
    copy('残響は戦闘終了時に生き残った部屋が2室増えるごとに回避が上達します。隊員手帳で確認できます。')+
    copy('番人を倒すと次の命から新しい職を選べます。解放した職は次の遠征にも残ります。')+
    copy('同じ命で無倒の部屋を3つ抜けるごとに最大体力が1増えます（最大+3）。部屋の入口、死亡時、遺物選択時に自動保存します。')+actions(btn('back','戻る','gold-action')));
}
function pause(){
  if(active())openPause();
}
function openPause(){
  audio.combat.stop();
  const tip=battle.lord?'<details class="duel-tip"><summary>時の奪還</summary><p>足元の予兆が金色に変わる瞬間、範囲内で回避すると反撃し、全員の固有技の待ち時間が1秒縮まります。</p></details>':'';
  if(debug){
    show('pause',heading('戦闘テスト','一時停止')+tip+actions(btn('back','戦闘に戻る','gold-action')+
      btn('debug-retry','同じ条件で再戦')+btn('debug-settings','検証設定へ')));
    return;
  }
  const sets=Object.entries(companySets(run.relics)).filter(([,count])=>count>=3)
    .map(([id])=>FAMILIES[id]+'の揃い　'+SET_EFFECTS[id]);
  show('pause',heading(trial?'試遊中':two(run.position+1)+'室　'+currentRoom(run).name,'一時停止')+
    tip+buildCard(run,'操作中')+(sets.length?copy(sets.join(' ／ ')):'')+(saved?.mastery?gearList(run.relics):'')+
    copy(trial?'この一戦はいつでもやり直せます。':'中断すると、次はこの部屋の入口から再開します。')+
    actions(btn('back','戦闘に戻る','gold-action')+btn('roster','隊員手帳')+btn('guide','魔物手帳')+btn('help','遊び方')+btn('sounds','音量・試聴')+btn('home','タイトルへ','plain-action')));
}
function listen(){
  soundOrigin=screen;
  show('sounds',heading('鐘守の手帳','音量・試聴')+listeningRoom(audio)+
    actions(btn('back',soundOrigin==='pause'?'一時停止に戻る':soundOrigin==='journal'?'遠征記録へ':'タイトルへ','gold-action')));
  stopListening=bindListeningRoom(panel,audio,()=>el('sound').click(),()=>{
    try{localStorage.setItem(levelsKey,JSON.stringify(audio.levels));}catch{/* Session only. */}
  });
}
function back(){
  if(screen==='sounds'){
    stopListening?.();stopListening=null;
    if(soundOrigin==='pause')openPause();
    else if(soundOrigin==='journal')journal();
    else home();
    return;
  }
  if(screen==='sample'||(screen==='stars'&&trial)){home();return;}
  if(screen==='carry'||screen==='stars'){showResult();return;}
  if(returnToPause){openPause();return;}
  if(['start','codex','journal','map','fresh'].includes(screen)){home();return;}
  if(screen==='debug')audio.combat.stop();
  if(debug&&battle&&battle.phase!=='active'){showResult();return;}
  if(run?.phase==='won'){showResult();return;}
  if(!battle||field.hidden){home();return;}
  dismiss();fieldInput(true);audio.setMusicPlaying(!suspended(battle.lord));canvas.focus({preventScroll:true});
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
    tell('残響'+e.count+'人が帰還。最後の鐘を、共に。',1800);
    audio.cue('answer','joined');return;
  }
  if(e.type==='reclaim'){
    tell('時を奪還',800);
    audio.playEvent(e);return;
  }
  if(e.type==='clear'||e.type==='fallen'){
    if(!trial&&!debug&&settleRoom(battle)){
      const next=earnedTitles(earned,run);
      awarded=next.filter(id=>!earned.includes(id));earned=next;
      writeCheckpoint();
      if(run.phase==='won'){playEnding();return;}
    }
    if(awarded.length)announceTitles();
    else if(e.type==='fallen'&&!trial&&fieldCompany(run).includes(run.company.at(-1)))audio.cue('answer','rewind');
    else audio.play(e.type==='clear'?'bell':'rewind');
    showResult();return;
  }
  if(e.type==='goldwing'){
    tell('金鈴鳥　追加報酬＋1',1550);return;
  }
  if(e.type==='skill'){
    if(!battle.lord&&(!e.echo||(e.role!=='blade'&&performance.now()>=signalUntil)))tell((e.echo?ROLES[e.role].name+'の':'')+ROLES[e.role].skill,1050);
    if(e.seal&&audio.combat.field('seal-echo',{echo:e.echo}))return;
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
    tell('番人の攻撃が変わった');
    if(!audio.combat.phase())audio.play('bell');
    return;
  }
  if(e.type==='crosscut')tell('交差斬り',900);
  audio.playEvent(e);
}
let sacrificeSlot=null;
function chooseSacrifice(){
  if(!active()||!run.relics.sacrifice||suspended(battle.lord))return;
  const choices=battle.echoes.filter(g=>g.pose).map(g=>
    '<button class="glass-action" data-sacrifice="'+g.i+'">'+roleName(g.build)+'　HP '+Number(g.actor.hp.toFixed(2))+'</button>');
  if(choices.length)show('sacrifice',heading('この部屋で離脱させる仲間を選択','犠牲の鐘')+
    copy('自分の最大HPの30%を回復し、全員の固有技を再使用可能にします。選んだ仲間は次の部屋で戻ります。')+
    actions(choices.join('')+btn('back','やめる','plain-action')));
}
el('sacrifice').onclick=chooseSacrifice;
function input(){
  const held=(...codes)=>codes.some(k=>keys.has(k));
  const command={x:joyX+Number(held('KeyD','ArrowRight'))-Number(held('KeyA','ArrowLeft')),
    y:joyY+Number(held('KeyS','ArrowDown'))-Number(held('KeyW','ArrowUp')),
    attack:attackEdge||held('KeyJ','KeyZ')||buttonPointers.attack.size>0||mouseId!==null,dash:dashEdge,skill:skillEdge};
  if(sacrificeSlot!==null){command.sacrifice=sacrificeSlot;sacrificeSlot=null;}
  if(mousePoint)command.aim=Math.atan2(mousePoint.y-battle.player.y,mousePoint.x-battle.player.x);
  attackEdge=false;dashEdge=false;skillEdge=false;return command;
}
function frame(time){
  if(film)advanceFilm(Math.min(.1,Math.max(0,time-previous)/1000));
  if(active()){
    debt+=Math.min(100,Math.max(0,time-previous));
    while(debt>=1000/HZ&&active()){
      debt-=1000/HZ;battle.tick(input());
      for(const event of battle.events)onEvent(event);
      if(battle.age%3===0||battle.phase!=='active')renderHud(battle);
    }
    renderer.draw(battle);
  }else debt=0;
  previous=time;if(time>signalUntil)el('signal').hidden=true;
  requestAnimationFrame(frame);
}
panel.addEventListener('click',event=>{
  const target=event.target.closest('button');if(!target)return;
  if(target.closest('.listening'))return;
  audio.wake();const {role,item,action,preview}=target.dataset;
  if(action==='browse-stars'){trial=true;trialRelics();return;}
  if(action==='next-stars'){trialRelics(Number(panel.dataset.page)+1);return;}
  if(action==='sample'||(screen==='stars'&&trial&&item)){
    trial=true;run=starTrial(sample,item);enter(undefined,undefined,!!item);return;
  }
  if(screen==='epilogue'){endFilm();return;}
  if(screen==='journal'&&action==='replay'&&saved?.mastery===GUARDIAN_JOBS.length){playEnding(true);return;}
  if(screen==='roster'&&(target.hasAttribute('data-member')||target.hasAttribute('data-copy'))){
    handleParty(panel,run,target);return;
  }
  if(screen==='carry'){
    if(action==='previous'||action==='close'){back();return;}
    if(target.dataset.carry){toggleLegacy(target);return;}
    if(target.dataset.continue){
      const picks=Array.from(panel.querySelectorAll('[data-carry][aria-pressed=true]'),b=>b.dataset.carry);
      if(succeedLife(run,target.dataset.continue,picks))beginLife();
    }
    return;
  }
  if(target.dataset.filter){filterGear(target);return;}
  if(screen==='sacrifice'&&target.dataset.sacrifice!==undefined){
    back();sacrificeSlot=Number(target.dataset.sacrifice);return;
  }
  if(target.dataset.area!==undefined){area(Number(target.dataset.area));return;}
  if(action==='close'){back();return;}
  if(action==='sounds'){listen();return;}
  if(action==='guide'){guide();return;}
  if(action==='help'){help();return;}
  if(action==='fresh'){fresh();return;}
  if(action==='choose-first'){chooseFirst();return;}
  if(debug&&action==='debug-settings'){openDebug();return;}
  if(debug&&action==='debug-retry'){startDebug(debugSettings);return;}
  if(screen==='codex'&&preview&&Object.hasOwn(ROLES,preview)){startTrial(preview);return;}
  if(role&&Object.hasOwn(ROLES,role)){
    if(screen==='start'){
      run=expedition(crypto.getRandomValues(new Uint32Array(1))[0],role,saved?.mastery||0,0,el('reprise')?.checked);trial=false;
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
  if(action==='depart')depart();
  if(action==='trial')startTrial(trial&&run?run.role:'blade');
  if(action==='codex')codex();
  if(action==='roster')roster();
});
dialog.addEventListener('cancel',event=>{
  if(screen==='epilogue'){event.preventDefault();endFilm();return;}
  if(screen==='debug'){event.preventDefault();if(battle)back();return;}
  event.preventDefault();if(['help','pause','roster','guide','journal','map','fresh','start','codex','carry','stars','sample','sacrifice','sounds'].includes(screen))back();
});
el('route').onclick=e=>{
  const button=e.target.closest('[data-area]');
  if(button)area(Number(button.dataset.area));
};
el('journal').onclick=journal;el('bestiary').onclick=guide;el('fresh').onclick=fresh;
const full=el('fullscreen');
full.hidden=!document.fullscreenEnabled;
full.onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{full.hidden=true;}
  if(active())canvas.focus({preventScroll:true});
};
document.addEventListener('fullscreenchange',()=>{
  full.title=document.fullscreenElement?'全画面を終了':'全画面表示';
  full.setAttribute('aria-label',full.title);
});
el('depart').onclick=depart;el('trial').onclick=()=>startTrial();el('codex').onclick=codex;el('members').onclick=roster;el('pause').onclick=pause;el('help').onclick=help;
if(debug){
  el('debug-tools').hidden=false;
  el('debug-settings').onclick=openDebug;
  el('debug-retry').onclick=()=>startDebug(debugSettings);
  el('debug-floor').onclick=()=>{
    debugSettings={...debugSettings,showFloor:!debugSettings.showFloor};
    syncDebugFloor();renderer.draw(battle);canvas.focus({preventScroll:true});
  };
}
el('sound').onclick=()=>{
  sound=!sound;audio.setEnabled(sound);syncSound();
  if(sound&&battle)prepareAudio();
  try{if(!debug)localStorage.setItem(soundKey,sound?'on':'off');}catch{/* Keep this session's choice. */}
  if(active())canvas.focus({preventScroll:true});
};
const gameKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyJ','KeyZ','Space','KeyK','KeyE','KeyX']);
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing||dialog.open)return;
  if(!active()){
    if(e.code==='Enter'&&!e.repeat&&!e.target.closest?.('button,a')&&!landing.hidden){e.preventDefault();depart();}return;
  }
  if(e.code==='KeyF'&&run.relics.sacrifice){e.preventDefault();if(!e.repeat)chooseSacrifice();return;}
  if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();if(!e.repeat)pause();return;}
  if(!gameKeys.has(e.code)||e.target.closest?.('button,a'))return;
  e.preventDefault();
  if(!e.repeat&&!keys.has(e.code)){
    if(e.code==='KeyJ'||e.code==='KeyZ')attackEdge=true;
    if(e.code==='Space'||e.code==='KeyK')dashEdge=true;
    if(e.code==='KeyE'||e.code==='KeyX')skillEdge=true;
  }
  keys.add(e.code);
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{resetInput();pause();});
document.addEventListener('visibilitychange',()=>{
  if(film)audio.setMusicPlaying(!document.hidden);
  if(document.hidden){stopListening?.();cover.pause();resetInput();pause();}else autoCover();
});
canvas.onpointerdown=e=>{
  if(!active()||e.pointerType==='touch'||e.button!==0)return;
  canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);mouseId=e.pointerId;attackEdge=true;
  mousePoint=renderer.pointToWorld(e.clientX,e.clientY);
};
canvas.onpointermove=e=>{if(e.pointerId===mouseId)mousePoint=renderer.pointToWorld(e.clientX,e.clientY);};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(e.pointerId===mouseId){mouseId=null;mousePoint=null;}};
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
  };
  b.onclick=e=>{if(active()&&e.detail===0){trigger();canvas.focus({preventScroll:true});}};
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
    if(pointers.delete(e.pointerId)&&!pointers.size)b.classList.remove('held');
  };
}
paint();syncSound();home();inviteSample();requestAnimationFrame(frame);
