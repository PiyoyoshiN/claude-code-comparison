const lines={
  boss:['よく来たな　鐘守','この時を待ちわびたぞ','さあ　この鐘を鳴らしてみろ！'],
  rematch:['ほう　先ほどより増えたな','いいぞ　全員でかかってこい！'],
  axle:['歯車に触るな','こいつを回すのが俺の仕事だ','巻き込まれても　止めはせんぞ'],
  observer:['星ハ　何処ニ在ル'],
  priestess:['まだ　痛むのですね','では　あなたの時を止めましょう'],
  lord:[]
};
export function dialogue(kind,echoes=0,defeated=false){
  return lines[kind==='boss'&&echoes>0&&!defeated?'rematch':kind];
}
