// Rows in the PixelLab sheet. Each row runs from rest to the end of the wind-up.
export const FOE_SHEET = new URL('../assets/foes.png', import.meta.url).href;
export const FOE_CELL = 64;
export const FOE_POSES = 5;

export const FIELD_GUIDE = {
  mite: {row:0, height:15, attacks:'噛みつき',
    tell:'すぐそばまで寄ると脚を踏ん張り、短く飛びかかる。',
    counter:'足元の赤い扇から一歩引く。空振りしたところに斬撃を返そう。'},
  guard: {row:1, height:25, attacks:'薙ぎ払い',
    tell:'足を止め、刃を振り上げる。正面に広がる赤い扇が斬撃の範囲。',
    counter:'刃を構えたら横に回り込み、振り抜いた背中を斬ろう。'},
  seer: {row:2, height:20, attacks:'灯火弾',
    tell:'離れた位置で灯火を掲げ、点線に沿って一発撃つ。',
    counter:'光の筋を横切って距離を詰めよう。柱を挟むと弾を遮れる。'},
  ram: {row:3, height:20, attacks:'突進',
    tell:'頭を下げると、角の先に直線の予兆が伸びる。その向きのまま走り抜ける。',
    counter:'赤い帯から横に出て、駆け抜けた直後の隙を狙おう。'},
  cog: {row:4, height:20, attacks:'突進・噛みつき',
    tell:'背に歯車を載せた虫。直線を走る突進と、間合いの短い噛みつきを交互に出す。',
    counter:'長い帯には横へ、短い扇には後ろへ。足元の印で次の一手を選ぼう。'},
  smith: {row:5, height:25, attacks:'正面防御・薙ぎ払い',
    tell:'鉄槌を握り、前から来た斬撃を受け止める。近づくと正面を薙ぐ。',
    counter:'鐘守と残響で前後を挟もう。こちらを向いたら背後の残響に攻撃を任せられる。'},
  eater: {row:6, height:18, attacks:'残響を食う',
    tell:'鐘守を素通りして、最も近い残響に取りつく。しばらく触れたままだと、その残響が消える。',
    counter:'録音した道筋に先回りしよう。取りつかれたら残響が消える前に本体を倒す。'},
  reader: {row:7, height:24, attacks:'星の光条・扇状弾',
    tell:'青い星から、一直線に並ぶ速さの違う五発と、扇に広がる弾を交互に放つ。',
    counter:'光条は横へ抜け、最後の一発が過ぎるまで射線に戻らない。扇状弾は柱で遮ろう。'},
  drowned: {row:8, height:24, attacks:'三つ泡・噛みつき',
    tell:'潜水兜から前方の三方向へ泡を放ち、次の攻撃で噛みつく。',
    counter:'泡の間隔が開くまで距離を取ろう。噛みつきをかわした直後に近づける。'},
  vortex: {row:9, height:20, attacks:'渦弾・突進',
    tell:'渦から七方向に弾が散る。続く突進では狙いを一本の直線に絞る。',
    counter:'広がる弾の隙間を抜け、次に赤い帯が出たら横へ回避しよう。'},
  shade: {row:10, height:24, attacks:'行動の模倣・薙ぎ払い',
    tell:'残響の録音があると、その道筋をなぞる。録音に斬撃があれば、同じところで刃を振る。',
    counter:'さっき自分が斬った場所から離れよう。斬撃を録った時刻が反撃の目安になる。'},
  greater: {row:11, height:25, attacks:'残響を食う',
    tell:'刻盤を抱えた時喰いの大物。残響を追い、通常の時喰いより短い時間で食い尽くす。',
    counter:'残響が仕掛けに着く前に進路を掃除しよう。動かず仕掛けを支える残響は特に狙われやすい。'}
};
