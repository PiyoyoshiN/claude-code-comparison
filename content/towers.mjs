export const TOWERS = [
  {id:'tower',act:1,name:'残刻の鐘楼',short:'鐘楼',skill:'共鳴',mark:'bell',cue:'battle',tint:'#295849',accent:'#efc783',shortcuts:[2],text:'足音を録り、二つの時盤を同時に踏む。'},
  {id:'forge',act:2,name:'錆歯の機関室',short:'機関室',skill:'保持',mark:'gear',cue:'forge',tint:'#805032',accent:'#f1ba72',shortcuts:[3],text:'レバーを残響に預け、動力軸を止める。'},
  {id:'sky',act:2,name:'煤けた天球塔',short:'天球塔',skill:'反射',mark:'spark',cue:'sky',tint:'#514b80',accent:'#c6b8ff',shortcuts:[3],text:'光路に残響を置き、剣で星の光を折り返す。'},
  {id:'tide',act:2,name:'沈んだ水時計回廊',short:'水時計',skill:'緩急',mark:'split',cue:'tide',tint:'#23556c',accent:'#87e5e4',shortcuts:[3],text:'青い水で遅く、金の水で速くなる残響と拍を合わせる。'},
  {id:'heart',act:3,name:'逆さ時計の心臓',short:'心臓',skill:'合唱',mark:'hourglass',cue:'heart',tint:'#673a58',accent:'#ffa8c3',shortcuts:[2,4],text:'三つの技を重ね、過去の自分たちと最後の鐘を鳴らす。'}
];
export const towerById=Object.fromEntries(TOWERS.map(t=>[t.id,t]));
export function isOpen(id,clears) {
  const at=TOWERS.findIndex(t=>t.id===id);
  return at>=0 && TOWERS.slice(0,at).every(t=>clears.includes(t.id));
}
