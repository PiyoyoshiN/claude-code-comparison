import {TOWERS,towerById,isOpen} from '../content/towers.mjs';
import {ROOMS} from '../content/rooms.mjs';
import {RELICS,LEGACY,FAMILIES} from '../content/relics.mjs';
import {head,badge,button,buttons,stats,clock} from './layout.mjs';
import {watchkeeper} from '../content/story.mjs';
export function postHTML(meta,slot,id,start){
  const tower=towerById[id],rooms=ROOMS.filter(r=>r.tower===id),unlocked=isOpen(id,meta.clears);
  const message=watchkeeper[meta.clears.at(-1)||'home'];
  const routes=TOWERS.map((t,i)=>{const open=isOpen(t.id,meta.clears),done=meta.clears.includes(t.id);
    return '<button class="tower-link '+(t.id===id?'selected':'')+'" data-tower="'+t.id+'" aria-pressed="'+(t.id===id)+'">'+badge(t.mark,open?t.accent:'#718079')+'<span><small>第'+t.act+'幕</small><b>'+t.short+'</b><em>'+(done?'踏破':open?'出発可能':'未解放')+'</em></span></button>';}).join('');
  const shortcuts=tower.shortcuts.filter(f=>f<=(meta.shortcuts[id]||0));
  const stages=rooms.map((r,i)=>'<span class="map-pip '+(i===start?'here':'')+' '+(meta.ranks[r.id]?'mapped':'')+'" title="'+r.name+'">'+(meta.ranks[r.id]|| (r.guardian?'◆':r.rest?'♧':'·'))+'</span>').join('');
  const options=meta.found.map(k=>'<option value="'+k+'" '+(k===meta.carry?'selected':'')+'>'+FAMILIES[RELICS[k].family]+' ／ '+RELICS[k].name+'</option>').join('');
  return head('鐘守の詰所','bell','AFTERBELL')+'<div class="post-top"><details><summary>'+watchkeeper.name+'の話を聞く</summary><p>'+message+'</p></details><b>時晶 '+meta.bank+'</b></div>'+
    '<div class="tower-list">'+routes+'</div><div class="dispatch" style="--route-ink:'+tower.accent+';--scenery:url(./assets/'+(id==='tower'?'arena':id)+'.jpg)"><div><small>第'+tower.act+'幕　全'+rooms.length+'室</small><h3>'+tower.name+'</h3><p>'+tower.text+'</p></div><div class="room-pips">'+stages+'</div></div>'+
    (unlocked?'<div class="provisions"><label>持ち込み遺物<select id="carry-choice">'+options+'</select></label><label>出発地点<select id="start-room"><option value="0">入口から</option>'+shortcuts.map(n=>'<option value="'+n+'" '+(start===n?'selected':'')+'>近道の鐘 ／ '+rooms[n].name+'</option>').join('')+'</select></label></div>'+
    (start&&!meta.marks.luggage?'<p class="muted-note">近道の鐘からは手ぶらで出発。旅支度の刻印で遺物を持ち込める。</p>':''):'<p>「'+TOWERS[TOWERS.indexOf(tower)-1].name+'」の番人を倒すと開く。</p>')+
    buttons(...(slot?[button('resume','中断した探索を再開',true)]:[]),...(unlocked?[button('depart',slot?'新しい遠征':'この塔へ出発',!slot)]:[]),button('field-guide','魔物手帳'),button('post-records','記録・刻印'),button('settings','設定'));
}
export function recordsHTML(m){
  const upgrades=Object.entries(LEGACY).map(([id,d])=>{const lv=m.marks[id]||0,price=d.costs[lv];return '<button class="upgrade" data-buy="'+id+'" '+(price===undefined||price>m.bank?'disabled':'')+'>'+badge(d.mark)+'<span class="copy"><b>'+d.name+'　'+lv+'/'+d.costs.length+'</b><span>'+d.desc+'</span></span><span class="price">'+(price===undefined?'最大':price+' 時晶')+'</span></button>';}).join('');
  return head('記録室','record')+stats([[Object.keys(m.ranks).length+'/30','ランク記録'],[Object.values(m.ranks).filter(r=>r==='S').length,'Sランク'],[m.bank,'所持時晶']])+
    '<details open><summary>永久刻印</summary><div class="upgrades">'+upgrades+'</div></details><details><summary>碑文と部屋の計測</summary>'+TOWERS.map(t=>'<h3>'+t.name+'</h3>'+ROOMS.filter(r=>r.tower===t.id).map(r=>{const v=m.metrics[r.id];return '<div class="ledger"><b>'+r.name+'</b><span>'+(m.ranks[r.id]||'—')+(m.inverseRanks[r.id]?' ／ 逆 '+m.inverseRanks[r.id]:'')+'</span>'+(m.inscriptions.includes(r.id)?'<p>'+r.inscription+'</p>':'')+(v?'<small>死亡 '+v.deaths+' ／ 時間 '+clock(v.ticks)+' ／ 残響 '+v.echoes+' ／ 踏破 '+v.wins+'</small>':'')+'</div>';}).join('')).join('')+'</details>'+
    '<p class="muted-note">外伝の完奏 '+m.scoreWins+' 回　最速の完奏 '+(m.scoreFastest?clock(m.scoreFastest):'—')+' ／ 逆時計の踏破 '+m.inverseWins+' 回</p>'+buttons(button('export','計測を書き出す'),button('back','戻る',true));
}
export function settingsHTML(m){
  return head('設定','gear')+'<p>次に詰所から出発する遠征に適用される。</p><button class="setting-row" data-action="assist" aria-pressed="'+m.assist+'"><b>探索補助</b><span>'+(m.assist?'オン':'オフ')+'</span></button><p>被ダメージ半分、残響枠＋1（最大5）、共鳴の猶予を延長。補助での踏破はランクの対象外。</p>'+
    (m.ending?'<button class="setting-row" data-action="inverse" aria-pressed="'+m.inverse+'"><b>逆時計モード</b><span>'+(m.inverse?'オン':'オフ')+'</span></button><p>敵が強化され、録れる残響は3体。部屋ランクは専用欄に記録する。</p>':'')+buttons(button('back','詰所に戻る',true));
}
