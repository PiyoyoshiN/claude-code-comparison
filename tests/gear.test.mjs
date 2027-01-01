import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {relicIcon,relicArt} from '../ui/relics.mjs';
import {HZ,random,shuffled} from '../content/math.mjs';
import {RELICS} from '../content/relics.mjs';
import {gear,gearIds,starIds,regularIds,originalIds,drawGear,label,weights,oddsFor,series,legacyGear} from '../company/gear.mjs';
import {rewardCard,gearList} from '../company/journal.mjs';
import {expedition,recordLife,lifeStats,loot,advanceRoom,bonusLoot,readExpedition,settleRoom} from '../company/campaign.mjs';
import {CompanyBattle} from '../company/battle.mjs';
import {createRun,settingsFor,formMarkup} from '../company/debug.mjs';
import {ROLES} from '../company/roles.mjs';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
const restore=run=>readExpedition(JSON.parse(JSON.stringify({version:1,run})));
function fight(relics={},allies=[]){
  const r=expedition(42);
  r.relics=relics;r.hp=lifeStats(r).hp;
  r.company=allies.map((items,i)=>recordLife({...r,role:['ward','archer'][i],relics:items}));
  const b=new CompanyBattle(r);
  b.plan.props=[];
  Object.assign(b.player,{x:210,y:150,inv:0});
  for(const {actor} of b.echoes)Object.assign(actor,{x:210,y:150,inv:0});
  const e=Object.assign(b.enemies[0],{x:222,y:150,mode:'recover',timer:500,hp:500,maxHp:500,at:0});
  b.enemies=[e];return b;
}
const hit=(b,p=b.player,e=b.enemies[0],kind='normal')=>b.strike(e,10,p!==b.player,0,false,p.role,{actor:p,kind});
const step=(b,ticks)=>{for(let i=0;i<ticks;i++)b.perks.step();};

test('84 regular cards and 8 stars, named cards start at SR and stat cards use just their effect',()=>{
  assert.equal(Object.keys(RELICS).length,32);
  assert.equal(gearIds.length,92);assert.equal(regularIds.length,84);assert.equal(starIds.length,8);
  assert.deepEqual(Object.keys(weights).map(t=>regularIds.filter(id=>gear[id].tier===t).length),[14,26,30,7,5,2]);
  assert.equal(gearIds.filter(id=>!gear[id].name).length,48);
  assert.deepEqual(originalIds.filter(id=>gear[id]?.name),['split']);
  const list=gearList({},gear,true,true);
  for(const id of gearIds){
    const g=gear[id],card=rewardCard({},id,[]);
    assert.ok(relicArt.includes(g.icon));assert.ok(g.desc);
    assert.equal(!!g.name,!g.series&&!['N','R'].includes(g.tier));
    assert.equal(card.split(g.desc).length,2);
    assert.ok(list.includes(g.series?series[g.series].title:label(id)));
    if(!g.name&&RELICS[id])assert.ok(!list.includes(RELICS[id].name));
  }
});

test('each relic family has its own illustration across rewards, journal and test loadouts',()=>{
  const png=readFileSync(new URL('../assets/company/relics.png',import.meta.url));
  assert.equal(png.readUInt32BE(16),4*64);
  assert.equal(png.readUInt32BE(20),19*64);
  assert.equal(relicArt.length,76);
  assert.equal(new Set(relicArt).size,76);
  const journal=gearList({},gear,true,true),debug=formMarkup(false);
  for(const id of gearIds){
    const key=gear[id].series??id;
    assert.equal(gear[id].icon,key);
    const illustration=relicIcon(key,gear[id].tier);
    assert.ok(rewardCard({},id,[]).includes(illustration));
    assert.ok(journal.includes(illustration));
  }
  for(const [slot,key] of relicArt.entries()){
    const icon=relicIcon(key);
    assert.ok(icon.includes('--col:'+slot%4+';--row:'+Math.floor(slot/4)+'"'));
    const preview=relicIcon(key,series[key]?undefined:gear[key].tier);
    assert.equal(debug.split(preview).length,2);
  }
  const previous=Object.values(legacyGear).map(item=>relicIcon(item.icon));
  assert.equal(new Set(previous).size,82);
  assert.equal(previous.filter(icon=>!icon.includes('data-relic=')).length,6);
});

