const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');

module.exports=async({rpc,evaluate,until,url,click})=>{
  const interfaceOnly=process.argv.includes('--interface-only');
  function harness(){
    let time=100,queue=[];
    Object.defineProperty(performance,'now',{value:()=>time});
    window.requestAnimationFrame=fn=>{queue.push(fn);return queue.length;};
    window.advance=n=>{for(let t=0;t<n;t++){time+=20.001;const callbacks=queue;queue=[];for(const fn of callbacks)fn(time);}};
    window.audioStarts=[];
    const make=AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource=function(){const node=make.call(this),start=node.start;
      node.start=function(when,offset){const d=this.buffer,v=d.getChannelData(0),a=Math.round(this.loopStart*d.sampleRate),z=Math.round(this.loopEnd*d.sampleRate);
        window.audioStarts.push({offset,duration:d.duration,start:this.loopStart,end:this.loopEnd,stitched:Math.abs(v[z-1]-v[a-1])<.00001});return start.apply(this,arguments);};return node;};
  }
  await rpc('Page.addScriptToEvaluateOnNewDocument',{source:'('+harness.toString()+')()'});
  const advance=n=>evaluate('advance('+n+')');
  const action=v=>evaluate('document.querySelector(\'[data-action="'+v+'"]\').click()');
  const value=id=>evaluate('document.getElementById('+JSON.stringify(id)+').textContent');
  const snap=async(name)=>{if(!process.env.AFTERBELL_SCREENSHOTS)return;const artifact=await rpc('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(process.env.AFTERBELL_SCREENSHOTS,name+'.png'),Buffer.from(artifact.data,'base64'));};
  await require('./company-browser.cjs')({rpc,evaluate,until,url,click,advance,action,value,snap,interfaceOnly});
  if(!interfaceOnly){
    const tracks=await evaluate(`(async()=>{
      const {album}=await import('./content/soundtrack.mjs');
      const paths=['afterbell-battle','afterbell-boss',...album.map(s=>'score-'+s.cue)];
      const decoder=new OfflineAudioContext(1,500,16000),results=[];
      for(const path of paths){
        const response=await fetch('./assets/'+path+'.mp3');if(!response.ok)throw Error(path+' '+response.status);
        const decoded=await decoder.decodeAudioData(await response.arrayBuffer()),samples=decoded.getChannelData(0);
        let peak=0;for(let n=0;n<samples.length;n+=101)peak=Math.max(peak,Math.abs(samples[n]));
        results.push([path,Math.round(decoded.duration),peak]);
      }
      return results;
    })()`);
    assert.equal(tracks.length,11);assert.ok(tracks.every(t=>t[1]>45&&t[2]>.01));console.log('Decoded original MP3 recordings:',tracks.map(t=>t[0]+' '+t[1]+'s').join(', '));
  }
};
