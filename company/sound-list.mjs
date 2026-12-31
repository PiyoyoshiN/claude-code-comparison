import {fieldClips} from '../content/field-sounds.mjs';
import {ROLES} from './roles.mjs';
export const soundLabels={
  hit:'命中 Ⅰ','hit-alt':'命中 Ⅱ','heavy-hit':'強撃の命中','echo-hit':'残響の命中',
  guard:'敵のガード','ward-hit':'護りの陣で防御',hurt:'被弾',kill:'敵の撃破',
  swing:'剣士・通常攻撃',heavy:'剣士・強撃',
  ...Object.fromEntries(Object.entries(ROLES).filter(([id])=>id!=='blade').map(([id,r])=>['attack-'+id,r.name+'・通常攻撃'])),
  dash:'回避',crosscut:'交差斬り',projectile:'敵弾の発射',
  'ally-down':'残響の離脱','ally-return':'魂灯からの復帰',relic:'遺物の装備',
  ...Object.fromEntries(Object.entries(ROLES).map(([id,r])=>[id,r.skill])),
  'tell-tower':'零時の番鐘','tell-forge':'大歯車の番人','tell-sky':'天球儀の観測者','tell-tide':'満ち潮の巫女',
  arrival:'番人の登場',pause:'一時停止',answer:'残響の応答',footsteps:'仲間と出発',title:'称号獲得',complete:'称号コンプリート',unlock:'解放',
  'phase-tower':'零時の番鐘・後半','phase-forge':'大歯車の番人・後半',
  'phase-sky':'天球儀の観測者・後半','phase-tide':'満ち潮の巫女・後半','guardian-fall':'番人の撃破',
  ...Object.fromEntries(Object.entries(fieldClips).map(([id,clip])=>[id,clip.label]))
};
