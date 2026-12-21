export const TOWERS = [
  {id:'tower',act:1,name:'鐘楼',short:'鐘楼',skill:'共鳴',mark:'bell',cue:'battle',tint:'#295849',accent:'#efc783'},
  {id:'forge',act:2,name:'錆歯の機関室',short:'機関室',skill:'保持',mark:'gear',cue:'forge',tint:'#805032',accent:'#f1ba72'},
  {id:'sky',act:2,name:'煤けた天球塔',short:'天球塔',skill:'反射',mark:'spark',cue:'sky',tint:'#514b80',accent:'#c6b8ff'},
  {id:'tide',act:2,name:'沈んだ水時計回廊',short:'水時計',skill:'緩急',mark:'split',cue:'tide',tint:'#23556c',accent:'#87e5e4'},
  {id:'heart',act:3,name:'逆さ時計の心臓',short:'心臓',skill:'合唱',mark:'hourglass',cue:'heart',tint:'#673a58',accent:'#ffa8c3'}
];
export const towerById=Object.fromEntries(TOWERS.map(t=>[t.id,t]));
