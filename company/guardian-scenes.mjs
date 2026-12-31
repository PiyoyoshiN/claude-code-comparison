const lines={
  boss:['おうおう　なんだなんだぁ！？','俺に挑みにきたんだな！','やっつけてやるよ！！'],
  rematch:['おうおう　さっきより増えてんじゃねぇか！！','こりゃ楽しくなりそうじゃねぇか！！'],
  axle:['なんだお前？　邪魔するんか？','ったく　だりぃなぁ','悪いな　死んでくれ'],
  observer:['星ハドコニアルノ'],
  priestess:['痛むのですね……','では　時を止めましょう'],
  lord:[]
};
export function dialogue(kind,echoes=0,defeated=false){
  return lines[kind==='boss'&&echoes>0&&!defeated?'rematch':kind];
}
