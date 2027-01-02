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
    await press('keyDown','KeyZ');
    if(leg===1){
      // Evade the opening gear after the field has zoomed out.
      await advance(56);await press('keyDown','KeyD');await press('keyDown','KeyK');await advance(1);
      await press('keyUp','KeyK');await press('keyUp','KeyD');
    }
    const ended=await evaluate(`(()=>{
      for(let t=0;t<320;t++){
        advance(1,80.001);
        if(document.querySelector('#field[aria-busy],#company-dialog[open]'))return true;
      }
      return false;
    })()`);
    await press('keyUp','KeyZ');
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

  // Exercise the shared field camera in the opt-in test. Use the real canvas
  // transform to catch both a stuck camera and a cut that never fired.
  await rpc('Page.navigate',{url:new URL('?debug=1&room=17&cut=1',url).href});
  await until("document.querySelector('#debug-form [name=cut]')?.checked");
  await tap('#debug-form [type=submit]');await ready();await advance(36);
  assert.ok(await evaluate("!document.querySelector('#guardian-speech').hidden"));
  await advance(30);
  assert.equal(await fov(),65);
  assert.equal(await value('boss-name'),'天球儀の観測者');
  await snap('observer-test-focus');
  assert.ok(await evaluate("document.querySelector('#guardian-speech button').hidden"));
  await tap('#guardian-speech');await advance(3);
  assert.equal(await fov(),65);
  // The subtitle clears before the retreat, then control returns at 100%.
  await evaluate("for(let i=0;i<200&&!document.querySelector('#guardian-line').hidden;i++)advance(1)");
  assert.ok(await evaluate("document.querySelector('#guardian-line').hidden&&!document.querySelector('#guardian-speech').hidden"));
  await advance(10);
  const retreat=await fov();assert.ok(retreat>65&&retreat<100);
  await advance(15);assert.equal(await fov(),100);
  await click('debug-retry');await ready();await advance(70);
  assert.equal(await fov(),65);
  assert.ok(await evaluate("!document.querySelector('#guardian-speech button').hidden"));
  await tap('#guardian-speech button');assert.equal(await fov(),100);
  await evaluate(`matchMedia('(prefers-reduced-motion:reduce)').addEventListener('change',
    e=>window.reduced=e.matches,{once:true})`);
  await motion('reduce');await until('window.reduced');
  await click('debug-retry');await ready();await advance(70);
  assert.ok(await evaluate("!document.querySelector('#guardian-speech').hidden"));
  assert.equal(await fov(),100);await advance(170);
  assert.equal(await evaluate("!document.querySelector('#guardian-speech').hidden"),false);
  // Even if the Observer is last, the test result must appear on the same tick.
  await evaluate(`(async()=>{
    const {CompanyBattle}=await import('./company/battle.mjs'),tick=CompanyBattle.prototype.tick;
    CompanyBattle.prototype.tick=function(input){
      CompanyBattle.prototype.tick=tick;
      const [boss,...rest]=this.enemies;
      for(const e of [...rest,boss]){
        e.mode='recover';this.strike(e,e.hp,false,0);
      }
      return tick.call(this,input);
    };
    advance(3);
  })()`);
  assert.equal(await value('dialog-heading'),'部屋をクリア');
  assert.ok(await evaluate("!document.querySelector('#night-sky')"));
  assert.equal(await save(),before);
  await motion('no-preference');
  console.log('PASS guardian preview: focus, skip, reduced motion, automatic return and save isolation.');

  // The trial gesture never remaps Z or the aimed mouse button.
  await rpc('Page.navigate',{url:new URL('?debug=1&room=8&view=80',url).href});
  await until("document.querySelector('#debug-form [name=position]')?.value==='7'");
  await tap('#debug-form [type=submit]');await ready();
  await evaluate(`(async()=>{
    const {CompanyBattle}=await import('./company/battle.mjs'),tick=CompanyBattle.prototype.tick;
    CompanyBattle.prototype.tick=function(input){window.command=input;return tick.call(this,input);};
  })()`);
  const attackState=()=>evaluate(`(()=>{
    const button=document.querySelector('#touch-attack'),style=getComputedStyle(button.querySelector('.slot'));
    return [button.getAttribute('aria-pressed'),style.borderColor,command.attack,button.querySelector('.move-name').textContent];
  })()`);
  await press('keyDown','KeyJ');await advance(4);await press('keyUp','KeyJ');await advance(2);
  const manual=await attackState();
  assert.equal(manual[0],'false');assert.equal(manual[2],false);
  await press('keyDown','KeyZ');await advance(35);assert.equal(await evaluate('command.attack'),true);
  await press('keyUp','KeyZ');await advance(1);assert.deepEqual(await attackState(),manual);
  await press('keyDown','KeyJ');await advance(31);await press('keyUp','KeyJ');await advance(2);
  assert.deepEqual(await attackState(),['true','rgb(255, 242, 180)',true,'攻撃']);
  await press('keyDown','KeyK');await press('keyDown','KeyE');await advance(1);
  assert.ok(await evaluate('command.attack&&command.dash&&command.skill'));
  await press('keyUp','KeyK');await press('keyUp','KeyE');
  const aim=await evaluate("(()=>{const r=document.querySelector('#arena').getBoundingClientRect();return {x:r.x+r.width*.6,y:r.y+r.height*.45};})()");
  for(const type of ['mousePressed','mouseReleased'])await rpc('Input.dispatchMouseEvent',{type,...aim,button:'left',clickCount:1});
  await advance(1);assert.ok(await evaluate('command.attack&&Number.isFinite(command.aim)'));
  await advance(1);assert.ok(await evaluate("command.attack&&!('aim' in command)"));
  await press('keyDown','KeyJ');await advance(65);await press('keyUp','KeyJ');await advance(1);
  assert.deepEqual(await attackState(),manual);
  await size(844,390,true);await advance(2);
  const sword=await evaluate("(()=>{const r=document.querySelector('#touch-attack .slot').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()");
  const touch=async(n,cancel=false)=>{
    await rpc('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[sword]});
    await advance(n);
    await rpc('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
    await advance(2);
  };
  await touch(14,true);await advance(18);assert.deepEqual(await attackState(),manual);
  await touch(32);assert.equal((await attackState())[0],'true');await snap('attack-hold');
  await click('pause');await action('help');assert.match(await value('panel'),/自動攻撃/);
  await action('back');assert.equal(await value('dialog-heading'),'一時停止');
  await action('back');await advance(1);assert.deepEqual(await attackState(),manual);
  assert.equal(await save(),before);await size(1280,820);
  console.log('PASS trial auto-attack: manual, hold, release, aim, skill, dash, touch cancel, pause and save isolation.');

  // Enter through a real saved reward. Keep the production controls, gear and
  // checkpoint flow on both sides of the guardian, even with a trial URL flag.
  const {expedition,lifeStats,SAVE_KEY}=await import('../company/campaign.mjs');
  const restore=async run=>{
    const data=JSON.stringify({version:1,run});
    await evaluate('localStorage.setItem('+JSON.stringify(SAVE_KEY)+','+JSON.stringify(data)+')');
    await rpc('Page.navigate',{url:new URL('?view=65&cut=1&intro=3',url).href});
    await until("!!document.querySelector('#landing:not([hidden]) #fresh:enabled')&&!document.querySelector('dialog').open");
    await click('depart');await action('resume');
    await until("document.querySelector('dialog[open] [data-item]')!==null");
    assert.equal(await save(),data);
  };
  const checkpoint=expedition(412,'archer',5,9);
  checkpoint.phase='reward';
  checkpoint.relics={heartSR:5,reachSR:4,hasteSR:4,normalSR:5};
  checkpoint.hp=lifeStats(checkpoint).hp;
  await restore(checkpoint);
  assert.equal(await fov(),80);
  assert.ok(await evaluate("document.querySelector('#debug-tools').hidden&&!document.querySelector('[data-view]')"));
  await tap('[data-item]');await ready();
  assert.equal(await value('room-name'),'三軸の動力炉');
  assert.ok(await evaluate("document.querySelector('#touch-attack').getAttribute('aria-pressed')==='false'"));
  assert.equal(await fov(),80);
  const bossHud=await hud();
  await advance(11);assert.equal(await fov(),90);
  await click('pause');await advance(30);assert.equal(await fov(),90);
  await action('back');await advance(11);assert.equal(await fov(),100);
  assert.deepEqual(await hud(),bossHud);
  await advance(22);
  const moving=await fov();assert.ok(moving>65&&moving<100);
  await advance(20);assert.equal(await fov(),65);
  assert.deepEqual(await hud(),bossHud);
  assert.ok(await evaluate("!document.querySelector('dialog[open]')&&!document.querySelector('#guardian-speech').hidden&&!document.querySelector('#guardian-speech button').hidden"));
  await tap('#guardian-speech button');assert.equal(await fov(),100);
  await press('keyDown','KeyZ');
  await evaluate("for(let t=0;t<300&&!document.querySelector('dialog').open;t++)advance(1,80.001)");
  await press('keyUp','KeyZ');
  assert.equal(await value('dialog-heading'),'番人を越えた');
  await tap('[data-item]');await ready();
  assert.equal(await value('room-name'),'星を研ぐ回廊');
  assert.equal(await fov(),100);
  await advance(11);assert.equal(await fov(),90);
  await advance(11);assert.equal(await fov(),80);
  await press('keyDown','Digit3');await press('keyUp','Digit3');await advance(24);
  assert.equal(await fov(),80);
  const saved=await save();
  assert.equal(JSON.parse(saved).run.position,11);
  await click('pause');await action('leave');await action('home');await click('depart');await action('resume');await ready();
  assert.equal(await fov(),80);
  assert.equal(await save(),saved);

  // Compare the input delivered to actual combat against the inverse of the
  // displayed transform during a pan, including clicks shorter than a tick.
  const pointer=await evaluate(`(async()=>{
    const {CompanyBattle}=await import('./company/battle.mjs'),tick=CompanyBattle.prototype.tick;
    const canvas=document.querySelector('#arena'),box=canvas.getBoundingClientRect();
    const point={x:Math.floor(box.left+.72*box.width),y:Math.floor(box.top+.33*box.height)};
    window.aimErrors=[];
    CompanyBattle.prototype.tick=function(input){
      const p=new DOMPoint((point.x-box.left)*canvas.width/box.width,(point.y-box.top)*canvas.height/box.height)
        .matrixTransform(canvas.getContext('2d').getTransform().inverse());
      const expected=Math.atan2(p.y-this.player.y,p.x-this.player.x);
      if(input.attack)aimErrors.push(Math.abs(input.aim-expected));
      return tick.call(this,input);
    };
    return point;
  })()`);
  const mouse=type=>rpc('Input.dispatchMouseEvent',{type,...pointer,button:'left',clickCount:1});
  await mouse('mousePressed');await mouse('mouseReleased');await advance(1);
  await mouse('mousePressed');await press('keyDown','KeyD');await advance(18);
  await mouse('mouseReleased');await press('keyUp','KeyD');
  assert.ok(await evaluate("aimErrors.length===19&&aimErrors.every(v=>v<.0001)"));
  for(const [w,h] of [[390,844],[844,390]]){
    await size(w,h,true);
    await until("innerWidth==="+w+"&&matchMedia('(pointer:coarse)').matches");
    await advance(1);assert.equal(await fov(),80);await snap('campaign-camera-'+w);
  }
  await motion('reduce');
  const rest=expedition(1,'archer',5,6);rest.phase='reward';
  rest.relics={...checkpoint.relics};rest.hp=lifeStats(rest).hp;
  await restore(rest);await tap('[data-item]');await ready();
  assert.equal(await fov(),80);assert.equal(JSON.parse(await save()).run.phase,'battle');
  await press('keyDown','KeyZ');
  await evaluate("for(let t=0;t<400&&!document.querySelector('dialog').open;t++)advance(1,80.001)");
  await press('keyUp','KeyZ');
  assert.equal(await value('dialog-heading'),'ひとときの休息');
  await tap('[data-item]');await ready();assert.equal(await fov(),80);
  assert.equal(JSON.parse(await save()).run.position,8);
  await size(1280,820);await motion('no-preference');
  console.log('PASS expedition camera: real rewards, boss, pause, reload, mouse aim, rotation, rest and reduced motion.');
};