test('every shared icon keeps N plain and lights each R or SR separately, including fallback rewards',()=>{
  for(const [key,{ids}] of Object.entries(series)){
    const pack=rewardCard({},ids[0],[ids[1]],ids[2]);
    const icons=[...pack.matchAll(/<i aria-hidden="true" class="relic-sprite"[^>]+>/g)].map(m=>m[0]);
    assert.equal(icons.length,3);
    assert.ok(icons.every(icon=>icon.includes('data-relic="'+key+'"')));
    // Guaranteed rewards are sorted; the conditional fallback stays last.
    assert.match(icons[0],/data-aura="R"/);
    assert.doesNotMatch(icons[1],/data-aura/);
    assert.match(icons[2],/data-aura="SR"/);
  }
  for(const tier of ['N','SSR','UR','UR+'])assert.equal(relicIcon('haste',tier),relicIcon('haste'));
});

test('mode and hourglass define the per-slot distribution; UR+ is hard only',()=>{
  assert.deepEqual(weights,{N:54,R:30,SR:10,SSR:5,UR:1,'UR+':0});
  assert.deepEqual(oddsFor(false,true),{N:38,R:30,SR:20,SSR:10,UR:2,'UR+':0});
  for(const hard of [false,true])for(const lucky of [false,true]){
    const odds=oddsFor(hard,lucky),counts={},seen=new Set(),rng=random(281);
    close(Object.values(odds).reduce((a,b)=>a+b),100);
    if(hard){
      assert.equal(odds.N,0);assert.equal(odds['UR+'],.1);
      for(const t of ['SR','SSR','UR'])close(odds[t],weights[t]*99.9/46*(lucky?2:1));
    }
    for(let i=0;i<12000;i++){
      const three=drawGear(regularIds,3,rng,lucky,gear,hard);
      assert.equal(new Set(three).size,3);
      for(const id of three){
        const tier=gear[id].tier;seen.add(id);counts[tier]=(counts[tier]||0)+1;
      }
    }
    assert.deepEqual(seen,new Set(regularIds.filter(id=>odds[gear[id].tier]>0)));
    for(const [t,n] of Object.entries(odds))assert.ok(Math.abs((counts[t]||0)/360-n)<(t==='UR+'?.05:1));
    for(const pool of [regularIds,['vessel','bounty','ruthless']]){
      const draw=x=>gear[drawGear(pool,1,()=>x,lucky,gear,hard)[0]].tier;
      assert.notEqual(draw(.998999),'UR+');
      assert.equal(draw(.999)==='UR+',hard);
    }
  }
  assert.deepEqual(drawGear(['ruthless','bounty'],3,random(123)),[]);
  assert.deepEqual(drawGear(['vessel'],3,random(123)),['vessel']);
});

test('all normal, late, goldwing and moon draws use the mode after saving',()=>{
  for(const hard of [false,true]){
    const forbidden=hard?'N':'UR+';
    let top=false;
    for(let seed=1;seed<=700;seed++){
      const run=expedition(seed,'blade',5,23,hard);
      Object.assign(run,{phase:'reward',lucky:!!(seed%2),relics:hard?{bounty:1,sand:1}:{sand:1}});
      const save=restore(run);save.bird=true;
      assert.equal(save.reprise,hard);
      const items=loot(save);assert.equal(items.length,3);
      for(const id of items){
        const extra=bonusLoot(save,id);
        assert.equal(extra.length,hard?3:2);
        assert.ok(['SR','SSR','UR','UR+'].includes(gear[extra[0]].tier));
        for(const k of [id,...extra]){
          assert.notEqual(gear[k].tier,forbidden);
          if(gear[k].tier==='UR+')top=true;
        }
      }
    }
    assert.equal(top,hard);
  }
});

