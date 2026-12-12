import {icon} from '../art.mjs';
import {CompanyRenderer,prepareLanternArt} from './lantern-art.mjs';
import {CompanyAudio} from './sound.mjs';
import {prepareCompanySprites} from './sprites.mjs';
import {prepareClockArt} from './clock.mjs';
import {HZ} from '../content/math.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {RELICS} from '../content/relics.mjs';
import {TOWERS,towerById} from '../content/towers.mjs';
import {CompanyBattle} from './battle.mjs';
import {SAVE_KEY,expedition,practice,currentRoom,fieldCompany,lifeStats,lifeLevel,settleRoom,succeedLife,adoptGuardianRole,loot,advanceRoom,readExpedition} from './campaign.mjs';
import {ROLES,availableRoles,GUARDIAN_JOBS,roleArt} from './roles.mjs';

const el=id=>document.getElementById(id);
const field=el('field'),landing=el('landing'),canvas=el('arena'),dialog=el('company-dialog'),panel=el('panel');
const renderer=new CompanyRenderer(canvas),soundKey=SAVE_KEY+'.sound';
const debug=new URLSearchParams(location.search).get('debug')==='1'?await import('./debug.mjs'):null;
let debugSettings=debug?.initialSettings;
let saved=null,sound=true;
try{
  if(!debug)saved=readExpedition(JSON.parse(localStorage.getItem(SAVE_KEY)));
  sound=localStorage.getItem(soundKey)!=='off';
}catch{/* Storage is optional. */}
const audio=new CompanyAudio(sound);
const cover=el('living-cover'),motion=el('cover-motion');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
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
const keys=new Set(),pointerButtons=new Set();
let stickId=null,joyX=0,joyY=0,mouseId=null,mousePoint=null,attackEdge=false,dashEdge=false,skillEdge=false;
const two=n=>String(n).padStart(2,'0');
const mark=(name,color)=>'<canvas data-icon="'+name+'" data-ink="'+color+'" aria-hidden="true"></canvas>';
const btn=(action,label,kind='glass-action')=>'<button class="'+kind+'" data-action="'+action+'">'+label+'</button>';
const paint=(root=document)=>root.querySelectorAll('canvas[data-icon]').forEach(c=>icon(c,c.dataset.icon,c.dataset.ink));
const heading=(kicker,title)=>'<p class="dialog-kicker">'+kicker+'</p><h2 id="dialog-heading">'+title+'</h2>';
const copy=text=>'<p class="panel-copy">'+text+'</p>';
const actions=html=>'<div class="panel-actions">'+html+'</div>';
const roleName=build=>ROLES[build.role].name;
const portrait=id=>'<img class="portrait" src="'+roleArt(id)+'" alt="" decoding="async">';
const lifeName=n=>n===1?'初代':'第'+n+'代';
const active=()=>battle&&run.phase==='battle'&&!dialog.open&&!field.hidden;
function writeCheckpoint(){
  if(trial||debug)return;
  saved=readExpedition({version:1,run});
  try{localStorage.setItem(SAVE_KEY,JSON.stringify({version:1,run:saved}));el('storage-note').hidden=true;}
  catch{el('storage-note').hidden=false;}
}
function syncSound(){
  const label=sound?'音声をオフにする':'音声をオンにする';
  el('sound').title=label;el('sound').setAttribute('aria-label',label);el('sound').setAttribute('aria-pressed',String(sound));
  icon(el('sound').querySelector('canvas'),sound?'sound':'mute','#d7deca');
}
function sceneCue(){
  const r=currentRoom(run);
  return r.rest?'post':r.guardian?(r.tower==='heart'?'lord':r.tower==='tower'?'boss':'warden'):towerById[r.tower].cue;
}
function prepareAudio(){
  const room=currentRoom(run);
  const cues=['answer','footsteps',run.role,...battle.echoes.map(g=>g.build.role)];
  if(run.role!=='blade')audio.combat.prepare(['attack-'+run.role]);
  if(room.guardian){
    cues.push('tell-'+room.tower);
    audio.combat.prepare(['phase-'+room.tower]);
  }
  if(battle.echoes.length)audio.combat.prepare(['ally-down','ally-return']);
  if(cues.includes('ward'))audio.combat.prepare(['ward-hit']);
  audio.prepare(cues);
}
function resetInput(){
  keys.clear();pointerButtons.clear();joyX=0;joyY=0;stickId=null;mouseId=null;mousePoint=null;
  attackEdge=false;dashEdge=false;skillEdge=false;el('stick').firstElementChild.style.transform='';
  for(const b of document.querySelectorAll('.touch-buttons .held'))b.classList.remove('held');
}
function dismiss(){
  if(dialog.open)dialog.close();
  screen='';resetInput();previous=performance.now();debt=0;
}
function show(name,html){
  screen=name;resetInput();audio.setMusicPlaying(false);cover.pause();
  panel.innerHTML=html;paint(panel);
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;panel.querySelector('button')?.focus({preventScroll:true});
}
function tell(message,duration=2250){
  el('signal').textContent=message;el('signal').hidden=false;signalUntil=performance.now()+duration;
}
function home(){
  dismiss();run=null;battle=null;trial=false;field.hidden=true;landing.hidden=false;
  document.body.classList.remove('in-field');audio.beginFloor(null);
  if(debug){openDebug();return;}
  autoCover();
  const resume=saved&&saved.phase!=='won';
  el('depart').innerHTML=(resume?'遠征を再開する':saved?'もう一度遠征する':'遠征を始める')+' <b aria-hidden="true">→</b>';
  el('saved-note').hidden=!saved;
  if(saved)el('saved-note').textContent=(saved.phase==='won'?'前回の遠征　全30室踏破':'中断記録　'+currentRoom(saved).name)+
    ' ・ 出撃残響 '+fieldCompany(saved).length+'人 ・ 解放職 '+availableRoles(saved.mastery).length+'/8';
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
function statLine(s){
  return '体力 '+s.hp+'　攻撃 '+s.power+'　射程 '+Math.round(s.reach)+'　攻撃間隔 '+(s.cooldown/HZ).toFixed(2)+'秒';
}
function equipment(build){
  const list=Object.entries(build.relics).map(([id,n])=>RELICS[id].name+(n>1?' ×'+n:''));
  if(build.vigor)list.push('生命力 +'+build.vigor);
  return list.length?list.join('・'):'初期装備';
}
function roleChoices(mastery){
  return '<div class="choices">'+availableRoles(mastery).map(id=>{
    const r=ROLES[id];
    const s=lifeStats({role:id,relics:{},vigor:0});
    return '<button class="choice-btn role-choice" data-role="'+id+'" style="--ink:'+r.color+'">'+portrait(id)+
      '<span><strong>'+r.name+'<b>体力 '+s.hp+'　攻撃 '+s.power+'</b></strong><small>'+r.tactic+'</small><small>'+r.skill+'　'+r.ability+'</small></span></button>';
  }).join('')+'</div>';
}
function buildCard(build,label){
  const role=ROLES[build.role],s=build.stats||lifeStats(build);
  return '<div class="roster-row" style="--ink:'+role.color+'">'+portrait(build.role)+'<div><strong>'+label+'　'+role.name+
    ' <b>Lv.'+lifeLevel(build)+'</b></strong><small>'+statLine(s)+'</small><em>'+equipment(build)+'</em></div></div>';
}
function chooseFirst(){
  show('start',heading('遠征の支度','最初の武器を選ぶ')+copy('最初はひとり。倒れた命は残響になり、各職で最も育った一人が一緒に戦います。')+roleChoices(saved?.mastery||0)+actions(btn('home','タイトルへ','plain-action')));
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
  return '<div class="unlock-banner" style="--ink:'+r.color+';--guardian-art:url('+roleArt('guardian-'+room.tower)+')">'+portrait(job.role)+'<div><small>'+job.boss+'の継承職</small>'+
    '<strong>'+r.name+'</strong><p>'+r.skill+'　'+r.ability+'</p>'+
    (run.phase==='won'?'<em>次の遠征から選べます</em>':run.role===job.role?'<em>装備中</em>':
      btn('adopt','今の装備で転職する','glass-action'))+'</div></div>';
}
function showResult(){
  if(debug){
    show('debug-end',heading('戦闘テスト',battle.phase==='clear'?'部屋をクリア':'戦闘終了')+
      copy(currentRoom(run).name+'　／　'+roleName(run)+'　／　残響 '+run.company.length+'人')+
      actions(btn('debug-retry','同じ条件で再戦','gold-action')+btn('debug-settings','検証設定へ')+
        '<a class="plain-action" href="./inheritance.html">通常版へ</a>'));
    return;
  }
  if(trial){
    const clear=battle.phase==='clear';
    show('trial-end',heading('共闘の試遊',clear?'三人で戦場を抜けた':'試遊を終えた')+
      copy('この一戦で残響が倒した敵は '+run.echoKills+'体。遠征では、一人ひとりが自分の育てた仲間になります。')+
      actions(btn('depart',saved&&saved.phase!=='won'?'自分の遠征を再開':'自分の遠征を始める','gold-action')+btn('trial','同じ職で再試遊')+btn('codex','職業図鑑')+btn('home','タイトルへ','plain-action')));
    return;
  }
  if(run.phase==='inherit'){
    const last=run.company.at(-1),representative=fieldCompany(run).find(g=>g.role===last.role);
    const joined=representative===last;
    const note=joined?'この装備と能力で一緒に戦います。':lifeName(run.company.indexOf(representative)+1)+'の'+roleName(last)+'（Lv.'+lifeLevel(representative)+'）が引き続き出撃します。';
    show('inherit',heading('第'+run.company.length+'の生涯　／　'+currentRoom(run).name,roleName(last)+(joined?'が仲間になった':'の生涯を記録した'))+
      buildCard(last,lifeName(run.company.length))+copy(note+' 次の自分の職を選んでください。')+
      roleChoices(run.mastery)+actions(btn('home','ここで中断','plain-action')));
  }else if(run.phase==='reward'){
    const room=currentRoom(run),options=loot(run);
    const choices=options.map(id=>{
      const item=RELICS[id];
      return '<button class="choice-btn" data-item="'+id+'">'+mark(item.mark,'#eacb89')+
        '<span><strong>'+item.name+'</strong><small>'+item.desc+'</small></span></button>';
    }).join('')||btn('rest','次の部屋へ','gold-action');
    show('reward',heading(two(run.position+1)+' / 30　'+room.name,room.rest?'休息の鐘が鳴った':room.guardian?'番人を越えた':'区画を踏破した')+
      (room.guardian?unlockBanner(run):'')+
      copy('今の'+roleName(run)+'が持つ遺物を一つ選んで、'+ROOMS[run.position+1].name+'へ。')+
      (run.bonus?'<p class="inherit-note">無倒で3室踏破　この命の最大体力 +1</p>':'')+
      '<div class="choices">'+choices+'</div>'+actions(btn('home','ここで中断','plain-action')));
  }else if(run.phase==='won'){
    show('won','<div class="return-scene">'+heading('全5地域・30室 踏破','最後の鐘を鳴らした')+'</div>'+
      copy('鐘楼を抜けたのは、'+lifeName(run.company.length+1)+'の'+roleName(run)+'。'+
        (run.company.length?'帰還した残響は '+run.company.length+'人。仲間の手で '+run.echoKills+'体を倒しました。':'一度も倒れず、ひとりで帰還しました。'))+
      unlockBanner(run)+buildCard(run,'最後の鐘守')+actions(btn('roster','歴代の仲間を見る','gold-action')+btn('home','タイトルへ')));
  }
}
function renderHud(){
  const p=battle.player,s=battle.stats,role=ROLES[p.role];
  el('hp').textContent=p.hp+' / '+s.hp;document.querySelector('.hp-meter i').style.transform='scaleX('+p.hp/s.hp+')';
  el('foes').textContent=two(battle.remaining);
  const alive=battle.echoes.filter(g=>g.pose).length,recall=battle.recall;
  el('allies').textContent=alive+' / '+battle.echoes.length+'人';
  const lamp=el('lantern-status');
  lamp.hidden=alive===battle.echoes.length||recall.used;
  if(!lamp.hidden){
    const text=recall.target?roleName(recall.target.build)+'を呼び戻し中':'魂灯の輪へ';
    if(lamp.textContent!==text)lamp.textContent=text;
  }
  el('skill-time').textContent=p.skillCd?Math.ceil(p.skillCd/HZ)+'秒':'使用可';
  el('touch-skill').textContent=p.skillCd?Math.ceil(p.skillCd/HZ)+'秒':role.skill;
  const chief=battle.enemies.find(e=>e.major&&e.alive);
  el('boss').hidden=!chief;
  if(chief){
    el('boss').classList.toggle('appearing',battle.age<145);
    el('boss-name').textContent=chief.name;el('boss').querySelector('i').style.transform='scaleX('+chief.hp/chief.maxHp+')';
  }
}
function enter(message,joinedBuild){
  dismiss();landing.hidden=true;field.hidden=false;document.body.classList.add('in-field');
  cover.pause();prepareCompanySprites();
  battle=new CompanyBattle(run);
  if(debug)debug.prepareBattle(battle,debugSettings);
  if(battle.echoes.length)prepareLanternArt();
  const joined=battle.echoes.find(g=>g.build===joinedBuild);
  if(joined)battle.markReturn(joined.actor);
  const room=currentRoom(run),role=ROLES[run.role];
  if(room.guardian||run.role==='weaver'||battle.echoes.some(g=>g.build.role==='weaver'))prepareClockArt();
  if(room.guardian)el('boss-face').src=roleArt('guardian-'+room.tower);
  el('region').textContent=(debug?'戦闘テスト':trial?'共闘の試遊':towerById[room.tower].name)+'　／　'+two(run.position+1)+' OF 30';
  el('room-name').textContent=room.name;el('skill-name').textContent=role.skill;
  el('player-name').textContent=lifeName(trial?1:run.company.length+1)+' '+role.name;
  el('signal').hidden=true;renderer.resize();renderer.draw(battle);renderHud();
  if(run.phase!=='battle'){showResult();return;}
  audio.wake();audio.beginFloor(sceneCue(),room);prepareAudio();
  canvas.focus({preventScroll:true});
  tell(message||(room.rest?'休息の鐘で、一行の体力が戻る。':room.guardian?'番人が待ち受けている。':room.name));
}
function depart(){
  if(debug){openDebug();return;}
  trial=false;
  if(saved&&saved.phase!=='won'){run=readExpedition({version:1,run:saved});enter();return;}
  chooseFirst();
}
function startTrial(role='blade'){
  trial=true;run=practice(role);enter(ROLES[role].name+'を操作。Eで'+ROLES[role].skill+'。');
}
function roster(){
  const fielded=new Set(fieldCompany(run));
  const rows=run.company.map((g,i)=>buildCard(g,lifeName(i+1)+'・'+(fielded.has(g)?'出撃':'記録'))).reverse().join('');
  show('roster',heading('隊員手帳','歴代の仲間　'+run.company.length+'人')+
    copy('出撃残響 '+fielded.size+'人。各職の最高レベルが出撃し、同レベルなら新しい世代が引き継ぎます。')+
    '<div class="roster-list">'+buildCard(run,'操作中')+rows+'</div>'+
    (!rows?copy('最初に倒れたとき、この手帳に一人目が加わります。'):'')+
    actions(btn('back',run.phase==='won'?'帰還の記録へ':'戦場へ戻る','gold-action')));
}
function help(){
  show('help',heading('操作と継承','遊び方')+copy('5地域30室。敵を倒して遺物を選び、最後の部屋の番人を目指します。')+
    '<dl class="help-grid"><dt>移動</dt><dd>WASD・矢印キー ／ 左スティック</dd><dt>攻撃</dt><dd>J・Z長押しで自動照準。左クリック長押しで狙い撃ち。</dd>'+
    '<dt>回避</dt><dd>Space・K。残響を横切ると交差斬り。</dd><dt>固有技</dt><dd>E・X。画面右下のボタンでも発動。</dd>'+
    '<dt>一時停止</dt><dd>Esc・P ／ Ⅱ</dd></dl>'+
    copy('倒れると、その命の武器・遺物・能力が残響に引き継がれます。各職は最高レベルの一人が出撃し、同レベルなら新しい世代が引き継ぎます。')+
    copy('仲間が倒れたら、魂灯の輪の中で1秒間戦線を守ると、体力半分で復帰します。呼び戻せるのは一室につき一人。離脱中の仲間も、次の部屋には全員そろいます。')+
    copy('5人の番人はそれぞれ固有の職を解放します。解放した職は次の遠征にも引き継がれます。')+
    copy('同じ命で無倒の部屋を3つ抜けるごとに最大体力が1増えます（最大+3）。部屋の入口、死亡時、遺物選択時に自動保存します。')+actions(btn('back','戻る','gold-action')));
}
function pause(){
  if(!active())return;
  if(debug){
    show('pause',heading('戦闘テスト','一時停止')+actions(btn('back','戦闘に戻る','gold-action')+
      btn('debug-retry','同じ条件で再戦')+btn('debug-settings','検証設定へ')));
    return;
  }
  show('pause',heading(trial?'試遊中':currentRoom(run).name,'一時停止')+
    copy(trial?'この一戦はいつでもやり直せます。':'中断すると、次はこの部屋の入口から再開します。')+
    actions(btn('back','戦闘に戻る','gold-action')+btn('roster','隊員手帳')+btn('home','タイトルへ')));
}
function back(){
  if(screen==='debug')audio.combat.stop();
  if(debug&&battle&&battle.phase!=='active'){showResult();return;}
  if(run?.phase==='won'){showResult();return;}
  if(!battle||field.hidden){home();return;}
  dismiss();audio.setMusicPlaying(true);canvas.focus({preventScroll:true});
}
function onEvent(e){
  if(e.type==='clear'||e.type==='fallen'){
    if(!trial&&settleRoom(battle))writeCheckpoint();
    if(e.type==='fallen'&&!trial&&fieldCompany(run).includes(run.company.at(-1)))audio.cue('answer','rewind');
    else audio.play(e.type==='clear'?'bell':'rewind');
    showResult();return;
  }
  if(e.type==='skill'){
    if(!e.echo||(e.role!=='blade'&&performance.now()>=signalUntil))tell((e.echo?ROLES[e.role].name+'の':'')+ROLES[e.role].skill,1050);
    audio.cue(e.role,e.role==='chime'?'heal':e.role==='ward'?'joined':'crosscut',!!e.echo);return;
  }
  if(e.type==='guardianTell'){audio.cue('tell-'+e.tower,'bell');return;}
  if(e.type==='allyDown'){
    audio.play('ally-down');
    tell(ROLES[e.role].name+'が離脱。'+(battle.recall.used?'次の入室で復帰。':'魂灯の輪に1秒とどまると復帰。'));return;
  }
  if(e.type==='allyReturn'){
    tell(ROLES[e.role].name+'が戦列に復帰');
    if(!audio.combat.play('ally-return'))audio.cue('answer','joined');
    return;
  }
  if(e.type==='enrage'){
    tell('番人の攻撃が変わった');
    if(!audio.combat.phase())audio.play('bell');
    return;
  }
  if(e.type==='crosscut')tell('交差斬り',900);
  audio.playEvent(e);
}
function input(){
  const held=(...codes)=>codes.some(k=>keys.has(k));
  const command={x:joyX+Number(held('KeyD','ArrowRight'))-Number(held('KeyA','ArrowLeft')),
    y:joyY+Number(held('KeyS','ArrowDown'))-Number(held('KeyW','ArrowUp')),
    attack:attackEdge||held('KeyJ','KeyZ')||pointerButtons.has('attack')||mouseId!==null,dash:dashEdge,skill:skillEdge};
  if(mousePoint)command.aim=Math.atan2(mousePoint.y-battle.player.y,mousePoint.x-battle.player.x);
  attackEdge=false;dashEdge=false;skillEdge=false;return command;
}
function frame(time){
  if(active()){
    debt+=Math.min(100,Math.max(0,time-previous));
    while(debt>=1000/HZ&&active()){
      debt-=1000/HZ;battle.tick(input());
      for(const event of battle.events)onEvent(event);
      audio.beat(battle.age,run.floor,battle.echoes.length);
      if(battle.age%5===0||battle.phase!=='active')renderHud();
    }
    renderer.draw(battle);
  }else debt=0;
  previous=time;if(time>signalUntil)el('signal').hidden=true;
  requestAnimationFrame(frame);
}
panel.addEventListener('click',event=>{
  const target=event.target.closest('button');if(!target)return;
  audio.wake();const {role,item,action,preview}=target.dataset;
  if(debug&&action==='debug-settings'){openDebug();return;}
  if(debug&&action==='debug-retry'){startDebug(debugSettings);return;}
  if(screen==='codex'&&preview&&Object.hasOwn(ROLES,preview)){startTrial(preview);return;}
  if(role&&Object.hasOwn(ROLES,role)){
    if(screen==='start'){
      run=expedition(crypto.getRandomValues(new Uint32Array(1))[0],role,saved?.mastery||0);trial=false;
    }else if(screen!=='inherit'||!succeedLife(run,role))return;
    writeCheckpoint();enter(run.company.length?'残響 '+fieldCompany(run).length+'人と再出発':'J長押しで攻撃。Eで'+ROLES[role].skill+'。',run.company.at(-1));
    if(run.company.length)audio.cue('footsteps','joined');else audio.play('bell');return;
  }
  if(action==='adopt'&&adoptGuardianRole(run)){writeCheckpoint();showResult();audio.play('pick');return;}
  if(screen==='reward'&&(item||action==='rest')){
    if(advanceRoom(run,item||'rest')){writeCheckpoint();enter();audio.play('pick');}return;
  }
  if(action==='home')home();
  if(action==='back')back();
  if(action==='depart')depart();
  if(action==='trial')startTrial(trial&&run?run.role:'blade');
  if(action==='codex')codex();
  if(action==='roster')roster();
});
dialog.addEventListener('cancel',event=>{
  if(screen==='debug'){event.preventDefault();if(battle)back();return;}
  event.preventDefault();if(['help','pause','roster'].includes(screen))back();else if(['start','codex'].includes(screen))home();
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
document.addEventListener('visibilitychange',()=>{if(document.hidden){cover.pause();resetInput();pause();}else autoCover();});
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
  const b=el('touch-'+kind);
  b.onpointerdown=e=>{
    if(!active())return;e.preventDefault();b.setPointerCapture(e.pointerId);b.classList.add('held');pointerButtons.add(kind);
    if(kind==='attack')attackEdge=true;if(kind==='dash')dashEdge=true;if(kind==='skill')skillEdge=true;
  };
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>{pointerButtons.delete(kind);b.classList.remove('held');};
}
el('route').innerHTML=TOWERS.map((t,i)=>'<div class="route-stop">'+mark(t.mark,t.accent)+'<div><small>'+
  ['01–05','06–11','12–17','18–23','24–30'][i]+'</small><strong>'+t.short+'</strong></div></div>').join('');
paint();syncSound();home();requestAnimationFrame(frame);
