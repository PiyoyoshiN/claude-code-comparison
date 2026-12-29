export const ROLES={
  blade:{name:'剣士',icon:'edge',color:'#ffae75',skill:'円月斬',cooldown:145,range:44,
    tactic:'傷ついた敵を追い、懐に踏み込む。',ability:'周囲を薙ぎ払い、近くの敵弾を消す。'},
  ward:{name:'盾衛',icon:'gear',color:'#86dfcc',skill:'護りの陣',cooldown:245,range:29,
    tactic:'敵と味方の間に立ち、攻撃を引き受ける。',ability:'2秒間、陣の中の味方を近接攻撃と敵弾から守る。'},
  chime:{name:'鐘術師',icon:'bell',color:'#c8b3ff',skill:'癒しの鐘',cooldown:300,range:78,
    tactic:'後列から撃ち、負傷者に寄り添う。',ability:'範囲内で残り体力の割合が最も低い一人を2回復する。'},
  weaver:{name:'時織師',icon:'hourglass',color:'#9adfff',skill:'針止め',cooldown:230,range:76,
    tactic:'中距離から敵の攻めに合わせて時間を止める。',ability:'範囲内の敵を1.6秒止め、敵弾を消す。番人には0.5秒。最終戦の終盤は0.2秒。'},
  smith:{name:'鍛冶師',icon:'gear',color:'#ff985f',skill:'炉心打ち',cooldown:218,range:51,
    tactic:'重い槌を持って前へ出る。',ability:'地面を叩いて周囲に強打を与え、敵の体勢を崩す。'},
  archer:{name:'星弓士',icon:'needle',color:'#adbbff',skill:'流星三連',cooldown:172,range:150,
    tactic:'敵から距離を取り、射線が開くと貫く。',ability:'正面へ扇状に3本の貫通矢を放つ。'},
  tide:{name:'潮槍士',icon:'split',color:'#77e5e0',skill:'潮返し',cooldown:174,range:103,
    tactic:'中距離で敵の進路に槍を合わせる。',ability:'前方を波で突き、敵を押し戻して射線上の敵弾を消す。'},
  conductor:{name:'指揮者',icon:'score',color:'#f2d395',skill:'一斉奏',cooldown:254,range:140,
    tactic:'仲間と距離を保ち、攻撃の拍をそろえる。',ability:'本人と戦闘中の残響全員が、各自の装備で同時に強撃を放つ。'}
};
export const STARTERS=['blade','ward','chime'];
export const GUARDIAN_JOBS=[
  {tower:'tower',role:'weaver',boss:'零時の番鐘'},
  {tower:'forge',role:'smith',boss:'大歯車の番人'},
  {tower:'sky',role:'archer',boss:'天球儀の観測者'},
  {tower:'tide',role:'tide',boss:'満ち潮の巫女'},
  {tower:'heart',role:'conductor',boss:'残刻の主'}
];
export const availableRoles=mastery=>[...STARTERS,...GUARDIAN_JOBS.slice(0,mastery).map(x=>x.role)];
export const roleArt=id=>new URL('../assets/company/'+id+'.webp',import.meta.url).href;
