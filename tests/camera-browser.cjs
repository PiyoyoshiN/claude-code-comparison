const assert=require('node:assert/strict');

module.exports=async function cameraPlaytest({rpc,evaluate,until,url,click,advance,action,value,snap}){
  const size=async(width,height,mobile=false)=>{
    await rpc('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
    await rpc('Emulation.setTouchEmulationEnabled',{enabled:mobile});
  };
  const motion=value=>rpc('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value}]});
  const tap=selector=>evaluate("document.querySelector("+JSON.stringify(selector)+").click()");
  const press=(type,code)=>rpc('Input.dispatchKeyEvent',{type,code,key:code.at(-1).toLowerCase()});
  const ready=()=>until("!document.querySelector('#field[aria-busy]')&&!document.querySelector('#company-dialog').open");
  const fov=()=>evaluate("Math.round(200/document.getElementById('arena').getContext('2d').getTransform().a)");
  const hud=()=>evaluate("['#hp','.company-rail','#pause'].map(s=>document.querySelector(s).getBoundingClientRect().toJSON())");
  const save=()=>evaluate("localStorage.getItem('afterbell.inheritance.v1')");
  const jump=async leg=>{await tap('[data-leg="'+leg+'"]');await ready();};
  await size(1280,820);await motion('no-preference');
  await rpc('Page.navigate',{url:new URL('?debug=1&course=2&view=80',url).href});
  await until("document.querySelector('#debug-form [name=course]')?.value==='2'");
  const before=await save();
  assert.ok(await evaluate(`(()=>{
    const b=document.querySelector('#debug-form [type=submit]'),r=b.getBoundingClientRect();
    return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  })()`));
  await tap('#debug-form [type=submit]');await ready();await advance(1);
  assert.equal(await value('room-name'),'逆回転の送風室');
  assert.equal(await fov(),80);
  const fixed=await hud();
  await press('keyDown','Digit3');await press('keyUp','Digit3');await advance(24);
  assert.equal(await fov(),65);assert.deepEqual(await hud(),fixed);
  await tap('[data-view="80"]');await advance(24);
  assert.equal(await fov(),80);
  await snap('camera-before');

  // Hold the real attack key. Use four simulation ticks per paint until the
  // loading barrier, then sample the first, middle and last transition frames.
  for(const leg of [0,1,2]){
    assert.equal(await value('allies'),'3 / 3人');
    await press('keyDown','KeyJ');
    const ended=await evaluate(`(()=>{
      for(let t=0;t<320;t++){
        advance(1,80.001);
        if(document.querySelector('#field[aria-busy],#company-dialog[open]'))return true;
      }
      return false;
    })()`);
    await press('keyUp','KeyJ');
    assert.ok(ended,'room did not finish '+leg);
    if(leg===2)break;
    await ready();
    assert.equal(await value('room-name'),leg===0?'三軸の動力炉':'星を研ぐ回廊');
    assert.equal(await fov(),leg===0?80:100);
    await advance(11);
    const middle=await fov();
    assert.ok(middle>80&&middle<100,'intermediate view '+middle);
    await advance(13);
    assert.equal(await fov(),leg===0?100:80);
    assert.equal(await evaluate("document.querySelector('[data-view]').disabled"),leg===0);
    await snap(leg===0?'camera-guardian':'camera-after');
  }
  assert.equal(await value('dialog-heading'),'連戦クリア');
  await action('debug-restart');await ready();
  assert.equal(await value('room-name'),'逆回転の送風室');
  await evaluate(`matchMedia('(prefers-reduced-motion:reduce)').addEventListener('change',
    e=>window.reduced=e.matches,{once:true})`);
  await motion('reduce');await until("window.reduced");
  await jump(1);assert.equal(await fov(),100);
  await jump(2);assert.equal(await fov(),80);
  await tap('[data-view="65"]');await advance(1);assert.equal(await fov(),65);
  for(const [w,h] of [[390,844],[844,390],[320,568]]){
    await size(w,h,true);
    await until(`(()=>{
      const q=s=>document.querySelector(s),a=q('#arena'),b=q('#debug-tools'),r=a.getBoundingClientRect();
      return innerWidth===${w}&&matchMedia('(pointer:coarse)').matches&&
        b.scrollWidth<=b.clientWidth&&b.getBoundingClientRect().bottom<=innerHeight+1&&
        Math.abs(a.width/a.height-r.width/r.height)<.01;
    })()`);
    await advance(1);assert.equal(await fov(),65);await snap('camera-'+w);
  }
  const p=await evaluate(`(()=>{
    const r=document.querySelector('[data-leg="1"]').getBoundingClientRect();
    return {x:r.x+r.width/2,y:r.y+r.height/2};
  })()`);
  await rpc('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
  await rpc('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await until("document.querySelector('#room-name').textContent==='三軸の動力炉'");
  await ready();await click('debug-retry');await ready();
  assert.equal(await value('room-name'),'三軸の動力炉');
  await jump(0);assert.equal(await fov(),65);
  await size(1280,560);
  await rpc('Page.navigate',{url:new URL('?debug=1&course=5&view=65',url).href});
  await until("document.querySelector('#debug-form [name=course]')?.value==='5'");
  await tap('#debug-form [type=submit]');await ready();await advance(1);
  assert.equal(await value('allies'),'7 / 7人');
  assert.equal(await fov(),65);
  for(const [w,h,mobile] of [[1280,560,false],[360,640,true]]){
    await size(w,h,mobile);
    await until(`(()=>{
      const f=document.querySelector('#field'),tools=document.querySelector('#debug-tools');
      return innerWidth===${w}&&f.scrollWidth<=f.clientWidth&&tools.getBoundingClientRect().bottom<=innerHeight+1;
    })()`);
  }
  await jump(1);
  assert.equal(await value('room-name'),'残刻の主');
  assert.equal(await fov(),100);
  assert.equal(await evaluate("document.querySelectorAll('[data-leg]').length"),2);
  assert.equal(await save(),before);
  await size(1280,820);await motion('no-preference');
  console.log('PASS camera: 10 -> 11 -> 12, zoom, locked HUD, replay, reduced motion, touch, rotation and save isolation.');
};
