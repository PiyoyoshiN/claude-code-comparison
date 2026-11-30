import { Battle, Tape, newRun, choicesFor, roomsFor, FLOORS, HZ, LEGACY, RELICS, clamp } from './engine.mjs';
import { SCORE_ROOMS, NOTE_TICKS } from './score.mjs';
import { Renderer, icon } from './art.mjs';
import { BelfryAudio } from './audio.mjs';

const byId = id => document.getElementById(id);
const app=byId('app'), arena=byId('arena'), dialog=byId('dialog'), layer=byId('modal-layer');
const renderer=new Renderer(arena);
const saveKey='afterbell.belfry.save.v1';
const freshMeta=()=>({ bank:0,best:0,wins:0,loops:0,marks:{},sound:true,last:null,scoreBest:0,scoreWins:0,scoreFastest:0 });
const number=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)?clamp(n,0,max):0;
const two=n=>String(n).padStart(2,'0');
const clock=ticks=>{const s=Math.floor(ticks/HZ);return two(Math.floor(s/60))+':'+two(s%60);};
function cleanCounts(raw,definitions) {
  const out={};
  for(const [id,def] of Object.entries(definitions))out[id]=number(raw?.[id],def.max??def.costs.length);
  return out;
}
function readSlot(saved,route) {
  const r=saved?.run, score=route==='score';
  const length=score?SCORE_ROOMS.length:FLOORS.length;
  if(!r || !Number.isInteger(r.seed) || !Number.isInteger(r.floor) || r.floor<0 || r.floor>=length || !Array.isArray(saved.tapes))return null;
  if(r.phase!=='battle' && (r.floor===length-1 || r.phase!==(score?'interlude':'choice')))return null;
  const run=newRun(r.seed,cleanCounts(r.marks,LEGACY),route);
  Object.assign(run,{floor:r.floor,phase:r.phase,relics:cleanCounts(r.relics,RELICS)});
  for(const key of ['rewinds','kills','echoKills','ticks','earned'])run[key]=number(r[key]);
  return {run,tapes:saved.tapes};
}
function loadSave() {
  const fallback={meta:freshMeta(),slots:{tower:null,score:null}};
  try {
    const data=JSON.parse(localStorage.getItem(saveKey));
    if(!data || data.version!==1)return fallback;
    const m=data.meta??{}, meta={bank:number(m.bank),best:number(m.best,FLOORS.length),wins:number(m.wins),loops:number(m.loops),
      scoreBest:number(m.scoreBest,SCORE_ROOMS.length),scoreWins:number(m.scoreWins),scoreFastest:number(m.scoreFastest),
      marks:cleanCounts(m.marks,LEGACY),sound:m.sound!==false,last:m.last?{ticks:number(m.last.ticks),rewinds:number(m.last.rewinds),echoKills:number(m.last.echoKills)}:null};
    return {meta,slots:{tower:readSlot(data.slot,'tower'),score:readSlot(data.scoreSlot,'score')}};
  } catch {return fallback;}
}
let {meta,slots}=loadSave();
const audio=new BelfryAudio(meta.sound);
let run=null, battle=null, view='title', modal='', returnFocus=null;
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
    localStorage.setItem(saveKey,JSON.stringify({version:1,meta,slot:slots.tower,scoreSlot:slots.score}));
    saveFailed=false;
  } catch {
    if(!saveFailed){saveFailed=true;toast('保存容量が足りないか、ブラウザの保存機能が無効です。',4200);}
  }
}
function checkpoint() {
  if(run && battle && run.phase!=='won') {
    const tapes=run.phase!=='battle'?[]:battle.phase==='rewind'?[...battle.tapes,battle.tape]:battle.tapes;
    slots[run.route]={run:{...run},tapes:tapes.map(t=>{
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
  byId('title-rail').hidden=false;byId('best-depth').textContent=meta.best?'第'+meta.best+'層':'未踏';
  const slot=slots.tower;
  byId('start-label').textContent=slot?'探索を再開':'探索を始める';
  byId('score-state').textContent=slots.score?'第'+(slots.score.run.floor+1)+'楽章から再開':'全3楽章';
  const note=byId('resume-note');note.hidden=!slot;byId('new-run').hidden=!slot;
  if(slot)note.textContent=slot.run.phase==='choice'?'第'+(slot.run.floor+1)+'層を踏破 ・ 遺物の選択から':
    '第'+(slot.run.floor+1)+'層の入口から ・ 残響 '+slot.tapes.length+' 体';
}
function enterGame() {
  view='battle';app.classList.add('playing');byId('cover').hidden=true;byId('title-rail').hidden=true;
  const score=run.route==='score';
  app.classList.toggle('in-score',score);byId('score-guide').hidden=!score;
  byId('counter-label').textContent=score?'鐘':'残敵';
  if(run.phase==='battle')audio.beginFloor(score?(battle.room.boss?'mirror':'hall'):(run.floor===FLOORS.length-1?'boss':'battle'));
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
  byId('intro-name').textContent=battle.room.name;intro.hidden=true;
  void intro.offsetWidth;intro.hidden=false;introUntil=performance.now()+1950;
  announce(locationName()+'、'+battle.room.name);audio.play('bell');
}
function rememberDepth() {
  const key=run.route==='score'?'scoreBest':'best';
  meta[key]=Math.max(meta[key],run.floor+1);
}
function begin(fresh=false,route='tower') {
  audio.wake();hideDialog();clearInput();
  let tapes=[];const slot=slots[route];
  if(slot && !fresh) {
    run=slot.run;
    try {tapes=slot.tapes.map(raw=>{const t=Tape.decode(raw);encodedTapes.set(t,raw);return t;});}
    catch {tapes=[];saveFailed=true;}
  } else run=newRun(makeSeed(),meta.marks,route);
  battle=new Battle(run,tapes);rememberDepth();
  enterGame();checkpoint();
  if(run.phase!=='battle'){intro.hidden=true;showDialog(run.phase);}
  else {
    floorIntro();
    if(route==='tower' && run.floor===0 && !battle.tapes.length)toast('斬撃を長押しすると、近い敵を自動で狙う。',3400);
  }
}
function chooseRelic(id) {
  if(modal!=='choice'||run.phase!=='choice'||!choicesFor(run).includes(id))return;
  run.relics[id]=(run.relics[id]||0)+1;
  nextRoom();audio.play('pick');toast(RELICS[id].name+' を装備');
}
function nextRoom() {
  run.floor++;run.phase='battle';rememberDepth();
  battle=new Battle(run);clearInput();hideDialog();enterGame();checkpoint();
  floorIntro();
}
function cleared() {
  audio.setMusicPlaying(false);
  const score=run.route==='score', final=run.floor===roomsFor(run).length-1;
  const reward=score?[1,2,4][run.floor]:final?5:run.floor<2?1:2;
  run.earned+=reward;meta.bank+=reward;run.phase=final?'won':score?'interlude':'choice';
  if(final){
    if(score){meta.scoreWins++;meta.scoreFastest=meta.scoreFastest?Math.min(meta.scoreFastest,run.ticks):run.ticks;}
    else {meta.wins++;meta.last={ticks:run.ticks,rewinds:run.rewinds,echoKills:run.echoKills};}
    slots[run.route]=null;persist();
  } else checkpoint();
  clearInput();choiceAt=performance.now()+560;intro.hidden=true;
  if(!score)toast(final?'零時の番鐘を撃破':'フロア踏破　時晶 +'+reward,1100);
  if(final || !score)audio.play(final?'win':'bell');
}
function onBattleEvent(e) {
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
    const msg='残響 '+two(battle.tapes.length)+' が合流';toast(msg);announce(msg);audio.play('joined');
  } else if(e.type==='plate')toast('二つの時盤を自分と残響で同時に踏むと共鳴',2500);
  else if(e.type==='resonance'){toast('時盤共鳴　敵全体に衝撃波',2400);audio.play('pick');}
  else if(e.type==='armor')toast('時鎧が発動　残響の斬撃が鎧を貫く',2500);
  else if(e.type==='note')audio.bellNote(e.index,e.pan);
  else if(e.type==='chord'){
    const msg=battle.room.boss?'鏡の封印が砕けた':'和音成立';
    toast(msg,1800);announce(msg);audio.play('chord');
  }
  else if(e.type==='clear')cleared();
  else audio.play(e.type,e.echo);
}
function timeline() {
  const c=byId('timeline').getContext('2d'), w=c.canvas.width,h=c.canvas.height;
  c.clearRect(0,0,w,h);
  const longest=battle.tapes.reduce((n,t)=>Math.max(n,t.length),battle.age);
  const range=Math.max(10*HZ,Math.ceil(longest/(10*HZ))*10*HZ), x=t=>Math.min(w-2,t/range*(w-4)+2);
  c.fillStyle='#20352c';c.fillRect(1,3,w-2,h-6);
  c.fillStyle='#3e5445';
  const interval=Math.max(5*HZ,Math.ceil(range/(6*HZ))*HZ);
  for(let t=0;t<range;t+=interval)c.fillRect(x(t),3,1,h-6);
  const tracks=battle.tapes.slice(-4);
  tracks.forEach((t,i)=>{
    const y=6+i*5;c.fillStyle='#3b6b5e';c.fillRect(2,y,x(t.length)-2,3);
    c.fillStyle='#83d9c1';c.fillRect(2,y,x(Math.min(battle.age,t.length))-2,2);
    if(battle.chord) {
      const ghost=battle.echoes[battle.tapes.length-tracks.length+i];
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
  const p=battle.player, n=battle.tapes.length, remaining=battle.remaining;
  const chord=battle.chord;
  const upcoming=chord&&!chord.solved?battle.cues[battle.nextCue]:null;
  const seconds=upcoming?Math.ceil((upcoming.start-battle.age)/HZ):null;
  const key=[p.hp,battle.stats.hp,n,remaining,run.floor,chord?.lit.join(),chord?.playerHit,upcoming?.bell,seconds,chord&&battle.age>=battle.lastNoteEnd+NOTE_TICKS].join(':');
  if(force||key!==hudToken) {
    hudToken=key;
    const hearts=byId('hearts');hearts.setAttribute('aria-label','体力 '+p.hp+' / '+battle.stats.hp);
    hearts.innerHTML=Array.from({length:battle.stats.hp},(_,i)=>i<p.hp?'<i></i>':'<i class="empty"></i>').join('');
    byId('foes').textContent=chord?chord.lit.filter(Boolean).length+' / '+chord.lit.length:two(remaining);
    byId('echo-count').textContent=two(n);
    byId('floor-name').textContent=battle.room.name;byId('floor-count').textContent=locationCount();
    if(chord){
      byId('score-task').textContent=chord.solved&&battle.room.boss?'鏡守戦':battle.room.voices;
      byId('score-hint').textContent=scoreHint();
      const cue=byId('score-cue');cue.hidden=!upcoming;
      if(upcoming)cue.textContent='次の残響 '+bellNames[upcoming.bell]+'　'+Math.max(0,seconds)+'秒';
    }
  }
  byId('dash-meter').style.setProperty('--ready',String(1-p.dashCd/battle.stats.dashCd));
  const boss=battle.enemies.find(e=>(e.kind==='boss'||e.kind==='mirror')&&e.alive&&e.mode!=='portal');
  byId('boss-bar').hidden=!boss;
  if(boss){
    byId('boss-bar').querySelector('span').textContent=boss.kind==='mirror'?(chord.solved?'忘刻の鏡守':'忘刻の鏡守 ・ 封印'):boss.hp<=boss.maxHp/2&&!battle.resonance.used?'零刻の番鐘 ・ 時鎧':'零刻の番鐘';
    byId('boss-bar').querySelector('b').style.transform='scaleX('+boss.hp/boss.maxHp+')';
  }
  byId('time').textContent=clock(battle.age);timeline();
}
const badge=(name,ink)=>'<canvas data-icon="'+name+'"'+(ink?' data-ink="'+ink+'"':'')+' aria-hidden="true"></canvas>';
const head=(title,symbol,context='')=>'<div class="dialog-heading"><span class="medal">'+badge(symbol)+'</span><div>'+
  (context?'<small>'+context+'</small>':'')+'<h2 id="dialog-title">'+title+'</h2></div></div>';
const button=(action,label,primary=false)=>'<button class="'+(primary?'primary':'secondary')+'" data-action="'+action+'">'+label+'</button>';
const buttons=(...bs)=>'<div class="dialog-actions">'+bs.join('')+'</div>';
const stats=(items)=>'<div class="stats">'+items.map(([value,label])=>'<div><b>'+value+'</b><span>'+label+'</span></div>').join('')+'</div>';
const closeButton='<button class="close-dialog" data-action="close" aria-label="閉じる">×</button>';
function guideHTML(){
  return head('遊び方','book')+'<p class="lead">敵をすべて倒して鐘楼を登る。倒れたら、そのフロアの入口で時が巻き戻る。</p>'+
    '<div class="ghost-tip">青緑の残響は、過去のあなた。前回と同じ時刻・位置・向きで斬り、敵を引きつける。記録の終点で消え、次の巻き戻しでまた現れる。</div>'+
    '<div class="guide-list"><div><b>移動</b><kbd>WASD</kbd> / 矢印キー / 左スティック</div>'+
    '<div><b>斬撃</b><kbd>J</kbd> / 斬撃ボタンを長押しで自動照準。マウス長押しでその方向を狙う。</div>'+
    '<div><b>回避</b><kbd>SPACE</kbd> / 回避ボタン。短い間、敵の攻撃をすり抜ける。</div>'+
    '<div><b>任意に巻き戻す</b><kbd>R</kbd> / 砂時計ボタンを少し長押し。生きている間も残響を作れる。</div></div>'+
    '<p>二つの時盤を残響と同時に踏むと、衝撃波が敵全体を襲う。各巻き戻しにつき一度だけ発動する。</p>'+
    '<p>斬撃は3撃目が強撃。踏破すると体力が全回復し、遺物をひとつ選べる。残響は記録したフロアで共闘する。</p>'+
    '<h3 class="subheading">外伝「残響の譜」</h3><p>鐘の輪に入って斬撃を続けると音が残る。そのまま巻き戻し、前の鐘を残響に任せて別の鐘を鳴らそう。鐘ごとに一人の奏者が必要。音が消える前に全員の演奏が重なれば成功。音声オフでも、輪の光と画面右上の数で確かめられる。</p>'+
    '<p class="muted-note">Escで一時停止。フロア到達・巻き戻し・遺物選択時に自動保存。再開地点はそのフロアの入口。</p>'+buttons(button('close','戻る',true));
}
function recordHTML(){
  const upgrades=Object.entries(LEGACY).map(([id,def])=>{
    const level=meta.marks[id]||0,price=def.costs[level],full=level>=def.costs.length;
    const value=full?'最大':price+' 時晶';
    return '<button class="upgrade" data-buy="'+id+'" '+(full||meta.bank<price?'disabled':'')+'>'+badge(def.mark)+
      '<span class="copy"><b>'+def.name+'　'+level+' / '+def.costs.length+'</b><span>'+def.desc+'（一段階ごと）</span></span><span class="price">'+value+'</span></button>';
  }).join('');
  return head('記録室','record')+stats([[meta.best?meta.best+'/5':'—','最高到達層'],[meta.wins,'鐘楼踏破'],[meta.loops,'巻き戻し']])+
    '<h3 class="subheading">永久刻印　<span class="balance">所持 '+meta.bank+' 時晶</span></h3>'+
    '<p class="muted-note">フロア踏破で得た時晶で刻印を強化できる。刻印は次に始める新しい探索から有効。</p><div class="upgrades">'+upgrades+'</div>'+
    (meta.last?'<p class="muted-note">直近の踏破　'+clock(meta.last.ticks)+' ／ 巻き戻し '+meta.last.rewinds+' 回 ／ 残響撃破 '+meta.last.echoKills+' 体</p>':'')+
    '<h3 class="subheading">外伝「残響の譜」</h3>'+stats([[meta.scoreBest?meta.scoreBest+'/3':'—','最高到達楽章'],[meta.scoreWins,'完奏'],[meta.scoreFastest?clock(meta.scoreFastest):'—','最速の完奏']])+
    buttons(button('close','戻る',true));
}
function relicHTML(){
  const cards=choicesFor(run).map((id,i)=>{
    const d=RELICS[id];return '<button class="relic-card" data-relic="'+id+'">'+badge(d.mark)+'<b>'+d.name+'</b><span>'+d.desc+'</span><small>選択　'+(i+1)+'</small></button>';
  }).join('');
  return head('遺物をひとつ選ぶ','gem','第'+(run.floor+1)+'層「'+FLOORS[run.floor].name+'」踏破')+
    '<p>次の層では体力が全回復する。選んだ遺物は、今回の探索が終わるまであなたと残響を強化する。</p><div class="relic-grid">'+cards+'</div>';
}
function pauseHTML(){
  const owned=Object.entries(run.relics).filter(([,n])=>n>0);
  return head('一時停止','pause',locationName()+'「'+battle.room.name+'」')+
    stats([[clock(battle.age),'今回の時間'],[battle.tapes.length,'この層の残響'],[run.echoKills,'残響による撃破']])+
    (owned.length?'<div class="perks">'+owned.map(([id,n])=>'<span>'+RELICS[id].name+(n>1?' ×'+n:'')+'</span>').join('')+'</div>':'')+
    '<p class="muted-note">タイトルに戻ると、次はこの部屋の入口から。記録済みの残響は引き継がれる。</p>'+
    buttons(button('close','戦いに戻る',true),button('help','遊び方'),button('home','タイトルへ'));
}
function endHTML(){
  if(run.route==='score')return head('残響の譜、完奏','score','終楽章「忘刻の鏡座」')+
    '<p class="lead">鏡が砕けたあとも、一つ目の鐘だけが鳴っていた。最初にそこへ立ったあなたが、まだ剣を振っている。</p>'+
    stats([[clock(run.ticks),'演奏時間'],[run.rewinds,'巻き戻し'],[run.earned,'獲得した時晶']])+
    buttons(button('home','タイトルへ',true),button('again','もう一度演奏する'));
  return head('鐘楼踏破','bell','最終層「零時の鐘座」')+
    '<p class="lead">零時の鐘が鳴り、止まっていた長針が動き出す。'+(run.rewinds?'あなたが刻んだすべての時間が、ようやくひとつに重なった。':'ただ一度の時間で、あなたは鐘楼を登りきった。')+'</p>'+
    stats([[clock(run.ticks),'探索時間'],[run.rewinds,'巻き戻し'],[run.echoKills,'残響による撃破']])+
    '<div class="ghost-tip">この探索で時晶 '+run.earned+' 個を獲得。記録室で永久刻印を強化できる。</div>'+
    buttons(button('score','外伝「残響の譜」へ',true),button('home','タイトルへ'),button('again','新しい探索'));
}
function interludeHTML(){
  const room=battle.room, next=SCORE_ROOMS[run.floor+1];
  return head(room.voices+'、成立','score',locationName()+'「'+room.name+'」')+
    '<p class="lead">'+room.passage+'</p><div class="ghost-tip">次の楽章「'+next.name+'」<br>'+
    (next.boss?'二つの鐘で封印を解こう。鏡守は、あなたが歩いた道を写し取る。':'今度の鐘は三つ。演奏を二人の残響に預けて、振り子の先の鐘を鳴らそう。')+'</div>'+
    buttons(button('next','次の楽章へ',true),button('home','タイトルへ'));
}
function showDialog(name) {
  audio.setMusicPlaying(false);
  clearInput();frameDebt=0;
  if(!modal)returnFocus=document.activeElement;
  modal=name;dialog.classList.toggle('wide',name==='choice');
  const dismissible=['pause','help','records','replace'].includes(name);
  let content='';
  if(name==='help')content=guideHTML();
  else if(name==='records')content=recordHTML();
  else if(name==='pause')content=pauseHTML();
  else if(name==='choice')content=relicHTML();
  else if(name==='interlude')content=interludeHTML();
  else if(name==='end')content=endHTML();
  else if(name==='replace')content=head('新しい探索','loop')+'<p>今の探索を終え、第1層から新しい配置で始める。集めた時晶と永久刻印は引き継がれる。</p>'+buttons(button('close','戻る'),button('again','新しく始める',true));
  dialog.innerHTML=(dismissible?closeButton:'')+content;
  layer.hidden=false;paintIcons(dialog);dialog.focus({preventScroll:true});
}
function hideDialog() {modal='';layer.hidden=true;dialog.innerHTML='';frameDebt=0;prevTime=performance.now();}
let helpFromPause=false;
function closeDialog() {
  if(!modal || ['choice','interlude','end'].includes(modal))return;
  if(modal==='help' && helpFromPause){helpFromPause=false;showDialog('pause');return;}
  hideDialog();clearInput();
  if(view==='battle'){
    if(usable())audio.setMusicPlaying(true);
    arena.focus({preventScroll:true});
  }
  else if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
}
function requireResult(){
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
  const id=el.dataset.buy;
  if(id&&Object.hasOwn(LEGACY,id)){
    const level=meta.marks[id]||0,price=LEGACY[id].costs[level];
    if(Number.isFinite(price)&&meta.bank>=price){
      meta.bank-=price;meta.marks[id]=level+1;persist();audio.play('pick');showDialog('records');
    }return;
  }
  switch(el.dataset.action){
    case 'close': closeDialog();break;
    case 'help': helpFromPause=true;showDialog('help');break;
    case 'home': if(run?.phase!=='won')checkpoint();showTitle();byId('start').focus();break;
    case 'again': begin(true,run?.route??'tower');break;
    case 'score': begin(false,'score');break;
    case 'next': if(modal==='interlude'&&run.phase==='interlude')nextRoom();break;
  }
});
layer.addEventListener('click',e=>{if(e.target===layer)closeDialog();});
byId('start').addEventListener('click',()=>begin());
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
      const focusable=[...dialog.querySelectorAll('button:not(:disabled)')], index=focusable.indexOf(document.activeElement);
      if(focusable.length && (e.shiftKey?index<=0:index<0||index===focusable.length-1)){
        e.preventDefault();focusable[e.shiftKey?focusable.length-1:0].focus();
      }
    }return;
  }
  if(view==='title'){
    if(e.code==='Enter'&&!e.repeat && !e.target.closest?.('button')){e.preventDefault();begin();}return;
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
  if(holding&&!rewindLatched){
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
