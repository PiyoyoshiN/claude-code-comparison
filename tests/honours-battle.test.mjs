import test from 'node:test';
import assert from 'node:assert/strict';
import {HZ} from '../content/math.mjs';
import {CompanyBattle} from '../company/battle.mjs';
import {expedition,recordLife,ROLES} from '../company/campaign.mjs';
import {battleTitles} from '../company/honours.mjs';
import {SHATTER,awakenLord,ECHO_ABSENCE,ERASE,RELEASE} from '../company/lord.mjs';

function room(number,allies=[],role='blade'){
  const run=expedition(412,role,5,number-1);
  run.company=allies.map(role=>recordLife({...run,role}));
  return new CompanyBattle(run);
}
function advance(b,n){for(let i=0;i<n;i++)b.tick();}
function finish(b,order=b.enemies,echo=false){
  for(const e of order){
    e.mode='recover';
    b.strike(e,e.hp,echo,0);
  }
  b.tick();assert.equal(b.phase,'clear');
  return battleTitles(b);
}
function fall(b){
  b.player.inv=0;b.damageActor(b.player,999,b.enemies[0]);
  b.tick();assert.equal(b.phase,'fallen');
  return battleTitles(b);
}

test('both shadows must fall before the Observer, even within a single frame',()=>{
  for(const index of [0,1,2]){
    const b=room(17),[boss,...shadows]=b.enemies;
    shadows.splice(index,0,boss);
    assert.equal(finish(b,shadows).includes('memory'),index===2);
  }
});

test('healing does not restore a flawless clear in either ordinary rooms or the tide shrine',()=>{
  for(const [number,id] of [[1,'untouched'],[23,'still']]){
    assert.ok(finish(room(number)).includes(id));
    const b=room(number);
    b.player.inv=0;b.damageActor(b.player,1,b.enemies[0]);
    assert.equal(b.player.maxHp-b.player.hp,number===23?2:1);
    b.perks.heal(b.player,b.player.maxHp);
    assert.equal(b.player.hp,b.player.maxHp);
    assert.ok(!finish(b).includes(id));
  }
});

test('ten seconds is inclusive, including shelter battles but excluding guardians',()=>{
  const fast=room(1),slow=room(1);
  fast.age=10*HZ-1;slow.age=10*HZ;
  assert.ok(finish(fast).includes('swift'));
  assert.ok(!finish(slow).includes('swift'));
  assert.deepEqual(finish(room(8)),['untouched','swift']);
  assert.deepEqual(finish(room(5)),['solo-tower']);
});

test('the keeper stays unharmed when an ally falls and the finisher owns the kill',()=>{
  const allies=['blade','chime','ward','weaver','archer'];
  const b=room(23,allies),c=room(23,allies);
  const down=c.echoes[0].actor;
  down.inv=0;c.damageActor(down,99,c.enemies[0]);
  assert.deepEqual(finish(c),['still']);
  const ids=finish(b,b.enemies,true);
  assert.ok(ids.includes('finish')&&!ids.includes('eight')&&!ids.includes('together'));
  const ordinary=room(1,allies),other=finish(ordinary,ordinary.enemies,true);
  assert.ok(!other.includes('finish')&&!other.includes('together'));
  const failed=room(5,allies),boss=failed.enemies[0];
  boss.mode='recover';failed.strike(boss,boss.hp,true,0);
  assert.deepEqual(fall(failed),['finish']);
});

test('all five solo titles work in both modes. A downed or erased companion still counts as company',()=>{
  for(const hard of [false,true]){
    for(const [number,id] of [[5,'tower'],[11,'forge'],[17,'sky'],[23,'tide'],[30,'heart']]){
      for(const accompanied of [false,true]){
        const run=expedition(412,'blade',5,number-1,hard);
        if(accompanied)run.company.push(recordLife(run));
        const b=new CompanyBattle(run);
        let ids;
        if(b.lord){
          const e=b.lord;
          awakenLord(b,e);b.strike(e,e.hp/2,false,0);advance(b,ERASE);
          if(accompanied)assert.ok(b.echoes[0].erased);
          b.strike(e,e.hp,false,0);advance(b,RELEASE);
          assert.equal(b.phase,'clear');ids=battleTitles(b);
        }else{
          if(accompanied){
            const mate=b.echoes[0].actor;mate.inv=0;
            b.damageActor(mate,999,b.enemies[0]);assert.ok(!b.echoes[0].pose);
          }
          ids=finish(b);
        }
        assert.deepEqual(ids.filter(t=>t.startsWith('solo-')),accompanied?[]:['solo-'+id]);
      }
    }
  }
});

