import test from 'node:test';
import assert from 'node:assert/strict';
import {drawMapProp} from '../ui/map-props.mjs';
import {scaleEnemy} from '../content/enemies.mjs';

test('observer has five times its previous normal HP, with hard scaling applied once',()=>{
  const spawn={kind:'observer',variant:0};
  assert.equal(scaleEnemy(spawn,{route:'company',difficulty:2}).maxHp,1800);
  assert.equal(scaleEnemy(spawn,{route:'company',difficulty:2,reprise:true}).maxHp,18000);
  assert.equal(scaleEnemy({kind:'axle',variant:0},{route:'company'}).maxHp,264);
});

test('each region has three distinct map prop silhouettes on the same ground footprint',()=>{
  const signatures=new Set();
  for(const region of ['tower','forge','sky','tide','heart'])for(let kind=0;kind<3;kind++){
    const operations=[];
    const context=new Proxy({},{
      get:(_,key)=>(...args)=>operations.push([key,...args]),
      set:(_,key,value)=>{operations.push([key,value]);return true;}
    });
    drawMapProp(context,{x:100,y:100,r:9,kind},0,region,'#fff');
    assert.ok(operations.some(([name])=>name==='fill'));
    signatures.add(JSON.stringify(operations));
  }
  assert.equal(signatures.size,15);
});
