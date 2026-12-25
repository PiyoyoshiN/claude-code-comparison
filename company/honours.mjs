import {GUARDIAN_JOBS} from './roles.mjs';

const guardianNames=['零時を越えて','歯車の合間','星を探す瞳','潮の引く頃','最後の鐘守'];
export const titles=[
  {id:'echo',name:'二人目の足音',task:'初めて残響を残す',earned:r=>r.company.length>0},
  {id:'reply',name:'返り鐘',task:'残響が敵を倒す',earned:r=>r.echoKills>0},
  ...GUARDIAN_JOBS.map(({tower,boss},i)=>({
    id:tower,name:guardianNames[i],task:boss+'を倒す',earned:r=>r.mastery>i
  })),
  {id:'reprise',name:'逆さに響く鐘',task:'ハードで全30室を踏破する',earned:r=>r.reprise&&r.phase==='won'}
];

// Older checkpoints already carry proof of guardian clears, first falls and
// echo kills. Reconstruct those quietly without playing a reward on reload.
export function earnedTitles(savedIds,run){
  const known=new Set(Array.isArray(savedIds)?savedIds:[]);
  return titles.filter(t=>known.has(t.id)||(run&&t.earned(run))).map(t=>t.id);
}

export function titleList(ids,cleared){
  const rows=titles.map(t=>{
    const earned=ids.includes(t.id),secret=t.id==='reprise'&&!cleared;
    return '<li class="'+(earned?'earned':'locked')+'"><b>'+(earned?t.name:'？？？')+'</b><small>'+
      (secret?'最後の鐘の先で':t.task)+'</small></li>';
  }).join('');
  return '<details class="honours"><summary>称号　'+ids.length+' / '+titles.length+
    (ids.length===titles.length?'　全称号達成':'')+'</summary><ul>'+rows+'</ul></details>';
}

export function titleNotice(fresh,total){
  if(!fresh.length)return '';
  const names=titles.filter(t=>fresh.includes(t.id)).map(t=>t.name);
  return '<div class="title-notice" role="status"><small>'+(total===titles.length?'全称号達成':'称号獲得')+
    '</small><strong>'+names.join('　／　')+'</strong></div>';
}
