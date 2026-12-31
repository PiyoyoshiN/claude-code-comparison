import test from 'node:test';
import assert from 'node:assert/strict';
import {guidePages,specimenPage} from '../ui/field-guide.mjs';
import {GUARDIAN_JOBS} from '../company/roles.mjs';
import {lockedPortrait} from '../company/unlocks.mjs';
import {guideNotes,knownFoes,mergeSightings,species} from '../company/bestiary.mjs';
import {gearList,checkpointStatus,mapDetails,report} from '../company/journal.mjs';
import {expedition,gearIds,recordLife} from '../company/campaign.mjs';
import {gear,legacyGear} from '../company/gear.mjs';
import {memberText,profile} from '../company/party.mjs';
import {hearts,controlRate,prepareHud} from '../company/hud.mjs';

test('health keeps a slot for every heart, including fractional health and empty slots',()=>{
  const values=(hp,max)=>[...hearts(hp,max).matchAll(/--life:(\d+)%/g)].map(m=>Number(m[1]));
  assert.deepEqual(values(1.5,4),[100,50,0,0]);
  assert.deepEqual(values(0,3),[0,0,0]);
  assert.deepEqual(values(3,2),[100,100]);
});

test('the party journal orders relics by rarity without retired family bonuses',()=>{
  const list=gearList({heart:1,edge:2,hasteR:1,reach:1},gear,false,true);
  assert.equal(list.match(/class="gear-entry"/g).length,gearIds.length);
  assert.equal(list.match(/装備中/g).length,4);
  assert.deepEqual([...list.matchAll(/data-book-tier="([^"]+)"/g)].map(x=>x[1]),['N','R','SR','SSR','UR','UR+']);
  assert.doesNotMatch(list,/<h3>刃|<h3>鐘/);
  assert.doesNotMatch(list,/揃い|3種で発動/);
});

test('the book reports the equipped copies of each rarity and the party profile keeps the combined effect',()=>{
  const run=expedition(20,'blade',5);
  run.relics={hasteR:2,hasteSR:1};
  const page=gearList(run.relics);
  assert.match(page,/装備中 ＋30%　2枚/);
  assert.match(page,/装備中 ＋30%　1枚/);
  assert.doesNotMatch(page,/装備中 ＋60%|3枚/);
  assert.match(profile(run,0),/攻撃速度＋60%/);
});

test('the home ability book opens the same filtered catalogue as the journal for both save formats',()=>{
  for(const book of [gear,legacyGear]){
    const owned={edge:1,reach:1};
    const journal=gearList(owned,book);
    const home=gearList(owned,book,true);
    assert.doesNotMatch(home,/<details|<summary/);
    const content=journal.split('</summary>')[1].split('</details>')[0];
    assert.equal(home,'<div class="gear-list">'+content+'</div>');
    assert.match(home,/data-filter="所持"/);
    assert.match(home,/data-equipped="true"/);
  }
});

test('the journal counts the completed room before choosing its reward and keeps the final room visible',()=>{
  const run=expedition(321);
  assert.match(report(null),/0 \/ 30/);
  run.position=4;run.phase='reward';
  assert.match(report(run),/5 \/ 30/);
  assert.match(mapDetails(run,0),/遺物を選択/);
  run.position=29;run.phase='won';run.mastery=5;
  assert.match(report(run),/30 \/ 30/);
  assert.match(report(run),/8 \/ 8/);
  assert.doesNotMatch(mapDetails(run,4),/aria-current/);
});

test('the journal opens the region of the saved restart, including a chosen earlier entrance after room 30',()=>{
  assert.match(report(null),/data-area="0"/);
  const run=expedition(678,'blade',4,29);
  run.phase='inherit';
  assert.equal(checkpointStatus(run),'次の職を選択');
  for(const [index,start] of [0,5,11,17,23].entries()){
    run.retryAt=start;
    assert.ok(report(run).includes('data-area="'+index+'"'));
    const current=mapDetails(run,index).match(/<li aria-current="step"><b>([0-9]+)<\/b>/);
    assert.equal(Number(current[1]),start+1);
    assert.equal(run.position,29);
  }
});

test('room control only reaches 100 percent once the last enemy falls',()=>{
  assert.equal(controlRate(0,0),0);
  assert.equal(controlRate(7,7),0);
  assert.equal(controlRate(7,4),42);
  assert.equal(controlRate(7,0),100);
});

test('each party member has their own ranked inventory and export with detailed stats',()=>{
  const run=expedition(61);
  run.company.push(recordLife({...run,relics:{hasteR:2,crit:2,vessel:1}}));
  run.role='ward';run.relics={bank:1};
  const html=profile(run,0),full=memberText(run,0);
  assert.ok(html.indexOf('data-tier="UR"')<html.indexOf('data-tier="R"'));
  assert.ok(html.indexOf('data-tier="R"')<html.indexOf('data-tier="N"'));
  assert.doesNotMatch(html,/時の貯金箱/);
  assert.match(full,/初代 剣士/);assert.match(full,/射程 .*攻撃間隔/);
  assert.match(full,/刻の器/);assert.match(full,/×2/);
  assert.match(memberText(run,1),/第2代 盾衛/);
  assert.doesNotMatch(memberText(run,1),/刻の器/);
});

test('double hides and disables the skill button only for its active bearer',()=>{
  const nodes=new Map(),prior=globalThis.document;
  globalThis.document={getElementById(id){
    if(!nodes.has(id)){
      const node={classList:{remove(){},toggle(){}},dataset:{}};
      node.parentElement=node;nodes.set(id,node);
    }
    return nodes.get(id);
  }};
  try{
    for(const double of [1,0]){
      prepareHud({run:{relics:{double}},player:{role:'blade'},room:{},enemies:[],echoes:[]});
      const skill=nodes.get('touch-skill');
      assert.equal(skill.hidden,!!double);assert.equal(skill.disabled,!!double);
    }
  }finally{
    if(prior===undefined)delete globalThis.document;
    else globalThis.document=prior;
  }
});

test('each locked job has a distinct anonymous silhouette at portrait resolution',()=>{
  const shapes=new Set();
  for(const {role} of GUARDIAN_JOBS){
    const card=lockedPortrait(role);
    assert.match(card,/class="portrait unknown-role" alt=""/);
    const svg=decodeURIComponent(card.match(/data:image\/svg\+xml,([^"]+)/)[1]);
    assert.match(svg,/viewBox="0 0 320 359"/);
    assert.match(svg,/<path d="M/);
    assert.doesNotMatch(svg,/undefined|<image|\.webp/);
    shapes.add(svg);
  }
  assert.equal(shapes.size,GUARDIAN_JOBS.length);
});

test('the bestiary starts with nineteen non-interactive silhouettes and no details',()=>{
  const notes=guideNotes(),grid=guidePages(notes);
  assert.equal(new Set(species).size,19);
  assert.equal((grid.match(/ disabled/g)||[]).length,19);
  assert.equal((grid.match(/foe-art silhouette/g)||[]).length,19);
  assert.doesNotMatch(grid,/出現地域|攻撃|メモ|第二形態|金鈴鳥|錆虫|残刻の主/);
  for(const note of Object.values(notes)){
    assert.equal(specimenPage(note),'');
    for(const key of ['name','attacks','tell','memo','second','regions'])assert.equal(note[key],undefined);
  }
});

test('meeting reveals habitats and tells, but guardian notes and forms require their own victory',()=>{
  const seen=new Set(species);
  for(let mastery=0;mastery<=5;mastery++){
    const notes=guideNotes(mastery,seen);
    assert.equal(notes.goldwing.regions.length,5);
    assert.equal(notes.guard.regions.length,5);
    assert.deepEqual(notes.memory.regions.map(t=>t.id),['sky']);
    assert.equal(Object.values(notes).filter(n=>n.guardian).length,5);
    for(const note of Object.values(notes)){
      const page=specimenPage(note);
      assert.match(page,/出現地域/);assert.match(page,/予兆/);
      assert.doesNotMatch(page,/対処|undefined|？？？/);
      if(!note.guardian){assert.doesNotMatch(page,/メモ/);continue;}
      const i=GUARDIAN_JOBS.findIndex(j=>j.boss===note.name);
      assert.ok(i>=0);
      assert.deepEqual(note.regions.map(t=>t.id),[GUARDIAN_JOBS[i].tower]);
      assert.equal(!!note.memo,i<mastery);
      assert.equal(page.includes('撃破で解放'),i>=mastery);
      assert.equal(page.includes('<summary>メモ'),i<mastery);
      assert.equal(page.includes('data-guide-form'),note.kind==='lord'&&mastery===5);
    }
    assert.equal(!!notes.lord.second,mastery===5);
  }
});

test('legacy encounters only infer known progress, preserve rare sightings and reject foreign ids',()=>{
  const run=expedition(11,'blade',0,4);
  const old=knownFoes(run);
  assert.ok(old.has('mite')&&!old.has('boss')&&!old.has('goldwing'));
  run.phase='reward';run.mastery=1;
  assert.ok(knownFoes(run).has('boss'));
  assert.ok(knownFoes(run,['bird']).has('goldwing'));
  assert.deepEqual([...knownFoes(run,[],['mite','mite','bogus'])],['mite','boss']);
  assert.deepEqual([...mergeSightings(new Set(['guard']),['goldwing','guard','unknown'])],['guard','goldwing']);
  assert.equal(knownFoes(expedition(12,'blade',5),['bird']).size,19);
});

test('hard relics have no placeholder before the clear and open in their own filter afterwards',()=>{
  for(const book of [gear,legacyGear])for(const standalone of [false,true]){
    const locked=gearList({},book,standalone,false),open=gearList({bounty:1},book,standalone,true);
    assert.doesNotMatch(locked,/UR[+＋]|無慈悲の刃|満ちる月|ruthless|bounty|locked-relic/);
    assert.equal((locked.match(/class="gear-entry"/g)||[]).length,Object.keys(book).length-2);
    assert.match(open,/data-filter="UR[+]"/);
    assert.match(open,/data-book-tier="UR[+]" hidden/);
    assert.match(open,/無慈悲の刃/);assert.match(open,/満ちる月/);
    assert.match(open,/data-tier="UR[+]" data-equipped="true" hidden/);
  }
});
