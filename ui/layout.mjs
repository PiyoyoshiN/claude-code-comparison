export const badge=(name,ink)=>'<canvas data-icon="'+name+'"'+(ink?' data-ink="'+ink+'"':'')+' aria-hidden="true"></canvas>';
export const head=(title,symbol,context='')=>'<div class="dialog-heading"><span class="medal">'+badge(symbol)+'</span><div>'+(context?'<small>'+context+'</small>':'')+'<h2 id="dialog-title">'+title+'</h2></div></div>';
export const button=(action,label,primary=false)=>'<button class="'+(primary?'primary':'secondary')+'" data-action="'+action+'">'+label+'</button>';
export const buttons=(...bs)=>'<div class="dialog-actions">'+bs.join('')+'</div>';
export const stats=items=>'<div class="stats">'+items.map(([v,l])=>'<div><b>'+v+'</b><span>'+l+'</span></div>').join('')+'</div>';
export const clock=t=>{const s=Math.floor(t/50);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