test('reverse scales the whole party from current player HP and stops at 5x',()=>{
  const b=fight({},[{reverse:1},{reverse:1}]),p=b.player,enemy=b.enemies[0];
  for(const [fraction,mul] of [[1,1],[.99,1.04],[.5,3],[.25,4],[0,5],[1,1]]){
    p.hp=fraction*p.maxHp;
    for(const actor of b.party())close(b.perks.power(actor,enemy),mul);
  }
  assert.match(gear.reverse.desc,/4%.*5倍/);
});

test('legacy pending reward keeps its three choices and first bonus under the new limit',()=>{
  const r=expedition(171,'blade',4,23);
  r.phase='reward';delete r.gearVersion;delete r.legacyOffer;
  const save=restore(r),seed=r.seed^Math.imul(24,785347);
  const options=shuffled(originalIds,random(seed)).slice(0,3);
  assert.deepEqual(loot(save),options);
  const chosen=options[0],bundle=shuffled(originalIds.filter(x=>x!==chosen),
    random(seed^Math.imul(originalIds.indexOf(chosen)+1,0x85ebca6b))).slice(0,1);
  assert.deepEqual(bonusLoot(save,chosen),bundle);
  assert.ok(advanceRoom(save,chosen));assert.equal(restore(save).legacyOffer,false);
  assert.deepEqual(Object.keys(save.relics),[chosen,...bundle]);
});

test('fast clear, fractional health, kill progress and bank survive save/load without granting the skipped bundle',()=>{
  const r=expedition(24,'blade',4,23);
  r.relics={drain:1,sand:1,bank:1,restHeal:1};
  assert.ok(settleRoom({run:r,age:30*HZ,phase:'clear',player:{hp:1,drainCount:9}}));
  const save=restore(r);assert.ok(save.lucky);assert.deepEqual(loot(save),loot(r));
  assert.equal(save.drainCount,9);close(save.hp,2.15);
  assert.ok(advanceRoom(save,'skip'));assert.equal(save.lucky,false);
  assert.deepEqual(save.relics,r.relics);assert.equal(save.skips,1);
  close(restore(save).hp,2.63);close(lifeStats(save).hp,4*1.12);
  const b=new CompanyBattle(restore(save));
  b.player.hp=1;b.perks.killed(b.player);close(b.player.hp,1+.30*4*1.12);
  assert.equal(b.player.drainCount,0);
});

test('a party uses the highest shared rank once, and personal bonuses belong to their respective owners',()=>{
  const b=fight({memory:1,formation:1,sturdy:1,normal:1},[{memory:2},{memory:2}]);
  const g=b.echoes[0],old=structuredClone(g.build);
  close(g.actor.maxHp,g.build.stats.hp*1.3);
  const e=b.enemies[0];hit(b);hit(b,g.actor);
  close(e.hp,500-10*1.08*1.15-10*1.4*1.15);
  b.damageActor(b.echoes[1].actor,500,{});
  close(b.perks.power(g.actor,e),1.4);
  assert.deepEqual(g.build,old);
});

test('first strike, synchronized crit, lightning, five-hit pulse and fixed delayed hits do not trigger recursively',()=>{
  const b=fight({opener:1,sync:1,lightning:1,critPower:1,pulse:1,decay:1,timer:1},[{}]);
  const e=b.enemies[0],other={...e,id:100,x:e.x+5};b.enemies.push(other);
  hit(b);close(e.hp,477);close(other.hp,488.5);
  hit(b,b.echoes[0].actor);close(e.hp,457);
  for(let i=0;i<4;i++)hit(b);
  close(e.hp,414);close(other.hp,485.5);assert.equal(b.perks.pending.length,6);
  step(b,3*HZ);close(e.hp,394);assert.deepEqual(b.perks.pending,[]);
  assert.equal(b.player.hits,5);
});

test('barrier, oath, healing and a single survival per room respect fractional damage',()=>{
  const b=fight({vessel:1,barrier:1,survive:1,oath:1,shareHeal:1},[{},{}]),p=b.player;
  assert.equal(p.maxHp,29);close(p.shield,5.8);
  b.damageActor(p,9.8,{});close(p.hp,26);
  for(const {actor} of b.echoes)close(actor.hp,actor.maxHp-.5);
  b.perks.heal(p,1);
  for(const {actor} of b.echoes)close(actor.hp,actor.maxHp-.5+actor.maxHp/29);
  p.inv=0;b.damageActor(p,900,{});assert.equal(p.hp,1);assert.equal(p.inv,2*HZ);
  p.inv=0;b.damageActor(p,5,{});assert.equal(p.hp,0);
});