test('a full second at the lantern earns rescue even on a lost attempt',()=>{
  for(const duration of [HZ-1,HZ]){
    const b=room(1,['blade']),ally=b.echoes[0].actor;
    Object.assign(ally,{x:b.player.x,y:b.player.y,inv:0});
    b.damageActor(ally,99,b.enemies[0]);
    for(let i=0;i<duration;i++)b.tendLantern();
    assert.deepEqual(fall(b),duration===HZ?['rescue']:[]);
  }
});

test('reclaims count actual last-moment dodges within one attempt',()=>{
  for(const count of [1,4,5]){
    const b=room(30);
    for(let i=0;i<count;i++){
      Object.assign(b.lord,{mode:'arrive',timer:1,pattern:0});
      Object.assign(b.player,{x:224,y:210});
      b.tick();advance(b,b.lord.timer-5);
      b.tick({dash:true,x:1});advance(b,4);
      assert.ok(b.events.some(e=>e.type==='reclaim'));
    }
    assert.deepEqual(fall(b),['reclaim']);
  }
});

test('all eight living echoes must be present when the lord falls, after erasure and return',()=>{
  const roles=Object.keys(ROLES);
  assert.equal(roles.length,8);
  for(const count of [0,1,7,8]){
    const b=room(30,roles.slice(0,count)),e=b.lord;
    awakenLord(b,e);b.player.inv=20*HZ;
    b.strike(e,e.hp/2,false,0);advance(b,ERASE+ECHO_ABSENCE);
    b.strike(e,e.hp,false,0);advance(b,RELEASE);
    assert.equal(b.phase,'clear');
    assert.deepEqual(battleTitles(b),count===8?['unscarred','eight']:count?['unscarred']:['solo-heart','unscarred']);
    if(count===8){
      b.echoes[0].pose=null;
      assert.deepEqual(battleTitles(b),['unscarred']);
    }
  }
});

test('retired job achievements cannot unlock on defeat',()=>{
  for(const role of Object.keys(ROLES)){
    const b=room(1,[],role);
    if(role==='tide'){
      b.bolts.push({x:b.player.x,y:b.player.y-10,size:2});
      b.useSkill(b.player,b.stats,false);
    }else b.jobFeat=true;
    assert.deepEqual(battleTitles(b),[]);
    assert.deepEqual(fall(b),[]);
  }
  assert.deepEqual(fall(room(1)),[]);
});

test('the keeper must take no damage across both lord forms, even after healing or switching forms',()=>{
  for(const hard of [false,true])for(const hit of ['none','first','second','ally']){
    const run=expedition(247,'blade',5,29,hard);
    run.company=[recordLife({...run,role:'ward'})];
    const b=new CompanyBattle(run),e=b.lord;
    const hurt=p=>{
      p.inv=0;b.damageActor(p,1,e);assert.ok(p.hp<p.maxHp);
      b.perks.heal(p,p.maxHp);assert.equal(p.hp,p.maxHp);
    };
    if(hit==='first')hurt(b.player);
    if(hit==='ally')hurt(b.echoes[0].actor);
    b.strike(e,e.hp,false,0);
    assert.deepEqual(battleTitles(b),[]);
    advance(b,SHATTER);assert.equal(e.form,2);
    b.strike(e,e.hp/2,false,0);advance(b,ERASE);
    if(hit==='second')hurt(b.player);
    b.strike(e,e.hp,false,0);advance(b,RELEASE);assert.equal(b.phase,'clear');
    const ids=battleTitles(b);
    assert.equal(ids.includes('unscarred'),hit==='none'||hit==='ally',hit);
    assert.ok(!ids.includes('untouched')&&!ids.includes('still'));
  }
});
