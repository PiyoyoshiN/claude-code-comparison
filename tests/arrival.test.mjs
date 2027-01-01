import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {CompanyBattle} from '../company/battle.mjs';
import {expedition} from '../company/campaign.mjs';
import {knownFoes} from '../company/bestiary.mjs';
import {roleArt} from '../company/roles.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {firstArrival,introductions} from '../company/arrival.mjs';
import {layers} from '../company/arrival-fx.mjs';
import {dialogue} from '../company/guardian-scenes.mjs';
import {FieldRenderer} from '../company/camera.mjs';
import {battleTitles} from '../company/honours.mjs';
import {settingsFor} from '../company/debug.mjs';

test('each guardian is introduced on materialization, not during the portal or a regular wave',()=>{
  const kinds=['boss','axle','observer','priestess','lord'];
  assert.deepEqual(introductions.map(g=>g.kind),kinds);
  for(const room of ROOMS){
    const b=new CompanyBattle(expedition(541,'blade',0,room.index));
    if(!room.guardian){
      for(const e of b.enemies)assert.equal(firstArrival([{...e,mode:'hunt'}]),undefined);
      continue;
    }
    const kind=room.foes[0],g=introductions.find(g=>g.kind===kind);
    assert.equal(g.tower,room.tower);
    assert.equal(g.boss,b.enemies[0].name);
    if(!b.lord){
      assert.equal(firstArrival(b.enemies),undefined);
      for(let n=0;n<90&&!firstArrival(b.enemies);n++)b.tick();
    }
    assert.equal(firstArrival(b.enemies),kind);
    assert.equal(b.enemies[0].hp,b.enemies[0].maxHp);
  }
});

test('a saved sighting or past victory suppresses the intro on reload, including in hard mode',()=>{
  for(const [n,g] of introductions.entries()){
    const position=ROOMS.find(r=>r.guardian&&r.tower===g.tower).index;
    const fresh=expedition(15,'blade',n,position);
    assert.ok(!knownFoes(fresh).has(g.kind));
    assert.ok(knownFoes(fresh,[],[g.kind]).has(g.kind));
    assert.ok(knownFoes({...fresh,mastery:n+1}).has(g.kind));
    assert.ok(knownFoes(expedition(15,'blade',5,position,true)).has(g.kind));
  }
});

test('guardian HUD portraits, attack sheets and first-form art for the final guardian are available',()=>{
  for(const {tower} of introductions){
    const path=tower==='heart'?'lord-1':'guardian-'+tower;
    assert.ok(existsSync(new URL(roleArt(path))),path);
    if(tower!=='tower')assert.ok(existsSync(new URL('../assets/company/impact-'+tower+'.png',import.meta.url)));
  }
  assert.equal(layers.length,6);
  for(const layer of layers){
    for(const curve of [layer.fade,layer.scale]){
      assert.equal(curve[0][0],0);assert.equal(curve.at(-1)[0],1);
      assert.ok(curve.every(([x,y],i)=>Number.isFinite(y)&&y>=0&&(!i||x>curve[i-1][0])));
    }
    assert.ok(layer.bursts.every(([t,n])=>n>0&&t>=0&&t+layer.life[1]<=2.42));
  }
});

test('the field camera moves to the guardian, restores on skip and keeps the battle frozen',()=>{
  assert.equal(settingsFor('?debug=1&room=17&cut=1').cut,true);
  for(const query of ['?debug=1','?debug=1&room=1&cut=1','?debug=1&lord=2&cut=1']){
    assert.equal(settingsFor(query).cut,false);
  }
  const renderer=Object.create(FieldRenderer.prototype);
  const frames=[];
  Object.assign(renderer,{canvas:{width:896},draw(){},setView(v){frames.push(v);}});
  const battle={age:36,player:{x:150,y:210}},enemy={x:224,y:115};
  const frame=renderer.arrivalFocus(battle,enemy);
  frame(0);frame(.5);
  assert.equal(renderer.focus.x,187);
  frame(1);frame(1);
  assert.equal(renderer.focus.x,enemy.x);
  assert.equal(renderer.focus.y-10,enemy.y-16);
  frame(0);
  assert.equal(renderer.focus,null);
  assert.deepEqual(frames,[82.5,65,100]);
  assert.deepEqual(battle,{age:36,player:{x:150,y:210}});
});


test('the bell reacts to companions only until the first victory in the campaign',()=>{
  assert.match(dialogue('boss',0,false)[0],/よく来たな/);
  for(const n of [1,8]){
    assert.match(dialogue('boss',n,false)[0],/先ほどより増えたな/);
    assert.deepEqual(dialogue('boss',n,true),dialogue('boss',0));
  }
  assert.deepEqual(dialogue('observer'),['星ハ　何処ニ在ル']);
  assert.deepEqual(dialogue('lord'),[]);
});

test('the Observer kill order still awards the original title without a film',()=>{
  for(const index of [0,1,2]){
    const battle=new CompanyBattle(expedition(111,'blade',2,16));
    const [observer,...order]=battle.enemies;
    order.splice(index,0,observer);
    for(const enemy of order){
      enemy.mode='recover';
      battle.strike(enemy,enemy.hp,false,0);
      assert.ok(!battleTitles(battle).includes('memory'));
    }
    battle.tick();
    assert.equal(battle.phase,'clear');
    assert.equal(battleTitles(battle).includes('memory'),index===2);
  }
});