test('sacrifice is deliberate, works on one living ally, and lasts only for this room',()=>{
  const b=fight({sacrifice:1,crystal:1,bomb:1},[{},{}]),p=b.player;
  p.hp=1;p.skillCd=100;b.echoes[1].actor.skillCd=100;
  assert.ok(b.perks.sacrifice(0));assert.equal(b.perks.sacrifice(0),false);
  close(p.hp,2.2);assert.equal(p.skillCd,0);assert.equal(b.echoes[1].actor.skillCd,0);
  assert.equal(b.enemies[0].hp,500);assert.equal(b.perks.shards.length,0);
  b.perks.step();assert.equal(b.perks.picked,0);
  for(let i=0;i<=HZ;i++)b.tendLantern();
  assert.equal(b.echoes[0].pose,null);assert.ok(!b.recall.used);
  b.damageActor(b.echoes[1].actor,100,{});
  close(b.enemies[0].hp,500-3*b.echoes[1].actor.maxHp);
  assert.ok(new CompanyBattle(b.run).echoes.every(g=>g.pose));
});

test('evade and skill effects expire on the combat clock, with two recoverable dash charges',()=>{
  const b=fight({doubleDash:1,rift:1,command:1,engine:1,field:1,iframe:1,counter:1},[{}]),p=b.player;
  b.control({dash:true,x:1});assert.equal(p.dashStock,1);assert.equal(p.inv,20);
  assert.ok(b.echoes[0].actor.rush);
  b.damageActor(p,10,{});assert.ok(p.counter);
  b.control({dash:true,x:1});assert.equal(p.dashStock,0);assert.ok(p.dashCd>0);
  assert.ok(b.useSkill(p,p.base,false));close(p.hp,p.maxHp*.97);
  assert.equal(p.skillCd,Math.round(ROLES.blade.cooldown*.6));assert.equal(b.perks.fields.length,1);
  assert.equal(b.perks.paths.length,2);step(b,3*HZ);
  assert.equal(b.perks.paths.length,0);assert.equal(p.dashStock,2);
  step(b,2*HZ);assert.equal(b.perks.fields.length,0);
});

test('all 92 test choices stack and run together across all eight classes without mutating recorded stats',()=>{
  for(const role of Object.keys(ROLES)){
    const r=createRun({...settingsFor('?debug=1&lord=1'),power:0,gear:gearIds,role});
    assert.equal(Object.keys(r.relics).length,92);
    const saved=structuredClone(r.company),b=new CompanyBattle(r);
    for(let i=0;i<300&&b.phase==='active';i++)b.tick({attack:true,skill:i%50===0,dash:i%60===0});
    for(const a of b.party())assert.ok([a.hp,a.x,a.y,a.cd,a.skillCd,a.dashCd].every(Number.isFinite));
    assert.deepEqual(r.company,saved);
  }
});


test('simultaneous reward cards display highest rarity first without changing the selection',()=>{
  const ids=['haste','hasteR','hasteSR'];
  const html=rewardCard({},ids[0],ids.slice(1));
  assert.match(html,/data-item="haste"/);
  assert.match(html,/>同時に獲得<\/span>/);
  assert.doesNotMatch(html,/同時に獲得[^<]*[0-9０-９]+個/);
  assert.deepEqual([...html.matchAll(/data-reward-id="([^"]+)"/g)].map(m=>m[1]),['hasteSR','hasteR','haste']);
  const conditional=rewardCard({},'haste',['hasteR'],'hasteSR');
  assert.deepEqual([...conditional.matchAll(/data-reward-id="([^"]+)"/g)].map(m=>m[1]),['hasteR','haste','hasteSR']);
  assert.match(conditional,/star-alternative/);
});
