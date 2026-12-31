import test from 'node:test';
import assert from 'node:assert/strict';
import {HZ} from '../content/math.mjs';
import {expedition,recordLife,readExpedition,lifeStats,loot,starLoot,bonusLoot,rewardExtras,advanceRoom,encounter,ROLES} from '../company/campaign.mjs';
import {gear,gearIds,starIds,groupOf} from '../company/gear.mjs';
import {CompanyBattle} from '../company/battle.mjs';
import {SHATTER,ERASE,RELEASE,advanceLord,awakenLord} from '../company/lord.mjs';
import {gearPreview,rewardCard} from '../company/journal.mjs';
import {battleTitles} from '../company/honours.mjs';

const restore=run=>readExpedition(JSON.parse(JSON.stringify({version:1,run})));

test('counter damage during a cast cannot overwrite any of the three Lord transitions',()=>{
  for(const bomb of [false,true])for(const mode of ['shatter','erase','release']){
    const r=expedition(412,'blade',4,29);
    r.relics=bomb?{bomb:1}:{reprisal:1};
    if(bomb)r.company=[recordLife({...r,role:'ward',relics:{}})];
    const b=new CompanyBattle(r),e=b.lord,p=bomb?b.echoes[0].actor:b.player;
    if(mode!=='shatter')awakenLord(b,e);
    if(mode==='release')e.erasureUsed=true;
    Object.assign(e,{mode:'tell',timer:1,hp:mode==='erase'?e.maxHp/2+1:1,attack:'hands',
      cast:{marks:[{kind:'ring',x:e.x,y:e.y,inner:0,outer:32}]}});
    Object.assign(b.player,{x:e.x+12,y:e.y,inv:1});
    Object.assign(p,{x:e.x+10,y:e.y,inv:0,hp:bomb?1:10});
    advanceLord(b,e);
    assert.equal(e.mode,mode);
    assert.equal(b.phase,'active');
    const duration={shatter:SHATTER,erase:ERASE,release:RELEASE}[mode];
    for(let i=0;i<duration;i++)b.tick();
    if(mode==='release'){
      assert.equal(b.phase,'clear');
      assert.equal(battleTitles(b).includes('finish'),bomb);
    }else{
      assert.equal(e.form,2);assert.ok(e.hp>0);
      assert.equal(e.mode,'recover');assert.equal(e.erasureUsed,mode==='erase');
    }
  }
});

test('a piercing normal repeats its damage against a guard exactly once in hard mode',()=>{
  const r=expedition(61,'blade',5,1,true);
  r.relics={ruthless:1};
  const b=new CompanyBattle(r),e=b.enemies[0];
  Object.assign(e,{kind:'smith',mode:'hunt',angle:Math.PI,hp:500,maxHp:500,x:b.player.x+15,y:b.player.y});
  b.strike(e,10,false,0,false,'blade',{actor:b.player,kind:'normal'});
  const first=500-e.hp;
  assert.ok(first>0);
  for(let i=0;i<9;i++)b.perks.step();
  assert.equal(e.hp,500-first);
  b.perks.step();assert.equal(e.hp,500-2*first);
  for(let i=0;i<11;i++)b.perks.step();
  assert.equal(e.hp,500-2*first);
  assert.equal(b.perks.pending.length,0);
});

test('an echo without its guard skill can evade and mirror contact reach tracks living allies',()=>{
  for(const role of ['ward','smith']){
    const r=expedition(925,'archer',5,23);
    r.company=[recordLife({...r,role,relics:{double:1,mirror:1}})];
    const b=new CompanyBattle(r),g=b.echoes[0],p=g.actor;
    assert.equal(p.base.forward*p.personal.reach,b.player.base.reach);
    if(role==='ward'){
      b.bolts=[{x:p.x-6,y:p.y,angle:0,size:2}];
      assert.ok(b.evade(g,null));assert.ok(p.dashCd>0);assert.equal(p.ward,0);
    }
    b.player.hp=0;b.perks.stars.step();
    assert.equal(p.base.forward,p.personal.forward);
    assert.equal(p.base.reach,p.personal.reach);
  }
});

test('stacked movement cannot tunnel through pillars or lose speed on open floor',()=>{
  const r=expedition(925,'blade',5,23);
  r.relics={strideSR:11};
  r.company=[recordLife({...r,role:'ward',relics:{swift:15,mirror:1}})];
  const b=new CompanyBattle(r),o=b.plan.props[0],p=b.echoes[0].actor;
  const dx=p.base.speed*b.perks.movement(p);
  Object.assign(p,{x:o.x-o.r-6,y:o.y});
  b.move(p,dx,0,p.r);
  assert.ok(p.x<=o.x-o.r-p.r);
  Object.assign(p,{x:160,y:150});
  b.move(p,dx,0,p.r);
  assert.ok(Math.abs(p.x-160-dx/HZ)<1e-8);
});

