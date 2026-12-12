import test from 'node:test';
import assert from 'node:assert/strict';
import {gearList,gearPreview,mapDetails,report} from '../company/journal.mjs';
import {expedition,gearIds} from '../company/campaign.mjs';
import {hearts} from '../company/hud.mjs';

test('health keeps a slot for every heart, including fractional health and empty slots',()=>{
  const values=(hp,max)=>[...hearts(hp,max).matchAll(/--life:(\d+)%/g)].map(m=>Number(m[1]));
  assert.deepEqual(values(1.5,4),[100,50,0,0]);
  assert.deepEqual(values(0,3),[0,0,0]);
  assert.deepEqual(values(3,2),[100,100]);
});

test('the party journal shows only obtainable relics and possible family bonuses',()=>{
  const list=gearList({heart:1,edge:2,tempo:1,reach:1});
  assert.equal(list.match(/class="gear-entry"/g).length,gearIds.length);
  assert.equal(list.match(/装備中/g).length,4);
  assert.match(list,/発動中　攻撃の威力＋1/);
  assert.doesNotMatch(gearPreview({},'heart'),/揃い/);
  assert.match(gearPreview({edge:2,reach:1},'tempo'),/3種揃う/);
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
