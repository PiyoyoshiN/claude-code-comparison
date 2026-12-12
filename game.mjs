import { Tape, newRun, choicesFor, roomsFor, HZ, LEGACY, RELICS, clamp } from './engine.mjs';
import { SCORE_ROOMS, NOTE_TICKS } from './score.mjs';
import { Renderer, icon } from './art.mjs';
import { BelfryAudio } from './audio.mjs';
import {roomFor,capFor} from './content/rooms.mjs';
import {towerById,TOWERS,isOpen} from './content/towers.mjs';
import {FAMILIES,setsFor} from './content/relics.mjs';
import {SAVE_KEY,loadSave,createExpedition,battleFor,fallenTapes,leaveEcho,retryCheckpoint,measure,reward,visit,exportMetrics} from './ui/progress.mjs';
import {postHTML,recordsHTML,settingsHTML} from './ui/post.mjs';
import {fieldGuideHTML,bindFieldGuide} from './ui/field-guide.mjs';
import {objective,mechanismTitle} from './ui/mechanisms.mjs';
import {FORM_NAMES} from './mechanics/chorus.mjs';
import {fallHTML,MemoryReplay} from './ui/last-moments.mjs';

const byId = id => document.getElementById(id);
const app=byId('app'), arena=byId('arena'), dialog=byId('dialog'), layer=byId('modal-layer');
const renderer=new Renderer(arena);
const two=n=>String(n).padStart(2,'0');
import {head,badge,button,buttons,stats,clock} from './ui/layout.mjs';
let selectedTower='tower',startRoom=0;
let {meta,slots}=loadSave();
const audio=new BelfryAudio(meta.sound);
let run=null, battle=null, view='title', modal='', returnFocus=null;
let memoryReplay=null;
let introUntil=0, noticeUntil=0, choiceAt=0, saveFailed=false;
const encodedTapes=new WeakMap();
const held=new Set();
let joyX=0,joyY=0,stickId=null,mouseAim=null,mouseId=null,attackTouch=false,rewindTouch=false;
let attackQueued=false,dashQueued=false,rewindHeld=0,rewindLatched=false;
let hudToken='',frameDebt=0,prevTime=0;
const notice=byId('notice'),intro=byId('intro'),charge=byId('charge');
function paintIcons(root=document) {
  root.querySelectorAll('canvas[data-icon]').forEach(el=>icon(el,el.dataset.icon,el.dataset.ink));
}
function announce(text) {byId('announce').textContent=text;}
function toast(text,ms=2200) {
  notice.textContent=text;notice.hidden=false;noticeUntil=performance.now()+ms;
}
function persist() {
  try {
    localStorage.setItem(SAVE_KEY,JSON.stringify({version:2,meta,slot:slots.tower,scoreSlot:slots.score}));
    saveFailed=false;
  } catch {
    if(!saveFailed){saveFailed=true;toast('保存容量が足りないか、ブラウザの保存機能が無効です。',4200);}
  }
}
function checkpoint() {
  if(run && battle && !['won','fallen','ending'].includes(run.phase)) {
    const tapes=run.phase!=='battle'?[]:battle.phase==='rewind'?[...battle.tapes,battle.tape]:battle.tapes;
    slots[run.route]={run:{...run},tapes:tapes.slice(-capFor(run)).map(t=>{
      if(!encodedTapes.has(t))encodedTapes.set(t,t.encode());
      return encodedTapes.get(t);
    })};
  }
  persist();
}
function soundUI() {
  const el=byId('sound'), label=meta.sound?'音声をオフにする':'音声をオンにする';
  el.setAttribute('aria-pressed',String(meta.sound));el.setAttribute('aria-label',label);el.title=label;
  icon(el.querySelector('canvas'),meta.sound?'sound':'mute',meta.sound?'#d6d9bf':'#879a8e');
}
function showTitle() {
  view='title';run=null;battle=null;choiceAt=0;
  audio.beginFloor(null);
  clearInput();hideDialog();app.classList.remove('playing','in-score');
  byId('cover').hidden=false;arena.hidden=true;
  for(const id of ['combat-head','battle-rail','touch-pad','boss-bar','rewinding','intro','notice','charge','score-guide'])byId(id).hidden=true;
  byId('title-rail').hidden=false;byId('best-depth').textContent=meta.best?meta.best+' / 30室':'未踏';
  const slot=slots.tower;
  byId('start-label').textContent='鐘守の詰所へ';
  byId('score-state').textContent=slots.score?'第'+(slots.score.run.floor+1)+'楽章から再開':'全3楽章';
  const note=byId('resume-note');note.hidden=!slot;byId('new-run').hidden=true;
  if(slot)note.textContent='中断記録　'+towerById[slot.run.tower].name+' ／ '+roomFor(slot.run).name;
}
function openPost(){
  showTitle();view='post';selectedTower=slots.tower?.run.tower||TOWERS.find(t=>!meta.clears.includes(t.id)&&isOpen(t.id,meta.clears))?.id||'heart';startRoom=0;
  showDialog('post');audio.wake();audio.beginFloor('post');
}
function enterGame() {
  view='battle';app.classList.add('playing');byId('cover').hidden=true;byId('title-rail').hidden=true;
  const score=run.route==='score';
  app.classList.toggle('in-score',score);byId('score-guide').hidden=false;
  byId('counter-label').textContent=score?'鐘':'残敵';
  if(run.phase==='battle'){
    const cue=score?(battle.room.boss?'mirror':'hall'):(battle.room.guardian?(run.tower==='tower'?'boss':run.tower==='heart'?'lord':'warden'):battle.room.rest?'post':towerById[run.tower].cue);
    audio.beginFloor(cue,score?null:battle.room);
  }
  for(const id of ['arena','combat-head','battle-rail','touch-pad'])byId(id).hidden=false;
  byId('rewinding').hidden=true;notice.hidden=true;charge.hidden=true;
  hudToken='';frameDebt=0;prevTime=performance.now();
  renderer.resize();renderer.draw(battle);updateHUD(true);arena.focus({preventScroll:true});
}
function makeSeed() {
  if(globalThis.crypto?.getRandomValues)return crypto.getRandomValues(new Uint32Array(1))[0];
  return (Date.now()^Math.floor(Math.random()*2**32))>>>0;
}
function locationName(){return '第'+(run.floor+1)+(run.route==='score'?'楽章':'層');}
function locationCount(){return (run.route==='score'?'SCORE ':'FLOOR ')+two(run.floor+1)+' / '+two(roomsFor(run).length);}
function floorIntro() {
  byId('intro-floor').textContent=locationCount();
  byId('intro-name').textContent=battle.final?FORM_NAMES[run.form]:battle.room.name;intro.hidden=true;
  void intro.offsetWidth;intro.hidden=false;introUntil=performance.now()+1950;
  announce(locationName()+'、'+battle.room.name);audio.play('bell');
}
function rememberDepth(){visit(meta,run);}
function begin(fresh=false,route='tower') {
  audio.wake();hideDialog();clearInput();
  let tapes=[];const slot=slots[route];
  if(slot && !fresh) {
    run=slot.run;
    try {tapes=slot.tapes.map(raw=>{const t=Tape.decode(raw);encodedTapes.set(t,raw);return t;});}
    catch {tapes=[];saveFailed=true;}
  } else run=route==='score'?newRun(makeSeed(),meta.marks,route):createExpedition(meta,selectedTower,startRoom,makeSeed());
  battle=battleFor(run,tapes.length?tapes:fallenTapes(meta,run));rememberDepth();
  enterGame();checkpoint();
  if(run.phase!=='battle'){intro.hidden=true;showDialog(run.phase);}
  else {
    floorIntro();
    if(route==='tower' && run.floor===0 && !battle.tapes.length)toast('J長押しで斬撃。R長押しで今の動きを残響に託す。',3400);
  }
}
function chooseRelic(id) {
  if(modal!=='choice'||run.phase!=='choice'||!choicesFor(run).includes(id))return;
  run.relics[id]=(run.relics[id]||0)+1;if(!meta.found.includes(id))meta.found.push(id);
  nextRoom();audio.play('pick');toast(RELICS[id].name+' を装備');
}
function nextRoom() {
  run.floor++;run.step=0;run.phase='battle';run.roomTicks=0;run.roomRewinds=0;run.roomDeaths=0;
  run.loggedRoomTicks=0;run.loggedRoomRewinds=0;rememberDepth();
  battle=battleFor(run,fallenTapes(meta,run));clearInput();hideDialog();enterGame();checkpoint();
  floorIntro();
}
function cleared() {
  audio.setMusicPlaying(false);
  const score=run.route==='score', final=run.floor===roomsFor(run).length-1;
  if(!score && battle.final && run.form<2){
    run.form++;battle=battleFor(run);clearInput();enterGame();checkpoint();floorIntro();toast('形態の入口を記録した');return;
  }
  let gain;
  if(score){gain=[1,2,4][run.floor];meta.bank+=gain;run.earned+=gain;}
  else{measure(meta,battle,true);gain=reward(meta,battle);}
  run.phase=final?'won':score?'interlude':'choice';
  if(final){
    if(score){meta.scoreWins++;meta.scoreFastest=meta.scoreFastest?Math.min(meta.scoreFastest,run.ticks):run.ticks;}
    else {meta.wins++;meta.last={ticks:run.ticks,rewinds:run.rewinds,echoKills:run.echoKills};}
    slots[run.route]=null;persist();
  }else checkpoint();
  clearInput();choiceAt=performance.now()+560;intro.hidden=true;
  if(!score)toast('踏破　時晶 +'+gain,1400);
  if(final||!score)audio.play(final?'win':'bell');
}
function fallen(){
  if(run.phase==='fallen')return;
  audio.setMusicPlaying(false);slots.tower=retryCheckpoint(meta,battle);run.phase='fallen';
  intro.hidden=true;charge.hidden=true;notice.hidden=true;
  persist();showDialog('fallen');
}
function retryHere(){
  if(modal!=='fallen'||!slots.tower)return;
  begin(false);intro.hidden=true;
  toast(battle.lockRewind?'合唱と再合流':'残響 '+two(battle.echoes.length)+' 体と再挑戦');audio.play('joined');
}
function onBattleEvent(e) {
  if(e.type==='circuit'){
    checkpoint();updateHUD(true);audio.play('bell');toast('次の機構へ　'+battle.room.station+'　／　体力＋1',1900);return;
  }
  if(e.type==='fallen'){fallen();return;}
  if(e.type==='crosscut'){
    const report=['交差斬り'];if(e.hits)report.push(e.hits+'体に命中');if(e.parries)report.push(e.parries+'発を相殺');
    toast(report.join('　'),1100);announce(report.join('、'));audio.play('crosscut');return;
  }
  if(e.type==='unsealed'){toast(e.label+'　成立');audio.play('chord');return;}
  if(e.type==='erased'||e.type==='stolen'||e.type==='lastBell'){toast(({erased:'時喰いが残響を消した',stolen:'最古の残響が黒い影に変わった',lastBell:'中央の鐘が開いた'})[e.type]);return;}
  if(e.type==='rewind'){
    audio.setMusicPlaying(false);
    if(run.route==='tower')meta.loops++;
    checkpoint();intro.hidden=true;notice.hidden=true;charge.hidden=true;
    byId('rewind-detail').textContent=clock(battle.tape.length)+' の行動を残響に刻む';
    byId('rewinding').hidden=false;announce('時間逆行');audio.play('rewind');
  } else if(e.type==='joined'){
    audio.rewindMusic();
    byId('rewinding').hidden=true;attackQueued=false;dashQueued=false;rewindHeld=0;
    rewindLatched=held.has('KeyR')||rewindTouch;checkpoint();
    let msg='残響 '+two(battle.tapes.length)+' が合流';
    if(battle.crosscut&&battle.tapes.length===1&&!run.crosscuts)msg+='　回避で横切ると交差斬り';
    toast(msg);announce(msg);audio.play('joined');
  } else if(e.type==='plate')toast('二つの時盤を自分と残響で同時に踏むと共鳴',2500);
  else if(e.type==='resonance'){toast('時盤共鳴　敵全体に衝撃波',2400);audio.play('pick');}
  else if(e.type==='armor')toast('時鎧が発動　残響の斬撃が鎧を貫く',2500);
  else if(e.type==='note')audio.bellNote(e.index,e.pan);
  else if(e.type==='chord'){
    const msg=battle.room.boss?'鏡の封印が砕けた':'和音成立';
    toast(msg,1800);announce(msg);audio.play('chord');
  }
  else if(e.type==='clear')cleared();
  else audio.playEvent(e);
}
function timeline() {
  const c=byId('timeline').getContext('2d'), w=c.canvas.width,h=c.canvas.height;
  c.clearRect(0,0,w,h);
  const performers=battle.echoes, longest=performers.reduce((n,g)=>Math.max(n,g.tape.length),battle.age);
  const range=Math.max(10*HZ,Math.ceil(longest/(10*HZ))*10*HZ), x=t=>Math.min(w-2,t/range*(w-4)+2);
  c.fillStyle='#20352c';c.fillRect(1,3,w-2,h-6);
  c.fillStyle='#3e5445';
  const interval=Math.max(5*HZ,Math.ceil(range/(6*HZ))*HZ);
  for(let t=0;t<range;t+=interval)c.fillRect(x(t),3,1,h-6);
  performers.forEach((ghost,i)=>{
    const t=ghost.tape,y=6+i*5;c.fillStyle='#3b6b5e';c.fillRect(2,y,x(t.length)-2,3);
    c.fillStyle=ghost.stolen?'#db8fa9':ghost.erased?'#666977':ghost.guest?'#b2b3f4':'#83d9c1';
    const position=ghost.guest||ghost.stolen?ghost.cursor%t.length:Math.min(ghost.cursor,t.length);
    c.fillRect(2,y,x(position)-2,2);
    if(battle.chord) {
      for(const phrase of ghost.phrases){
        c.fillStyle=['#b6ffef','#ffd28d','#d9b9ff'][phrase.bell];
        c.fillRect(x(phrase.start),y-1,Math.max(2,x(phrase.end)-x(phrase.start)),3);
      }
    }
  });
  c.fillStyle='#bc9859';c.fillRect(2,h-8,x(battle.age)-2,2);
  c.fillStyle='#f7d18e';c.fillRect(x(battle.age),2,2,h-4);
}
const bellNames=['Ⅰ','Ⅱ','Ⅲ'];
function scoreHint() {
  if(battle.chord.solved)return battle.room.boss?'封印が解けた。赤い足跡を離れて、鏡守を斬ろう。':'すべての鐘が響き合った。';
  const parts=battle.recordedBells, alone=!parts.length;
  if(!alone && battle.age>=battle.lastNoteEnd+NOTE_TICKS)return '残響の演奏は終了。鐘を鳴らす時間を長めに取って巻き戻そう。';
  if(battle.chord.playerHit && Math.min(parts.length,battle.performers)<battle.plan.bells.length-1)return '斬撃を続けたまま、Rか砂時計を長押しして演奏を残そう。';
  if(alone)return '鐘の輪に入って斬撃を長押し。好きな鐘から鳴らそう。';
  return '残響は '+parts.map(i=>bellNames[i]).join('・')+' を演奏。別の鐘の輪で斬撃を長押ししよう。';
}
function updateHUD(force=false) {
  const p=battle.player, n=battle.echoes.filter(g=>!g.erased&&!g.stolen).length, remaining=battle.remaining;
  const chord=battle.chord;
  const upcoming=chord&&!chord.solved?battle.cues[battle.nextCue]:null;
  const seconds=upcoming?Math.ceil((upcoming.start-battle.age)/HZ):null;
  const key=[p.hp,battle.stats.hp,n,remaining,run.floor,chord?.lit.join(),chord?.playerHit,upcoming?.bell,seconds,chord?'':objective(battle),chord&&battle.age>=battle.lastNoteEnd+NOTE_TICKS].join(':');
  if(force||key!==hudToken) {
    hudToken=key;
    const hearts=byId('hearts');hearts.setAttribute('aria-label','体力 '+p.hp+' / '+battle.stats.hp);
    hearts.innerHTML=Array.from({length:battle.stats.hp},(_,i)=>i+.5===p.hp?'<i class="half"></i>':i<p.hp?'<i></i>':'<i class="empty"></i>').join('');
    byId('foes').textContent=chord?chord.lit.filter(Boolean).length+' / '+chord.lit.length:two(remaining);
    byId('echo-count').textContent=two(n);
    byId('floor-name').textContent=battle.room.name;byId('floor-count').textContent=locationCount();
    if(!chord){byId('score-task').textContent=mechanismTitle(battle);byId('score-hint').textContent=objective(battle);byId('score-cue').hidden=true;}
    if(chord){
      byId('score-task').textContent=chord.solved&&battle.room.boss?'鏡守戦':battle.room.voices;
      byId('score-hint').textContent=scoreHint();
      const cue=byId('score-cue');cue.hidden=!upcoming;
      if(upcoming)cue.textContent='次の残響 '+bellNames[upcoming.bell]+'　'+Math.max(0,seconds)+'秒';
    }
  }
  byId('dash-meter').style.setProperty('--ready',String(1-p.dashCd/battle.stats.dashCd));
  const boss=battle.enemies.find(e=>e.major&&e.alive&&e.mode!=='portal');
  byId('boss-bar').hidden=!boss;
  if(boss){
    byId('boss-bar').querySelector('span').textContent=battle.final?'残刻の主 ・ '+FORM_NAMES[run.form]:boss.name+(battle.chord&&!battle.chord.solved?' ・ 封印':'');
    byId('boss-bar').querySelector('b').style.transform='scaleX('+boss.hp/boss.maxHp+')';
  }
  byId('time').textContent=clock(battle.age);timeline();
}
const closeButton='<button class="close-dialog" data-action="close" aria-label="閉じる">×</button>';
function guideHTML(){
  return head('遊び方','book')+'<p class="lead">詰所から塔に出発し、番人を倒す。R長押しで今の動きを残響に託せる。本編で倒れたら、その場で残響と再挑戦するか、時晶を持って帰還する。</p>'+
    '<div class="ghost-tip">青緑の残響は、過去のあなた。前回と同じ時刻・位置・向きで斬り、敵を引きつける。記録の終点で消え、次の巻き戻しでまた現れる。</div>'+
    '<div class="guide-list"><div><b>移動</b><kbd>WASD</kbd> / 矢印キー / 左スティック</div>'+
    '<div><b>斬撃</b><kbd>J</kbd> / 斬撃ボタンを長押しで自動照準。マウス長押しでその方向を狙う。</div>'+
    '<div><b>回避</b><kbd>SPACE</kbd> / 回避ボタン。短い間、敵の攻撃をすり抜ける。</div>'+
    '<div><b>交差斬り（本編）</b>青緑の残響に向かって回避。すれ違うと二人の刃が周囲の敵を斬り、近くの弾を消す。</div>'+
    '<div><b>任意に巻き戻す</b><kbd>R</kbd> / 砂時計ボタンを少し長押し。生きている間も残響を作れる。</div></div>'+
    '<p>二つの時盤を残響と同時に踏むと、衝撃波が敵全体を襲う。各巻き戻しにつき一度だけ発動する。</p>'+
    '<p>一部の部屋は、仕掛けを解いて残敵を倒すと次の機構に切り替わる。作動済みの機構は巻き戻しても開いたまま。倒れた部屋を訪ね直すと、前回の自分も参戦する。</p>'+
    '<p>本編の残響枠は最初3体、永久刻印で最大5体。枠がいっぱいなら最古の録音が入れ替わる。遺物は同じ系統を3種類集めると追加効果。斬撃は3撃目が強撃。踏破すると体力が全回復し、遺物をひとつ選べる。残響は記録したフロアで共闘する。</p>'+
    '<h3 class="subheading">外伝「残響の譜」</h3><p>鐘の輪に入って斬撃を続けると音が残る。そのまま巻き戻し、前の鐘を残響に任せて別の鐘を鳴らそう。鐘ごとに一人の奏者が必要。音が消える前に全員の演奏が重なれば成功。音声オフでも、輪の光と画面右上の数で確かめられる。</p>'+
    '<p class="muted-note">Escで一時停止。フロア到達・巻き戻し・遺物選択時に自動保存。再開地点はそのフロアの入口。</p>'+buttons(button('close','戻る',true));
}
function relicHTML(){
  const cards=choicesFor(run).map((id,i)=>{
    const d=RELICS[id];return '<button class="relic-card" data-relic="'+id+'">'+badge(d.mark)+'<b>'+d.name+'</b><span>'+FAMILIES[d.family]+' ／ '+d.desc+'</span><small>選択　'+(i+1)+'</small></button>';
  }).join('');
  return head('遺物をひとつ選ぶ','gem','第'+(run.floor+1)+'層「'+battle.room.name+'」踏破')+
    '<p>今回の部屋　'+(run.lastRank?'ランク '+run.lastRank:'補助あり')+'。次の層では体力が全回復する。選んだ遺物は、今回の探索が終わるまであなたと残響を強化する。</p><div class="relic-grid">'+cards+'</div>';
}
function pauseHTML(){
  const owned=Object.entries(run.relics).filter(([,n])=>n>0);
  const effects={blade:'全斬撃の威力＋1',gear:'回避待ち時間−15%',echo:'残響の威力＋1',bell:'最大体力＋1'};
  const active=Object.entries(setsFor(run.relics)).filter(([,on])=>on).map(([id])=>FAMILIES[id]+'の揃い　'+effects[id]);
  return head('一時停止','pause',locationName()+'「'+battle.room.name+'」')+
    stats([[clock(battle.age),'今回の時間'],[battle.tapes.length,'この層の残響'],[run.echoKills,'残響による撃破'],...(battle.crosscut?[[run.crosscuts,'遠征中の交差斬り']]:[])])+
    (owned.length?'<div class="perks">'+owned.map(([id,n])=>'<span>'+RELICS[id].name+(n>1?' ×'+n:'')+'</span>').join('')+'</div>':'')+
    (active.length?'<p>'+active.join(' ／ ')+'</p>':'')+
    '<p class="muted-note">タイトルに戻ると、次はこの部屋の入口から。記録済みの残響は引き継がれる。</p>'+
    (run.route==='tower'?'<details><summary>この部屋の碑文</summary><p>'+battle.room.inscription+'</p></details>':'')+buttons(button('close','戦いに戻る',true),button('help','遊び方'),...(run.route==='tower'?[button('field-guide','魔物手帳')]:[]),button('home',run.route==='tower'?'詰所へ戻る':'タイトルへ'));
}
function endHTML(){
  if(run.route==='score')return head('残響の譜、完奏','score','終楽章「忘刻の鏡座」')+
    '<p class="lead">鏡が砕けたあとも、一つ目の鐘だけが鳴っていた。最初にそこへ立ったあなたが、まだ剣を振っている。</p>'+
    stats([[clock(run.ticks),'演奏時間'],[run.rewinds,'巻き戻し'],[run.earned,'獲得した時晶']])+
    buttons(button('home','タイトルへ',true),button('again','もう一度演奏する'));
  if(run.tower==='heart')return head('最後の鐘','hourglass','AFTERBELL')+'<div class="credits"><div class="credits-roll"><p>すべての残響が、ひとつの朝を鳴らした。</p><h3>AFTERBELL</h3><p>企画<br><strong>PiyoyoshiN</strong></p><p>ゲーム制作<br><strong>Codex</strong></p><p>音楽<br><strong>Suno</strong></p><p>エンディング曲<br><strong>長針の朝</strong></p><p>最後の鐘を鳴らした奏者<br><strong>あなたと、'+battle.final.voices+'人の残響</strong></p></div></div><p class="muted-note">逆時計モードを解放。詰所の設定で切り替えられる。</p>'+buttons(button('post','詰所に帰る',true));
  return head(towerById[run.tower].name+' 踏破','bell')+'<p class="lead">'+(run.tower==='tower'?'番鐘は止まった。それでも地下から鐘の音が返ってくる。':battle.room.inscription)+'</p><div class="ghost-tip">習得　'+towerById[run.tower].skill+' ／ 次の塔への道が開いた。</div>'+buttons(button('post','鐘守の詰所へ',true));
}
function interludeHTML(){
  const room=battle.room, next=SCORE_ROOMS[run.floor+1];
  return head(room.voices+'、成立','score',locationName()+'「'+room.name+'」')+
    '<p class="lead">'+room.passage+'</p><div class="ghost-tip">次の楽章「'+next.name+'」<br>'+
    (next.boss?'二つの鐘で封印を解こう。鏡守は、あなたが歩いた道を写し取る。':'今度の鐘は三つ。演奏を二人の残響に預けて、振り子の先の鐘を鳴らそう。')+'</div>'+
    buttons(button('next','次の楽章へ',true),button('home','タイトルへ'));
}
function showDialog(name) {
  if(!['post','settings','records','field-guide','replace','depart-confirm'].includes(name)||view==='battle')audio.setMusicPlaying(false);
  clearInput();frameDebt=0;memoryReplay=null;
  if(!modal)returnFocus=document.activeElement;
  modal=name;dialog.classList.toggle('wide',['post','choice','records','field-guide'].includes(name));
  dialog.classList.toggle('fall-dialog',name==='fallen');
  const dismissible=['pause','help','records','settings','post','field-guide','depart-confirm','replace'].includes(name);
  let content='';
  if(name==='help')content=guideHTML();
  else if(name==='records')content=recordsHTML(meta);
  else if(name==='post')content=postHTML(meta,slots.tower,selectedTower,startRoom);
  else if(name==='field-guide')content=fieldGuideHTML(view==='battle'?run.tower:selectedTower,view==='battle');
  else if(name==='settings')content=settingsHTML(meta);
  else if(name==='depart-confirm')content=head('新しい遠征','loop')+'<p>進行中の本編の中断記録を置き換える。時晶・近道・刻印は引き継ぐ。</p>'+buttons(button('back','戻る'),button('depart-fresh','出発する',true));
  else if(name==='fallen')content=fallHTML(battle,slots.tower);
  else if(name==='pause')content=pauseHTML();
  else if(name==='choice')content=relicHTML();
  else if(name==='interlude')content=interludeHTML();
  else if(name==='end')content=endHTML();
  else if(name==='replace')content=head('新しい探索','loop')+'<p>今の探索を終え、第1層から新しい配置で始める。集めた時晶と永久刻印は引き継がれる。</p>'+buttons(button('close','戻る'),button('again','新しく始める',true));
  if(name==='end'&&run?.tower==='heart'&&run.route!=='score')audio.beginFloor('credits');
  dialog.innerHTML=(dismissible?closeButton:'')+content;
  layer.hidden=false;paintIcons(dialog);
  if(name==='field-guide')bindFieldGuide(dialog);
  if(name==='fallen'){
    memoryReplay=new MemoryReplay(dialog,battle,renderer,performance.now());
    dialog.querySelector('[data-action="retry-here"]').focus({preventScroll:true});
  }else dialog.focus({preventScroll:true});
}
function hideDialog() {modal='';memoryReplay=null;layer.hidden=true;dialog.innerHTML='';frameDebt=0;prevTime=performance.now();}
let helpFromPause=false;
function closeDialog() {
  if(!modal || ['choice','interlude','end','fallen'].includes(modal))return;
  if(modal==='post'){showTitle();return;}
  if(modal==='field-guide'){
    showDialog(view==='post'?'post':'pause');
    dialog.querySelector('[data-action="field-guide"]').focus({preventScroll:true});
    return;
  }
  if(view==='post'){showDialog('post');return;}
  if(modal==='help' && helpFromPause){helpFromPause=false;showDialog('pause');return;}
  hideDialog();clearInput();
  if(view==='battle'){
    if(usable())audio.setMusicPlaying(true);
    arena.focus({preventScroll:true});
  }
  else if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
}
function requireResult(){
  if(modal==='fallen')return true;
  if(view==='battle' && run.phase!=='battle'){choiceAt=0;showDialog(run.phase==='won'?'end':run.phase);return true;}
  return false;
}
function pauseGame(){
  if(view!=='battle'||modal)return;
  if(requireResult())return;
  checkpoint();showDialog('pause');
}
dialog.addEventListener('click',e=>{
  const el=e.target.closest('button');if(!el)return;audio.wake();
  if(el.dataset.relic){chooseRelic(el.dataset.relic);return;}
  if(el.dataset.tower){selectedTower=el.dataset.tower;startRoom=0;showDialog('post');return;}
  const id=el.dataset.buy;
  if(id&&Object.hasOwn(LEGACY,id)){
    const level=meta.marks[id]||0,price=LEGACY[id].costs[level];
    if(Number.isFinite(price)&&meta.bank>=price){
      meta.bank-=price;meta.marks[id]=level+1;persist();audio.play('pick');showDialog('records');
    }return;
  }
  switch(el.dataset.action){
    case 'memory-play': memoryReplay?.toggle(performance.now());break;
    case 'retry-here': retryHere();break;
    case 'fall-post':
      if(modal!=='fallen')break;
      if(!battle.final){leaveEcho(meta,battle,slots.tower.tapes);slots.tower=null;}
      persist();openPost();break;
    case 'close': closeDialog();break;
    case 'help': helpFromPause=true;showDialog('help');break;
    case 'home': if(run?.phase!=='won')checkpoint();if(run?.route==='tower')openPost();else showTitle();byId('start').focus();break;
    case 'post': openPost();break;
    case 'resume': begin(false);break;
    case 'depart': if(slots.tower)showDialog('depart-confirm');else begin(true);break;
    case 'depart-fresh': begin(true);break;
    case 'back': if(view==='post')showDialog('post');else closeDialog();break;
    case 'post-records': showDialog('records');break;
    case 'field-guide': showDialog('field-guide');break;
    case 'settings': showDialog('settings');break;
    case 'assist': meta.assist=!meta.assist;persist();showDialog('settings');break;
    case 'inverse': if(meta.ending)meta.inverse=!meta.inverse;persist();showDialog('settings');break;
    case 'export': downloadMeasures();break;
    case 'again': begin(true,run?.route??'tower');break;
    case 'score': begin(false,'score');break;
    case 'next': if(modal==='interlude'&&run.phase==='interlude')nextRoom();break;
  }
});
function downloadMeasures(){const url=URL.createObjectURL(new Blob([JSON.stringify(exportMetrics(meta),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='afterbell-play-records.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
dialog.addEventListener('change',e=>{if(e.target.id==='carry-choice'&&meta.found.includes(e.target.value)){meta.carry=e.target.value;persist();}if(e.target.id==='start-room'){startRoom=Number(e.target.value)||0;showDialog('post');}});
layer.addEventListener('click',e=>{if(e.target===layer)closeDialog();});
byId('start').addEventListener('click',openPost);
byId('score-start').addEventListener('click',()=>begin(false,'score'));
byId('new-run').addEventListener('click',()=>showDialog('replace'));
byId('help').addEventListener('click',()=>{if(!requireResult()){helpFromPause=false;showDialog('help');}});
byId('records').addEventListener('click',()=>{if(!requireResult())showDialog('records');});
byId('pause').addEventListener('click',pauseGame);
byId('sound').addEventListener('click',()=>{meta.sound=!meta.sound;audio.setEnabled(meta.sound);audio.play('ui');soundUI();persist();if(view==='battle')arena.focus({preventScroll:true});});
const full=byId('fullscreen');
if(!app.requestFullscreen)full.hidden=true;
full.addEventListener('click',async()=>{
  try {if(document.fullscreenElement)await document.exitFullscreen();else await app.requestFullscreen();}
  catch{toast('このブラウザでは全画面表示を利用できません。');}
});
document.addEventListener('fullscreenchange',()=>{const text=document.fullscreenElement?'全画面を終了':'全画面表示';full.title=text;full.setAttribute('aria-label',text);});

function clearInput(){
  held.clear();joyX=0;joyY=0;stickId=null;mouseAim=null;mouseId=null;attackTouch=false;rewindTouch=false;
  attackQueued=false;dashQueued=false;rewindHeld=0;rewindLatched=false;
  byId('stick-knob').style.transform='none';byId('stick').classList.remove('held');charge.hidden=true;
  for(const el of document.querySelectorAll('.round.pressed'))el.classList.remove('pressed');
}
const usable=()=>view==='battle'&&!modal&&run?.phase==='battle'&&battle?.phase==='active';
const keys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyJ','KeyZ','Space','KeyK','KeyR']);
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;
  if(modal){
    if(e.code==='Escape'){e.preventDefault();closeDialog();return;}
    if(modal==='choice'&&!e.repeat && /^Digit[123]$/.test(e.code)){chooseRelic(choicesFor(run)[Number(e.code.at(-1))-1]);return;}
    if(e.code==='Tab'){
      const focusable=[...dialog.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,a[href]')].filter(el=>el.getClientRects().length), index=focusable.indexOf(document.activeElement);
      if(focusable.length && (e.shiftKey?index<=0:index<0||index===focusable.length-1)){
        e.preventDefault();focusable[e.shiftKey?focusable.length-1:0].focus();
      }
    }return;
  }
  if(view==='title'){
    if(e.code==='Enter'&&!e.repeat && !e.target.closest?.('button,a')){e.preventDefault();openPost();}return;
  }
  if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();if(!e.repeat)pauseGame();return;}
  if(!keys.has(e.code)||!usable())return;
  if(e.code==='Space' && e.target.closest?.('button'))return;
  e.preventDefault();audio.wake();
  if(!held.has(e.code)&&!e.repeat){
    if(e.code==='Space'||e.code==='KeyK')dashQueued=true;
    if(e.code==='KeyJ'||e.code==='KeyZ')attackQueued=true;
  }
  held.add(e.code);
});
window.addEventListener('keyup',e=>{held.delete(e.code);});
function setAim(e) {
  mouseAim=renderer.pointToWorld(e.clientX,e.clientY);
}
arena.addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch'||e.button!==0||!usable())return;
  e.preventDefault();audio.wake();arena.focus({preventScroll:true});mouseId=e.pointerId;setAim(e);
  attackQueued=true;arena.setPointerCapture(e.pointerId);
});
arena.addEventListener('pointermove',e=>{if(e.pointerId===mouseId)setAim(e);});
function releaseMouse(e){if(e.pointerId===mouseId){mouseId=null;mouseAim=null;}}
arena.addEventListener('pointerup',releaseMouse);arena.addEventListener('pointercancel',releaseMouse);arena.addEventListener('lostpointercapture',releaseMouse);
arena.addEventListener('contextmenu',e=>e.preventDefault());
const stick=byId('stick'),knob=byId('stick-knob');
function updateStick(e){
  const r=stick.getBoundingClientRect(),v=r.width*.37,dx=(e.clientX-r.left-r.width/2)/v,dy=(e.clientY-r.top-r.height/2)/v;
  const len=Math.max(1,Math.hypot(dx,dy));joyX=dx/len;joyY=dy/len;
  knob.style.transform='translate('+joyX*v*.74+'px,'+joyY*v*.74+'px)';
}
stick.addEventListener('pointerdown',e=>{if(!usable()||stickId!==null)return;e.preventDefault();audio.wake();stickId=e.pointerId;stick.setPointerCapture(e.pointerId);stick.classList.add('held');updateStick(e);});
stick.addEventListener('pointermove',e=>{if(e.pointerId===stickId)updateStick(e);});
function releaseStick(e){if(e.pointerId!==stickId)return;stickId=null;joyX=joyY=0;stick.classList.remove('held');knob.style.transform='none';}
for(const type of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(type,releaseStick);
for(const action of ['attack','dash','rewind']){
  const el=byId('touch-'+action);
  el.addEventListener('pointerdown',e=>{
    if(!usable())return;e.preventDefault();audio.wake();el.setPointerCapture(e.pointerId);el.classList.add('pressed');
    if(action==='attack'){attackTouch=true;attackQueued=true;}else if(action==='dash')dashQueued=true;else rewindTouch=true;
  });
  const release=()=>{el.classList.remove('pressed');if(action==='attack')attackTouch=false;if(action==='rewind')rewindTouch=false;};
  for(const type of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(type,release);
}
function readInput(){
  const has=(a,b)=>held.has(a)||held.has(b)?1:0;
  const x=joyX+has('KeyD','ArrowRight')-has('KeyA','ArrowLeft'),y=joyY+has('KeyS','ArrowDown')-has('KeyW','ArrowUp');
  const holding=held.has('KeyR')||rewindTouch;
  let rewind=false;
  if(holding&&!rewindLatched&&!battle.lockRewind){
    rewindHeld++;charge.hidden=false;charge.querySelector('b').style.transform='scaleX('+clamp(rewindHeld/32,0,1)+')';
    if(rewindHeld>=32){rewind=true;rewindLatched=true;charge.hidden=true;}
  }else if(!holding){rewindHeld=0;rewindLatched=false;charge.hidden=true;}
  const input={x,y,attack:!!(held.has('KeyJ')||held.has('KeyZ')||attackTouch||mouseAim||attackQueued),dash:dashQueued,rewind,
    aim:mouseAim?Math.atan2(mouseAim.y-(battle.player.y-6),mouseAim.x-battle.player.x):null};
  attackQueued=false;dashQueued=false;return input;
}
function suspend(){clearInput();if(view==='battle'&&!modal)pauseGame();}
window.addEventListener('blur',suspend);
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();});
window.addEventListener('pagehide',()=>{if(view==='battle'&&run?.phase!=='won')checkpoint();});
function frame(now) {
  const elapsed=Math.min(.12,Math.max(0,(now-prevTime)/1000));prevTime=now;
  if(memoryReplay&&!document.hidden)memoryReplay.update(now);
  if(view==='battle' && !modal && !document.hidden) {
    frameDebt+=elapsed;
    while(frameDebt>=1/HZ && run.phase==='battle'){
      frameDebt-=1/HZ;
      battle.tick(battle.phase==='active'?readInput():{});
      for(const e of battle.events)onBattleEvent(e);
      if(battle.phase==='active')audio.beat(battle.age,run.floor,battle.tapes.length);
    }
    if(run.phase!=='battle')frameDebt=0;
    renderer.draw(battle);updateHUD();
    if(choiceAt && now>=choiceAt)requireResult();
    if(!intro.hidden&&now>=introUntil)intro.hidden=true;
  }else frameDebt=0;
  if(!notice.hidden&&now>=noticeUntil)notice.hidden=true;
  requestAnimationFrame(frame);
}
paintIcons();icon(byId('start').querySelector('canvas'),'play','#30291b');
icon(byId('echo-count').parentElement.querySelector('canvas'),'ghost','#8ae2cc');
soundUI();showTitle();requestAnimationFrame(frame);
