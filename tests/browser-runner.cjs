const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function withBrowser(test) {
  const root = process.cwd();
  const contentTypes = { '.html':'text/html; charset=utf-8', '.mjs':'text/javascript', '.css':'text/css', '.jpg':'image/jpeg', '.png':'image/png', '.webp':'image/webp', '.svg':'image/svg+xml', '.ttf':'font/ttf', '.mp3':'audio/mpeg', '.mp4':'video/mp4' };
  contentTypes['.wav']='audio/wav';
  const server = http.createServer(async (req,res) => {
    try {
      const route = new URL(req.url,'http://127.0.0.1').pathname;
      const file = path.resolve(root, '.' + (route === '/' ? '/index.html' : route));
      if (!file.startsWith(root + path.sep)) throw Error('Path outside document root');
      const data = await fs.readFile(file);
      res.writeHead(200, {'Content-Type':contentTypes[path.extname(file)] ?? 'application/octet-stream'});
      res.end(data);
    } catch { res.writeHead(404); res.end(); }
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const localURL = 'http://127.0.0.1:' + server.address().port + '/';
  const url = process.env.AFTERBELL_URL || localURL;
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'afterbell-edge-'));
  const executable=process.env.CHROME_BIN || (process.platform==='win32' ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' : 'google-chrome');
  const edge = spawn(executable, [
    '--headless=new','--no-sandbox','--disable-dev-shm-usage', '--disable-breakpad', '--disable-crash-reporter', '--crash-dumps-dir='+profile, '--noerrdialogs',
    '--no-first-run','--no-default-browser-check','--disable-extensions','--disable-background-networking',
    '--disable-gpu','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'
  ], {windowsHide:true, stdio:['ignore','ignore','pipe']});
  let err='', ws;
  edge.stderr.on('data',chunk => {err=(err+chunk).slice(-1500);});
  try {
    let port;
    const startupDeadline=Date.now()+30000;
    while(Date.now()<startupDeadline){
      try {
        const candidate=(await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];
        if(/^\d+$/.test(candidate)){port=candidate;break;}
      } catch { /* Chrome writes the port after its profile is ready. */ }
      if(edge.exitCode!==null||edge.signalCode)break;
      await delay(100);
    }
    assert.ok(port, 'Headless browser failed to initialize '+err);
    const response = await fetch('http://127.0.0.1:'+port+'/json/list');
    ws = new WebSocket((await response.json()).find(t=>t.type==='page').webSocketDebuggerUrl);
    await once(ws,'open');
    let number=0;
    const pending=new Map(), errors=[];
    ws.onmessage = e => {
      const m=JSON.parse(String(e.data)), slot=pending.get(m.id);
      if(slot){pending.delete(m.id);clearTimeout(slot.timer);m.error?slot.reject(Error(m.error.message)):slot.resolve(m.result);}
      if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if(m.method==='Network.responseReceived' && m.params.response.status>=400)errors.push(m.params.response.url+': '+m.params.response.status);
    };
    const rpc=(method, params={})=>new Promise((resolve,reject)=>{
      const timeout=method==='Runtime.evaluate'?60000:15000;
      const id=++number, timer=setTimeout(()=>{pending.delete(id);reject(Error('Timed out: '+method));},timeout);
      pending.set(id,{resolve,reject,timer});
      ws.send(JSON.stringify({id,method,params}));
    });
    const evaluate=async expression=>{
      const result=await rpc('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
      if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    };
    const until=async (expression,ms=10000)=>{
      const start=Date.now();
      do {if(await evaluate(expression))return;await delay(75);}while(Date.now()-start<ms);
      throw Error('Check timed out: '+expression+' errors='+JSON.stringify(errors));
    };
    const click=id=>evaluate('document.getElementById('+JSON.stringify(id)+').click()');
    const press=(type,code,key,keyCode)=>rpc('Input.dispatchKeyEvent',{type,code,key,windowsVirtualKeyCode:keyCode,nativeVirtualKeyCode:keyCode});
    await rpc('Page.enable');await rpc('Runtime.enable');await rpc('Network.enable');
    await test({rpc,evaluate,url,until,errors,click,press});
    assert.deepEqual(errors,[]);
  } finally {
    ws?.close();
    const closed=edge.exitCode===null?once(edge,'exit').catch(()=>{}):Promise.resolve();
    edge.kill();server.close();await Promise.race([closed,delay(2000)]);
    const actual=await fs.realpath(profile),tempRoot=await fs.realpath(os.tmpdir());
    if(path.dirname(actual)===tempRoot && path.basename(actual).startsWith('afterbell-edge-'))await fs.rm(actual,{recursive:true,force:true,maxRetries:2}).catch(()=>{});
  }
}
withBrowser(require('./browser-playtest.cjs')).catch(e=>{console.error(e.stack);process.exitCode=1;});