test('unlimited stacks survive a checkpoint and keep all eight classes playable',()=>{
  for(const role of Object.keys(ROLES)){
    const r=expedition(172,role,5,23);
    r.relics=Object.fromEntries(gearIds.filter(id=>gear[id].max===Infinity).map(id=>[id,500]));
    const saved=restore(r),stats=lifeStats(saved),b=new CompanyBattle(saved);
    assert.deepEqual(saved.relics,r.relics);
    assert.ok(stats.cooldown>=1&&stats.dashCd>=1);
    for(const v of Object.values(stats))if(typeof v==='number')assert.ok(Number.isFinite(v));
    for(let i=0;i<20;i++)b.tick({x:1,y:-1,attack:true,dash:i===4});
    for(const value of [b.player.x,b.player.y,b.player.hp,b.player.cd])assert.ok(Number.isFinite(value));
  }
});

test('pre-expansion pending rolls survive two restores without giving new saves obsolete odds',()=>{
  const r={...expedition(5,'blade',5,23),phase:'reward',stars:true,bird:true};
  assert.deepEqual(encounter(r),{stars:false,bird:false});
  assert.ok(!restore(r).stars&&!restore(r).bird);
  delete r.gearVersion;
  assert.ok(restore(r).stars&&!restore(r).bird);
  r.relics.lure=1;
  const saved=restore(restore(r));
  assert.ok(saved.stars&&saved.bird);
  assert.ok(advanceRoom(saved,loot(saved)[0],starLoot(saved)[0]));
  assert.ok(!saved.legacyLure&&!saved.bird&&!saved.stars);
  r.stars=r.bird=false;
  assert.ok(!restore(r).stars&&!restore(r).bird);
});

test('the set preview includes guaranteed bonuses without equipping them early',()=>{
  const r={...expedition(18,'blade',5,23,true),phase:'reward',relics:{edge:1,bounty:1}};
  const item='critR',{fixed,fallback}=rewardExtras(r,item);
  assert.deepEqual(fixed,['theft','fang']);
  assert.match(gearPreview(r.relics,item,gear,fixed),/3種で発動　攻撃の威力＋1/);
  assert.match(rewardCard(r.relics,item,fixed,fallback),/3種で発動　攻撃の威力＋1/);
  assert.deepEqual(r.relics,{edge:1,bounty:1});
  assert.ok(advanceRoom(r,item));
  assert.match(gearPreview(r.relics,item),/揃い発動中　攻撃の威力＋1/);
});

function verifyOffers(run){
  const saved=restore(run),stars=starLoot(saved),items=loot(saved);
  const groups=ids=>new Set(ids.map(id=>groupOf(id))).size;
  const count=2+Number(saved.bird)+Number(!!saved.relics.bounty);
  assert.equal(items.length,3);assert.equal(groups(items),3);
  assert.equal(stars.length,run.stars&&!run.relics[starIds[0]]?3:0);
  for(const item of items){
    const {fixed,fallback}=rewardExtras(saved,item);
    assert.equal(!!fallback,!!stars.length);
    for(const star of [null,...stars]){
      const copy=restore(saved);
      const expected=[item,...fixed,star||fallback].filter(Boolean);
      assert.equal(expected.length,count);assert.equal(groups(expected),count);
      assert.deepEqual(bonusLoot(saved,item,star),star?fixed:expected.slice(1));
      const inventory={...saved.relics};
      for(const id of expected){
        assert.notEqual(gear[id].tier,run.reprise?'N':'UR+');
        inventory[id]=(inventory[id]||0)+1;
      }
      assert.ok(advanceRoom(copy,item,star));assert.equal(copy.position,run.position+1);
      assert.deepEqual(restore(copy).relics,inventory);
      assert.equal(advanceRoom(copy,item,star),false);
    }
  }
  return items.length*(1+stars.length);
}

test('all late previews match the saved inventory with sand, moon, bird and optional or exhausted stars',()=>{
  for(const [i,seed] of [217,75,68,240,116,30].entries()){
    for(const hard of [false,true])for(const bird of [false,true])for(const lucky of [false,true]){
      for(const moon of hard?[false,true]:[false]){
        const r={...expedition(seed,'blade',5,23+i,hard),phase:'reward',stars:true,bird,lucky};
        if(lucky)r.relics.sand=1;
        if(moon)r.relics.bounty=1;
        r.relics.hasteR=9;
        verifyOffers(r);
        for(const id of starIds)r.relics[id]=1;
        verifyOffers(r);
      }
    }
  }
});
