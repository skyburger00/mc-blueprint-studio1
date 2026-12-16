/**
 * ブロック定義・10カテゴリ目次・公式全1170+ブロック自動解析＆遅延テクスチャ生成モジュール
 */

import { TextureAtlas, PATTERNS, buildShapeIconUrl } from './textures.js';
import { OFFICIAL_BLOCK_CATALOG } from './catalog.js';
import { resolveMinecraftTextureSpec } from './mc_texture_map.js';

export const BLOCK_CATEGORIES = [
  { id: 'stone', label: '石', description: '石・丸石・深層岩・砂岩・ブラックストーンなど' },
  { id: 'wood', label: '木', description: '各種板材・原木・木・竹・真紅・歪んだ木など' },
  { id: 'nature', label: '自然', description: '草・土・鉱石・葉・花・サンゴ・水・溶岩など' },
  { id: 'building', label: '建材', description: 'レンガ・銅・クォーツ・プリズマリン・鉱物ブロック' },
  { id: 'slab', label: 'ハーフ', description: '全100種超の上付き・下付き対応ハーフブロック' },
  { id: 'stairs', label: '階段', description: '全100種超の向き・逆さ・角自動接続の階段' },
  { id: 'fence', label: '柵・装飾', description: '柵・柵門・塀・ドア・看板・ランタン・松明・頭など' },
  { id: 'color', label: '色', description: '16色の羊毛・コンクリート・ガラス・ベッド・旗など' },
  { id: 'other', label: 'その他', description: '作業台・かまど・レール・ボタン・感圧板・装置系' },
  { id: 'custom', label: '自作', description: '自分で追加した色ブロック' },
];

export function hexToRgbNormalized(hex) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0.8, 0.8, 0.8];
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ];
}

function stableHashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(36);
}

// カタカナ → ひらがな変換（長音・英数字は小文字化）
function toHiraganaBase(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[\u30a1-\u30f6]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/[・\s　_-]+/g, '');
}

// 全1,160種ブロックの漢字を網羅する読み辞書（長い語を優先して置換）
const KANJI_READINGS = [
  // 4文字以上の熟語
  ['模様入り', 'もよういり'], ['切り込み入り', 'きりこみいり'], ['錆止めされた', 'さびどめされた'],
  ['強化された', 'きょうかされた'], ['調律された', 'ちょうりつされた'], ['ひび割れた', 'ひびわれた'],
  ['磨かれた', 'みがかれた'], ['滑らかな', 'なめらかな'], ['研がれた', 'とがれた'],
  ['苔むした', 'こけむした'], ['色あせた', 'いろあせた'], ['怪しげな', 'あやしげな'],
  ['泥だらけ', 'どろだらけ'], ['乾燥した', 'かんそうした'], ['開花した', 'かいかした'],
  ['芽生えた', 'めばえた'], ['壊れかけ', 'こわれかけ'], ['背の高い', 'せのたかい'],
  ['中くらい', 'ちゅうくらい'], ['自動作業台', 'じどうさぎょうだい'], ['重量用感圧板', 'じゅうりょうようかんあつばん'],
  ['軽量用感圧板', 'けいりょうようかんあつばん'], ['彩釉テラコッタ', 'さいゆうてらこった'],
  // 3文字の熟語
  ['深層岩', 'しんそうがん'], ['安山岩', 'あんざんがん'], ['閃緑岩', 'せんりょくがん'],
  ['花崗岩', 'かこうがん'], ['玄武岩', 'げんぶがん'], ['凝灰岩', 'ぎょうかいがん'],
  ['方解石', 'ほうかいせき'], ['黒曜石', 'こくようせき'], ['鍾乳石', 'しょうにゅうせき'],
  ['作業台', 'さぎょうだい'], ['醸造台', 'じょうぞうだい'], ['製図台', 'せいずだい'],
  ['矢細工台', 'やざいくだい'], ['鍛冶台', 'かじだい'], ['機織り機', 'はたおりき'],
  ['石切台', 'いしきりだい'], ['書見台', 'しょけんだい'], ['溶鉱炉', 'ようこうろ'],
  ['燻製器', 'くんせいき'], ['養蜂箱', 'ようほうばこ'], ['宝物庫', 'ほうもつこ'],
  ['避雷針', 'ひらいしん'], ['感圧板', 'かんあつばん'], ['吊り看板', 'つりかんばん'],
  ['植木鉢', 'うえきばち'], ['飾り壺', 'かざりつぼ'], ['頭蓋骨', 'ずがいこつ'],
  ['気泡柱', 'きほうちゅう'], ['青緑色', 'あおみどりいろ'], ['赤紫色', 'あかむらさきいろ'],
  ['黄緑色', 'きみどりいろ'], ['薄灰色', 'うすはいいろ'], ['黄土色', 'おうどいろ'],
  ['真珠色', 'しんじゅいろ'], ['新緑色', 'しんりょくいろ'], ['桜色', 'さくらいろ'],
  ['落ち葉', 'おちば'], ['花びら', 'はなびら'], ['竹細工', 'たけざいく'],
  ['不吉な', 'ふきつな'], ['根付いた', 'ねづいた'], ['大きな', 'おおきな'],
  ['小さな', 'ちいさな'], ['鉄格子', 'てつごうし'], ['銅格子', 'どうごうし'],
  ['焚き火', 'たきび'], ['色付き', 'いろつき'],
  // 2文字の熟語
  ['階段', 'かいだん'], ['原木', 'げんぼく'], ['板材', 'いたざい'], ['樹皮', 'じゅひ'],
  ['表皮', 'ひょうひ'], ['真紅', 'しんく'], ['菌糸', 'きんし'], ['丸石', 'まるいし'],
  ['深層', 'しんそう'], ['砂岩', 'さがん'], ['岩盤', 'がんばん'], ['溶岩', 'ようがん'],
  ['石炭', 'せきたん'], ['石化', 'せっか'], ['虫食い', 'むしくい'], ['硫黄', 'いおう'],
  ['辰砂', 'しんしゃ'], ['強力', 'きょうりょく'], ['粘土', 'ねんど'], ['砂利', 'じゃり'],
  ['耕地', 'こうち'], ['氷塊', 'ひょうかい'], ['青氷', 'あおごおり'], ['薄氷', 'うすごおり'],
  ['氷晶', 'ひょうしょう'], ['粉雪', 'こなゆき'], ['干草', 'ほしくさ'], ['昆布', 'こんぶ'],
  ['古代', 'こだい'], ['残骸', 'ざんがい'], ['海草', 'かいそう'], ['苗木', 'なえぎ'],
  ['枯れ木', 'かれき'], ['低木', 'ていぼく'], ['野花', 'のばな'], ['胞子', 'ほうし'],
  ['小麦', 'こむぎ'], ['樹脂', 'じゅし'], ['洞窟', 'どうくつ'], ['鉱石', 'こうせき'],
  ['原石', 'げんせき'], ['金床', 'かなとこ'], ['金網', 'かなあみ'], ['酸化', 'さんか'],
  ['風化', 'ふうか'], ['遮光', 'しゃこう'], ['彩釉', 'さいゆう'], ['羊毛', 'ようもう'],
  ['白色', 'しろいろ'], ['黒色', 'くろいろ'], ['赤色', 'あかいろ'], ['青色', 'あおいろ'],
  ['緑色', 'みどりいろ'], ['黄色', 'きいろ'], ['橙色', 'だいだいいろ'], ['桃色', 'ももいろ'],
  ['紫色', 'むらさきいろ'], ['茶色', 'ちゃいろ'], ['灰色', 'はいいろ'], ['空色', 'そらいろ'],
  ['赤い', 'あかい'], ['松明', 'たいまつ'], ['額縁', 'がくぶち'], ['看板', 'かんばん'],
  ['本棚', 'ほんだな'], ['大釜', 'おおがま'], ['砥石', 'といし'], ['日照', 'にっしょう'],
  ['音符', 'おんぷ'], ['粘着', 'ねんちゃく'], ['足場', 'あしば'], ['心臓', 'しんぞう'],
  ['試練', 'しれん'], ['電球', 'でんきゅう'], ['自動', 'じどう'], ['重量', 'じゅうりょう'],
  ['軽量', 'けいりょう'], ['垂れ', 'たれ'], ['茂み', 'しげみ'], ['粗い', 'あらい'],
  ['固めた', 'かためた'], ['剥いだ', 'はいだ'], ['歪んだ', 'ゆがんだ'], ['泣く', 'なく'],
  ['尖った', 'とがった'], ['脆い', 'もろい'], ['閉じた', 'とじた'], ['開いた', 'あいた'],
  ['死んだ', 'しんだ'], ['濡れた', 'ぬれた'], ['錆びた', 'さびた'], ['欠けた', 'かけた'],
  ['輝く', 'かがやく'], ['枯れ', 'かれ'], ['吊り', 'つり'], ['くり抜かれた', 'くりぬかれた'],
  // 1文字の漢字（最後に残った単独漢字をすべてカバー）
  ['土', 'つち'], ['石', 'いし'], ['木', 'き'], ['草', 'くさ'], ['葉', 'は'],
  ['花', 'はな'], ['砂', 'すな'], ['水', 'みず'], ['氷', 'こおり'], ['雪', 'ゆき'],
  ['泥', 'どろ'], ['苔', 'こけ'], ['竹', 'たけ'], ['桜', 'さくら'], ['幹', 'みき'],
  ['根', 'ね'], ['茎', 'くき'], ['芽', 'め'], ['実', 'み'], ['塊', 'かたまり'],
  ['道', 'みち'], ['骨', 'ほね'], ['卵', 'たまご'], ['巣', 'す'], ['俵', 'たわら'],
  ['鉄', 'てつ'], ['金', 'きん'], ['銅', 'どう'], ['塀', 'へい'], ['柱', 'はしら'],
  ['棚', 'たな'], ['板', 'いた'], ['鎖', 'くさり'], ['旗', 'はた'], ['頭', 'あたま'],
  ['像', 'ぞう'], ['魂', 'たましい'], ['炎', 'ほのお'], ['樽', 'たる'], ['鐘', 'かね'],
  ['藁', 'わら'], ['的', 'まと'], ['柄', 'え'], ['抜', 'ぬ'], ['赤', 'あか'], ['青', 'あお'], ['白', 'しろ'],
  ['黒', 'くろ'], ['黄', 'き'], ['緑', 'みどり'], ['桃', 'もも'], ['紫', 'むらさき'],
  ['茶', 'ちゃ'], ['灰', 'はい'], ['橙', 'だいだい'], ['空', 'そら'],
];

export function toReadingHiragana(name) {
  let s = String(name || '');
  for (const [kanji, hira] of KANJI_READINGS) {
    if (s.includes(kanji)) {
      s = s.split(kanji).join(hira);
    }
  }
  return toHiraganaBase(s);
}

// 16色公式カラーパレット
const COLOR_MAP = [
  ['薄灰色', '#9FA6AE', '#8A817C'],
  ['青緑色', '#1E8B98', '#566466'],
  ['赤紫色', '#C044B8', '#985A6E'],
  ['黄緑色', '#76C926', '#677836'],
  ['空色', '#47B8E8', '#726E8A'],
  ['黒色', '#1E2128', '#251914'],
  ['青色', '#3452B8', '#4A3C5B'],
  ['茶色', '#7A4E31', '#4E3324'],
  ['灰色', '#4A515B', '#3B2C26'],
  ['緑色', '#4F7726', '#4C542A'],
  ['橙色', '#EA7822', '#A25426'],
  ['桃色', '#EE8DB0', '#A24E4F'],
  ['紫色', '#7E35B8', '#764656'],
  ['赤色', '#B8332B', '#8E3B2E'],
  ['白色', '#ECEFF4', '#D1B2A1'],
  ['黄色', '#F2CB38', '#BA8523'],
];

// 木材・植物・鉱物・石材の基準カラーマップ
const MATERIAL_PALETTE = [
  // 銅の酸化段階（長い一致を優先）
  { match: '酸化した', color: '#52A384', kind: 'copper' },
  { match: '風化した', color: '#6AA882', kind: 'copper' },
  { match: '錆びた', color: '#A37C63', kind: 'copper' },
  { match: '銅', color: '#C66B49', kind: 'copper' },
  // 木材系
  { match: 'ダークオーク', color: '#4B321C', bark: '#3B2818', leaf: '#376E28', kind: 'wood' },
  { match: 'ペールオーク', color: '#DDD7CE', bark: '#605B58', leaf: '#7D827E', kind: 'wood' },
  { match: 'マングローブ', color: '#823D3B', bark: '#574336', leaf: '#4E8232', kind: 'wood' },
  { match: 'ジャングル', color: '#B4805C', bark: '#594524', leaf: '#42962E', kind: 'wood' },
  { match: 'シラカバ', color: '#D3C28C', bark: '#E0DED7', leaf: '#628E46', kind: 'wood', birch: true },
  { match: 'アカシア', color: '#BA6536', bark: '#6B645B', leaf: '#5C9234', kind: 'wood' },
  { match: 'サクラ', color: '#E4B2BC', bark: '#442B37', leaf: '#F2A8C6', kind: 'wood' },
  { match: 'トウヒ', color: '#785636', bark: '#432E1C', leaf: '#376B45', kind: 'wood' },
  { match: 'オーク', color: '#B48A55', bark: '#6F5534', leaf: '#489136', kind: 'wood' },
  { match: 'ポプラ', color: '#C7AE76', bark: '#9E9682', leaf: '#D8B442', kind: 'wood' },
  { match: '真紅', color: '#7B3452', bark: '#6B243E', leaf: '#8E1E28', kind: 'wood' },
  { match: '歪んだ', color: '#2E7E78', bark: '#286C6A', leaf: '#1E827E', kind: 'wood' },
  { match: '竹', color: '#C6B452', bark: '#7EAA3A', leaf: '#72A634', kind: 'bamboo' },
  // 石・ネザー・エンド系
  { match: '赤いネザーレンガ', color: '#58151A', kind: 'bricks' },
  { match: 'ネザーレンガ', color: '#3B1E24', kind: 'bricks' },
  { match: 'ブラックストーン', color: '#342F38', kind: 'stone' },
  { match: '深層岩', color: '#4B4F59', kind: 'stone' },
  { match: 'エンドストーン', color: '#DDDAA2', kind: 'stone' },
  { match: 'プルプァ', color: '#A97EA9', kind: 'bricks' },
  { match: 'ダークプリズマリン', color: '#345B4D', kind: 'prismarine' },
  { match: 'プリズマリン', color: '#5CA498', kind: 'prismarine' },
  { match: '赤い砂岩', color: '#B86430', kind: 'sandstone' },
  { match: '砂岩', color: '#DECFA0', kind: 'sandstone' },
  { match: 'クォーツ', color: '#ECEAE3', kind: 'smooth' },
  { match: '方解石', color: '#E4E6E0', kind: 'stone' },
  { match: '凝灰岩', color: '#6B6E68', kind: 'stone' },
  { match: '玄武岩', color: '#4F5056', kind: 'stone' },
  { match: '安山岩', color: '#8E9296', kind: 'speckled' },
  { match: '閃緑岩', color: '#C8CCD0', kind: 'speckled' },
  { match: '花崗岩', color: '#A4715E', kind: 'speckled' },
  { match: '辰砂', color: '#B4423C', kind: 'stone' },
  { match: '硫黄', color: '#C8B848', kind: 'stone' },
  { match: '樹脂', color: '#D46624', kind: 'bricks' },
  { match: '泥レンガ', color: '#8C6C54', kind: 'bricks' },
  { match: '泥', color: '#3E3A40', kind: 'dirt' },
  { match: '氷塊', color: '#8FC2F2', kind: 'ice' },
  { match: '青氷', color: '#6EA8F4', kind: 'ice' },
  { match: '雪', color: '#EDF6FA', kind: 'snow' },
  { match: '泣く黒曜石', color: '#3C1B5C', kind: 'obsidian' },
  { match: '黒曜石', color: '#261D3A', kind: 'obsidian' },
  { match: 'ソウル', color: '#524034', kind: 'dirt' },
  { match: 'アメジスト', color: '#985CD4', kind: 'amethyst' },
  { match: 'スカルク', color: '#12262E', kind: 'sculk' },
  { match: '丸石', color: '#7D828A', kind: 'cobble' },
  { match: '石レンガ', color: '#868C96', kind: 'stoneBricks' },
  { match: 'レンガ', color: '#A34E3C', kind: 'bricks' },
  { match: '石', color: '#8A8F98', kind: 'stone' },
  { match: '鉄', color: '#D8DCE2', kind: 'metal' },
  { match: '金', color: '#F5CC3B', kind: 'metal' },
  { match: 'ダイヤモンド', color: '#5CE5DF', kind: 'gem' },
  { match: 'エメラルド', color: '#39D269', kind: 'gem' },
  { match: 'ラピスラズリ', color: '#2E54B8', kind: 'gem' },
  { match: 'レッドストーン', color: '#C8221A', kind: 'metal' },
  { match: '石炭', color: '#24262A', kind: 'stone' },
  { match: '苔', color: '#5E8E36', kind: 'grass' },
  { match: 'ネザーラック', color: '#6E2E2E', kind: 'cobble' },
  { match: 'テラコッタ', color: '#9D6249', kind: 'stone' },
  { match: 'サンゴ', color: '#D8548C', kind: 'coral' },
];

// 既存プリセット（旧セーブデータ＆サンプル家と完全互換を維持）
const PRESET_DEFS = [
  // ---- 石 ----
  { id: 'stone', name: '石', category: 'stone', color: '#8A8F98', tiles: { all: () => PATTERNS.stone('#8A8F98', 1, 18) } },
  { id: 'cobblestone', name: '丸石', category: 'stone', color: '#7D828A', tiles: { all: () => PATTERNS.cobble('#82878F', 2, false) } },
  { id: 'mossy_cobblestone', name: '苔むした丸石', category: 'stone', color: '#697F63', tiles: { all: () => PATTERNS.cobble('#7D828A', 12, true) } },
  { id: 'stone_bricks', name: '石レンガ', category: 'stone', color: '#868C96', tiles: { all: () => PATTERNS.stoneBricks('#868C96', 3, false, false) } },
  { id: 'mossy_stone_bricks', name: '苔むした石レンガ', category: 'stone', color: '#70846C', tiles: { all: () => PATTERNS.stoneBricks('#828890', 4, true, false) } },
  { id: 'cracked_stone_bricks', name: 'ひび割れた石レンガ', category: 'stone', color: '#7C828C', tiles: { all: () => PATTERNS.stoneBricks('#838993', 13, false, true) } },
  { id: 'chiseled_stone_bricks', name: '模様入りの石レンガ', category: 'stone', color: '#848A94', tiles: { all: () => PATTERNS.chiseledStone('#888E98', 14) } },
  { id: 'deepslate_bricks', name: '深層岩レンガ', category: 'stone', color: '#4A4E58', tiles: { all: () => PATTERNS.stoneBricks('#4E535E', 5, false, false) } },
  { id: 'deepslate_tiles', name: '深層岩タイル', category: 'stone', color: '#3E424C', tiles: { all: () => PATTERNS.deepslateTiles('#424650', 15) } },
  { id: 'smooth_stone', name: '滑らかな石', category: 'stone', color: '#A1A7B0', tiles: { all: () => PATTERNS.smoothStone('#A1A7B0', 6) } },
  { id: 'polished_andesite', name: '磨かれた安山岩', category: 'stone', color: '#94989E', tiles: { all: () => PATTERNS.polishedStone('#94989E', '#72767C', 16) } },
  { id: 'andesite', name: '安山岩', category: 'stone', color: '#8E9296', tiles: { all: () => PATTERNS.speckled('#8F9397', '#6C7075', 7) } },
  { id: 'diorite', name: '閃緑岩', category: 'stone', color: '#C8CCD0', tiles: { all: () => PATTERNS.speckled('#CFD3D8', '#7A7F86', 8) } },
  { id: 'granite', name: '花崗岩', category: 'stone', color: '#A4715E', tiles: { all: () => PATTERNS.speckled('#A77360', '#7B4E40', 9) } },
  { id: 'blackstone', name: 'ブラックストーン', category: 'stone', color: '#322D36', tiles: { all: () => PATTERNS.cobble('#36303B', 17, false) } },
  { id: 'obsidian', name: '黒曜石', category: 'stone', color: '#261D3A', tiles: { all: () => PATTERNS.obsidian(10) } },
  { id: 'nether_bricks', name: 'ネザーレンガ', category: 'stone', color: '#3B1E24', tiles: { all: () => PATTERNS.bricks('#3E1F25', '#211014', 161) } },
  {
    id: 'sandstone', name: '砂岩', category: 'stone', color: '#DECFA0',
    tiles: {
      top: () => PATTERNS.smoothStone('#E3D5A8', 64),
      bottom: () => PATTERNS.stone('#D5C491', 65, 14),
      side: () => PATTERNS.sandstoneSide('#DECFA0', 66),
    },
  },

  // ---- 木 ----
  { id: 'oak_planks', name: 'オークの板材', category: 'wood', color: '#B48A55', tiles: { all: () => PATTERNS.planks('#B48A55', 21) } },
  { id: 'spruce_planks', name: 'トウヒの板材', category: 'wood', color: '#785636', tiles: { all: () => PATTERNS.planks('#785636', 22) } },
  { id: 'birch_planks', name: 'シラカバの板材', category: 'wood', color: '#D3C28C', tiles: { all: () => PATTERNS.planks('#D3C28C', 23) } },
  { id: 'jungle_planks', name: 'ジャングルの板材', category: 'wood', color: '#B4805C', tiles: { all: () => PATTERNS.planks('#B4805C', 240) } },
  { id: 'acacia_planks', name: 'アカシアの板材', category: 'wood', color: '#BA6536', tiles: { all: () => PATTERNS.planks('#BA6536', 241) } },
  { id: 'dark_oak_planks', name: 'ダークオークの板材', category: 'wood', color: '#4F3520', tiles: { all: () => PATTERNS.planks('#4F3520', 24) } },
  { id: 'cherry_planks', name: 'サクラの板材', category: 'wood', color: '#E4B2BC', tiles: { all: () => PATTERNS.planks('#E4B2BC', 242) } },
  { id: 'mangrove_planks', name: 'マングローブの板材', category: 'wood', color: '#823D3B', tiles: { all: () => PATTERNS.planks('#823D3B', 243) } },
  {
    id: 'oak_log', name: 'オークの原木', category: 'wood', color: '#6F5534', shape: 'pillar',
    tiles: { top: () => PATTERNS.logTop('#5C4528', '#B89362', 25), bottom: () => PATTERNS.logTop('#5C4528', '#B89362', 25), side: () => PATTERNS.logSide('#6F5534', '#4B371F', 26, false) },
  },
  {
    id: 'spruce_log', name: 'トウヒの原木', category: 'wood', color: '#45301D', shape: 'pillar',
    tiles: { top: () => PATTERNS.logTop('#392616', '#86623F', 27), bottom: () => PATTERNS.logTop('#392616', '#86623F', 27), side: () => PATTERNS.logSide('#46301D', '#2D1D11', 28, false) },
  },
  {
    id: 'birch_log', name: 'シラカバの原木', category: 'wood', color: '#DCDAD2', shape: 'pillar',
    tiles: { top: () => PATTERNS.logTop('#C9C5B9', '#D6C491', 29), bottom: () => PATTERNS.logTop('#C9C5B9', '#D6C491', 29), side: () => PATTERNS.logSide('#E1DFD8', '#333438', 30, true) },
  },
  {
    id: 'dark_oak_log', name: 'ダークオークの原木', category: 'wood', color: '#3E2B1A', shape: 'pillar',
    tiles: { top: () => PATTERNS.logTop('#2E1F12', '#5A3E25', 244), bottom: () => PATTERNS.logTop('#2E1F12', '#5A3E25', 244), side: () => PATTERNS.logSide('#3E2B1A', '#26190F', 245, false) },
  },
  {
    id: 'cherry_log', name: 'サクラの原木', category: 'wood', color: '#452C38', shape: 'pillar',
    tiles: { top: () => PATTERNS.logTop('#3A232E', '#E3B0BC', 246), bottom: () => PATTERNS.logTop('#3A232E', '#E3B0BC', 246), side: () => PATTERNS.logSide('#452C38', '#2C1A23', 247, false) },
  },
  {
    id: 'stripped_oak', name: '樹皮を剥いだオークの原木', category: 'wood', color: '#BA945E', shape: 'pillar',
    tiles: { top: () => PATTERNS.logTop('#A47E49', '#C7A36C', 31), bottom: () => PATTERNS.logTop('#A47E49', '#C7A36C', 31), side: () => PATTERNS.logSide('#BE9861', '#A6804B', 32, false) },
  },
  {
    id: 'stripped_spruce', name: '樹皮を剥いだトウヒの原木', category: 'wood', color: '#7D5B39', shape: 'pillar',
    tiles: { top: () => PATTERNS.logTop('#684A2C', '#8F6A44', 248), bottom: () => PATTERNS.logTop('#684A2C', '#8F6A44', 248), side: () => PATTERNS.logSide('#7F5C3A', '#694A2D', 249, false) },
  },

  // ---- 自然 ----
  {
    id: 'grass_block', name: '草ブロック', category: 'nature', color: '#78BC58',
    tiles: { top: () => PATTERNS.grassTop('#78BC58', 41), side: () => PATTERNS.grassSide('#78BC58', '#866043', 42), bottom: () => PATTERNS.dirt('#866043', 43) },
  },
  {
    id: 'grass_path', name: '土の道', category: 'nature', color: '#9C864E', shape: 'path',
    tiles: { top: () => PATTERNS.grassPathTop(23), side: () => PATTERNS.grassPathSide(24), bottom: () => PATTERNS.dirt('#866043', 43) },
  },
  { id: 'dirt', name: '土', category: 'nature', color: '#866043', tiles: { all: () => PATTERNS.dirt('#866043', 44) } },
  { id: 'coarse_dirt', name: '粗い土', category: 'nature', color: '#745136', tiles: { all: () => PATTERNS.speckled('#795438', '#5B402C', 145) } },
  {
    id: 'farmland', name: '耕地', category: 'nature', color: '#5A381E', shape: 'path',
    tiles: { top: () => PATTERNS.farmlandTop(25), side: () => PATTERNS.dirt('#866043', 44), bottom: () => PATTERNS.dirt('#866043', 44) },
  },
  { id: 'sand', name: '砂', category: 'nature', color: '#DFD2A0', tiles: { all: () => PATTERNS.stone('#DFD2A0', 45, 14) } },
  { id: 'red_sand', name: '赤い砂', category: 'nature', color: '#B86632', tiles: { all: () => PATTERNS.stone('#B86632', 146, 16) } },
  { id: 'gravel', name: '砂利', category: 'nature', color: '#858380', tiles: { all: () => PATTERNS.speckled('#888683', '#5E5C5A', 46) } },
  { id: 'clay', name: '粘土', category: 'nature', color: '#A0A7B3', tiles: { all: () => PATTERNS.stone('#A0A7B3', 147, 12) } },
  { id: 'moss_block', name: '苔ブロック', category: 'nature', color: '#5E8E36', tiles: { all: () => PATTERNS.grassTop('#619238', 148) } },
  { id: 'oak_leaves', name: 'オークの葉', category: 'nature', color: '#4B9634', cutout: true, tiles: { all: () => PATTERNS.leaves('#4E9A38', 47) } },
  { id: 'spruce_leaves', name: 'トウヒの葉', category: 'nature', color: '#3B6F46', cutout: true, tiles: { all: () => PATTERNS.leaves('#3D7249', 48) } },
  { id: 'cherry_leaves', name: 'サクラの葉', category: 'nature', color: '#F2A8C6', cutout: true, tiles: { all: () => PATTERNS.cherryLeaves(26) } },
  { id: 'snow_block', name: '雪ブロック', category: 'nature', color: '#EDF6FA', tiles: { all: () => PATTERNS.stone('#EDF6FA', 49, 8) } },
  { id: 'ice', name: '氷', category: 'nature', color: '#9CD4F8', transparent: true, tiles: { all: () => PATTERNS.ice(38) } },
  { id: 'water_block', name: '水', category: 'nature', color: '#3B91E8', transparent: true, walkThrough: true, tiles: { all: () => PATTERNS.water(50) } },
  { id: 'lava_block', name: '溶岩', category: 'nature', color: '#EE6C1C', emissive: true, walkThrough: true, tiles: { all: () => PATTERNS.lava(39) } },
  { id: 'glowstone', name: 'グロウストーン', category: 'nature', color: '#F3CB6E', emissive: true, tiles: { all: () => PATTERNS.glowstone(67) } },
  { id: 'poppy', name: 'ポピー', category: 'nature', color: '#E0322E', shape: 'cross', cutout: true, walkThrough: true, tiles: { all: () => PATTERNS.flower('#E0322E', '#2A1E1E', 'poppy') } },
  { id: 'dandelion', name: 'タンポポ', category: 'nature', color: '#F7DC3E', shape: 'cross', cutout: true, walkThrough: true, tiles: { all: () => PATTERNS.flower('#F7DC3E', '#DF9D1E', 'dandelion') } },
  { id: 'blue_orchid', name: 'ヒスイラン', category: 'nature', color: '#3AC8F0', shape: 'cross', cutout: true, walkThrough: true, tiles: { all: () => PATTERNS.flower('#3AC8F0', '#E6FAFF', 'orchid') } },
  { id: 'short_grass', name: '草', category: 'nature', color: '#58A83E', shape: 'cross', cutout: true, walkThrough: true, tiles: { all: () => PATTERNS.shortGrass(75) } },

  // ---- 建材 ----
  { id: 'bricks', name: 'レンガ', category: 'building', color: '#9A5949', tiles: { all: () => PATTERNS.bricks('#9A5949', '#B7B0A4', 61) } },
  { id: 'quartz_block', name: 'クォーツブロック', category: 'building', color: '#ECEAE3', tiles: { all: () => PATTERNS.smoothStone('#ECEAE3', 63) } },
  {
    id: 'quartz_pillar', name: 'クォーツの柱', category: 'building', color: '#ECE9E2', shape: 'pillar',
    tiles: { top: () => PATTERNS.smoothStone('#ECEAE3', 63), bottom: () => PATTERNS.smoothStone('#ECEAE3', 63), side: () => PATTERNS.quartzPillarSide(32) },
  },
  { id: 'terracotta', name: 'テラコッタ', category: 'building', color: '#9D6249', tiles: { all: () => PATTERNS.stone('#9D6249', 162, 10) } },
  { id: 'prismarine', name: 'プリズマリン', category: 'building', color: '#5CA498', tiles: { all: () => PATTERNS.prismarine(33) } },
  { id: 'copper_block', name: '銅ブロック', category: 'building', color: '#C66B49', tiles: { all: () => PATTERNS.copper('#C66B49', 34) } },
  { id: 'oxidized_copper', name: '酸化した銅', category: 'building', color: '#52A384', tiles: { all: () => PATTERNS.copper('#52A384', 134) } },
  { id: 'glass', name: 'ガラス', category: 'building', color: '#BCE8FA', transparent: true, tiles: { all: () => PATTERNS.glass('#BCE8FA', 36) } },
  { id: 'iron_block', name: '鉄ブロック', category: 'building', color: '#D8DCE2', tiles: { all: () => PATTERNS.metalBlock('#D8DCE2', 68) } },
  { id: 'gold_block', name: '金ブロック', category: 'building', color: '#F5CC3B', tiles: { all: () => PATTERNS.metalBlock('#F5CC3B', 69) } },
  { id: 'diamond_block', name: 'ダイヤモンドブロック', category: 'building', color: '#5CE5DF', tiles: { all: () => PATTERNS.gemBlock('#5CE5DF', 37) } },
  { id: 'emerald_block', name: 'エメラルドブロック', category: 'building', color: '#39D269', tiles: { all: () => PATTERNS.gemBlock('#39D269', 137) } },

  // ---- ハーフ（既存互換） ----
  { id: 'stone_slab', name: '石のハーフブロック', category: 'slab', shape: 'slab', copyFrom: 'stone' },
  { id: 'cobblestone_slab', name: '丸石のハーフブロック', category: 'slab', shape: 'slab', copyFrom: 'cobblestone' },
  { id: 'stone_bricks_slab', name: '石レンガのハーフブロック', category: 'slab', shape: 'slab', copyFrom: 'stone_bricks' },
  { id: 'deepslate_bricks_slab', name: '深層岩レンガのハーフブロック', category: 'slab', shape: 'slab', copyFrom: 'deepslate_bricks' },
  { id: 'smooth_stone_slab', name: '滑らかな石のハーフブロック', category: 'slab', shape: 'slab', copyFrom: 'smooth_stone' },
  { id: 'bricks_slab', name: 'レンガのハーフブロック', category: 'slab', shape: 'slab', copyFrom: 'bricks' },
  { id: 'quartz_slab', name: 'クォーツのハーフブロック', category: 'slab', shape: 'slab', copyFrom: 'quartz_block' },
  { id: 'sandstone_slab', name: '砂岩のハーフブロック', category: 'slab', shape: 'slab', copyFrom: 'sandstone' },
  { id: 'oak_slab', name: 'オークのハーフブロック', category: 'slab', shape: 'slab', copyFrom: 'oak_planks' },
  { id: 'spruce_slab', name: 'トウヒのハーフブロック', category: 'slab', shape: 'slab', copyFrom: 'spruce_planks' },
  { id: 'birch_slab', name: 'シラカバのハーフブロック', category: 'slab', shape: 'slab', copyFrom: 'birch_planks' },
  { id: 'dark_oak_slab', name: 'ダークオークのハーフブロック', category: 'slab', shape: 'slab', copyFrom: 'dark_oak_planks' },
  { id: 'cherry_slab', name: 'サクラのハーフブロック', category: 'slab', shape: 'slab', copyFrom: 'cherry_planks' },
  { id: 'nether_bricks_slab', name: 'ネザーレンガのハーフブロック', category: 'slab', shape: 'slab', copyFrom: 'nether_bricks' },

  // ---- 階段（既存互換） ----
  { id: 'stone_stairs', name: '石の階段', category: 'stairs', shape: 'stairs', copyFrom: 'stone' },
  { id: 'cobblestone_stairs', name: '丸石の階段', category: 'stairs', shape: 'stairs', copyFrom: 'cobblestone' },
  { id: 'stone_bricks_stairs', name: '石レンガの階段', category: 'stairs', shape: 'stairs', copyFrom: 'stone_bricks' },
  { id: 'deepslate_bricks_stairs', name: '深層岩レンガの階段', category: 'stairs', shape: 'stairs', copyFrom: 'deepslate_bricks' },
  { id: 'bricks_stairs', name: 'レンガの階段', category: 'stairs', shape: 'stairs', copyFrom: 'bricks' },
  { id: 'quartz_stairs', name: 'クォーツの階段', category: 'stairs', shape: 'stairs', copyFrom: 'quartz_block' },
  { id: 'sandstone_stairs', name: '砂岩の階段', category: 'stairs', shape: 'stairs', copyFrom: 'sandstone' },
  { id: 'oak_stairs', name: 'オークの階段', category: 'stairs', shape: 'stairs', copyFrom: 'oak_planks' },
  { id: 'spruce_stairs', name: 'トウヒの階段', category: 'stairs', shape: 'stairs', copyFrom: 'spruce_planks' },
  { id: 'birch_stairs', name: 'シラカバの階段', category: 'stairs', shape: 'stairs', copyFrom: 'birch_planks' },
  { id: 'dark_oak_stairs', name: 'ダークオークの階段', category: 'stairs', shape: 'stairs', copyFrom: 'dark_oak_planks' },
  { id: 'cherry_stairs', name: 'サクラの階段', category: 'stairs', shape: 'stairs', copyFrom: 'cherry_planks' },
  { id: 'nether_bricks_stairs', name: 'ネザーレンガの階段', category: 'stairs', shape: 'stairs', copyFrom: 'nether_bricks' },

  // ---- 柵・装飾（既存互換） ----
  { id: 'oak_fence', name: 'オークのフェンス', category: 'fence', shape: 'fence', copyFrom: 'oak_planks' },
  { id: 'spruce_fence', name: 'トウヒのフェンス', category: 'fence', shape: 'fence', copyFrom: 'spruce_planks' },
  { id: 'birch_fence', name: 'シラカバのフェンス', category: 'fence', shape: 'fence', copyFrom: 'birch_planks' },
  { id: 'dark_oak_fence', name: 'ダークオークのフェンス', category: 'fence', shape: 'fence', copyFrom: 'dark_oak_planks' },
  { id: 'cherry_fence', name: 'サクラのフェンス', category: 'fence', shape: 'fence', copyFrom: 'cherry_planks' },
  { id: 'nether_bricks_fence', name: 'ネザーレンガのフェンス', category: 'fence', shape: 'fence', copyFrom: 'nether_bricks' },
  { id: 'oak_fence_gate', name: 'オークのフェンスゲート', category: 'fence', shape: 'fence_gate', interactive: true, copyFrom: 'oak_planks' },
  { id: 'spruce_fence_gate', name: 'トウヒのフェンスゲート', category: 'fence', shape: 'fence_gate', interactive: true, copyFrom: 'spruce_planks' },
  { id: 'cherry_fence_gate', name: 'サクラのフェンスゲート', category: 'fence', shape: 'fence_gate', interactive: true, copyFrom: 'cherry_planks' },
  { id: 'cobblestone_wall', name: '丸石の塀', category: 'fence', shape: 'wall', copyFrom: 'cobblestone' },
  { id: 'stone_bricks_wall', name: '石レンガの塀', category: 'fence', shape: 'wall', copyFrom: 'stone_bricks' },
  { id: 'deepslate_bricks_wall', name: '深層岩レンガの塀', category: 'fence', shape: 'wall', copyFrom: 'deepslate_bricks' },
  { id: 'bricks_wall', name: 'レンガの塀', category: 'fence', shape: 'wall', copyFrom: 'bricks' },
  { id: 'glass_pane', name: 'ガラス板', category: 'fence', shape: 'pane', transparent: true, copyFrom: 'glass' },
  { id: 'iron_bars', name: '鉄格子', category: 'fence', shape: 'pane', color: '#8C94A0', cutout: true, tiles: { all: () => PATTERNS.ironBars() } },
  { id: 'oak_door', name: 'オークのドア', category: 'fence', shape: 'door', color: '#B48A55', cutout: true, interactive: true, tiles: { all: () => PATTERNS.door('#B48A55', false, 48) } },
  { id: 'spruce_door', name: 'トウヒのドア', category: 'fence', shape: 'door', color: '#785636', cutout: true, interactive: true, tiles: { all: () => PATTERNS.door('#785636', false, 148) } },
  { id: 'iron_door', name: '鉄のドア', category: 'fence', shape: 'door', color: '#D8DCE2', cutout: true, interactive: true, tiles: { all: () => PATTERNS.door('#D8DCE2', true, 149) } },
  { id: 'oak_trapdoor', name: 'オークのトラップドア', category: 'fence', shape: 'trapdoor', color: '#B48A55', cutout: true, interactive: true, tiles: { all: () => PATTERNS.trapdoor('#B48A55', 49) } },
  { id: 'spruce_trapdoor', name: 'トウヒのトラップドア', category: 'fence', shape: 'trapdoor', color: '#785636', cutout: true, interactive: true, tiles: { all: () => PATTERNS.trapdoor('#785636', 150) } },
  { id: 'torch', name: '松明', category: 'fence', shape: 'torch', color: '#F6B83B', emissive: true, walkThrough: true, tiles: { all: () => PATTERNS.torch() } },
  { id: 'lantern', name: 'ランタン', category: 'fence', shape: 'lantern', color: '#F6BA46', emissive: true, tiles: { all: () => PATTERNS.lantern(false) } },
  { id: 'soul_lantern', name: '魂のランタン', category: 'fence', shape: 'lantern', color: '#4DE6F2', emissive: true, tiles: { all: () => PATTERNS.lantern(true) } },
  { id: 'chain', name: '鉄の鎖', category: 'fence', shape: 'chain', color: '#6E7888', cutout: true, walkThrough: true, tiles: { all: () => PATTERNS.chain() } },
  { id: 'sea_lantern', name: 'シーランタン', category: 'fence', color: '#BCECE5', emissive: true, tiles: { all: () => PATTERNS.seaLantern(36) } },
  {
    id: 'jack_o_lantern', name: 'ジャック・オ・ランタン', category: 'fence', color: '#E08C26', emissive: true, directional: true,
    tiles: { top: () => PATTERNS.pumpkinSide(46), bottom: () => PATTERNS.pumpkinSide(46), side: () => PATTERNS.pumpkinSide(46), front: () => PATTERNS.jackOLanternFront(47) },
  },

  // ---- 色（既存互換） ----
  { id: 'carpet_red', name: '赤色のカーペット', category: 'color', shape: 'carpet', color: '#B8332B', walkThrough: true, tiles: { all: () => PATTERNS.wool('#B8332B', 61) } },
  { id: 'carpet_white', name: '白色のカーペット', category: 'color', shape: 'carpet', color: '#ECEFF4', walkThrough: true, tiles: { all: () => PATTERNS.wool('#ECEFF4', 62) } },
  { id: 'carpet_blue', name: '青色のカーペット', category: 'color', shape: 'carpet', color: '#3452B8', walkThrough: true, tiles: { all: () => PATTERNS.wool('#3452B8', 63) } },
  { id: 'carpet_green', name: '緑色のカーペット', category: 'color', shape: 'carpet', color: '#4F7726', walkThrough: true, tiles: { all: () => PATTERNS.wool('#4F7726', 64) } },
  { id: 'white', name: '白色のコンクリート', color: '#ECEFF4', category: 'color' },
  { id: 'light_gray', name: '薄灰色のコンクリート', color: '#9FA6AE', category: 'color' },
  { id: 'gray', name: '灰色のコンクリート', color: '#4A515B', category: 'color' },
  { id: 'black', name: '黒色のコンクリート', color: '#1E2128', category: 'color' },
  { id: 'brown', name: '茶色のコンクリート', color: '#7A4E31', category: 'color' },
  { id: 'red', name: '赤色のコンクリート', color: '#B8332B', category: 'color' },
  { id: 'orange', name: '橙色のコンクリート', color: '#EA7822', category: 'color' },
  { id: 'yellow', name: '黄色のコンクリート', color: '#F2CB38', category: 'color' },
  { id: 'lime', name: '黄緑色のコンクリート', color: '#76C926', category: 'color' },
  { id: 'green', name: '緑色のコンクリート', color: '#4F7726', category: 'color' },
  { id: 'cyan', name: '青緑色のコンクリート', color: '#1E8B98', category: 'color' },
  { id: 'light_blue', name: '空色のコンクリート', color: '#47B8E8', category: 'color' },
  { id: 'blue', name: '青色のコンクリート', color: '#3452B8', category: 'color' },
  { id: 'purple', name: '紫色のコンクリート', color: '#7E35B8', category: 'color' },
  { id: 'magenta', name: '赤紫色のコンクリート', color: '#C044B8', category: 'color' },
  { id: 'pink', name: '桃色のコンクリート', color: '#EE8DB0', category: 'color' },

  // ---- その他（既存互換） ----
  {
    id: 'bookshelf', name: '本棚', category: 'other', color: '#9E7442',
    tiles: { top: () => PATTERNS.planks('#B48A55', 21), bottom: () => PATTERNS.planks('#B48A55', 21), side: () => PATTERNS.bookshelf(40) },
  },
  {
    id: 'crafting_table', name: '作業台', category: 'other', color: '#A87643',
    tiles: { top: () => PATTERNS.craftingTop(41), bottom: () => PATTERNS.planks('#B48A55', 21), side: () => PATTERNS.craftingSide(42) },
  },
  {
    id: 'furnace', name: 'かまど', category: 'other', color: '#7D828B', directional: true,
    tiles: { top: () => PATTERNS.smoothStone('#8B909A', 143), bottom: () => PATTERNS.smoothStone('#8B909A', 143), side: () => PATTERNS.cobble('#82878F', 2, false), front: () => PATTERNS.furnaceFront(43) },
  },
  {
    id: 'chest', name: 'チェスト', category: 'other', color: '#A8722E', directional: true,
    tiles: { top: () => PATTERNS.planks('#A8722E', 144), bottom: () => PATTERNS.planks('#8F5E22', 144), side: () => PATTERNS.planks('#A8722E', 144), front: () => PATTERNS.chestFront(44) },
  },
  {
    id: 'tnt', name: 'TNT', category: 'other', color: '#C42E24',
    tiles: { top: () => PATTERNS.bricks('#C42E24', '#333338', 145), bottom: () => PATTERNS.bricks('#C42E24', '#333338', 145), side: () => PATTERNS.tntSide(45) },
  },
];

/**
 * 公式ブロック名から形状・質感・色・透過・発光を自動推定して定義を生成
 */
function inferOfficialBlockDef(name, category) {
  const id = `mc_${category}_${stableHashStr(name)}`;
  const seed = parseInt(stableHashStr(name).slice(0, 5), 36) % 997;

  // 1. 色プレフィックス検出
  let matchedColor = null;
  for (const [prefix, hex, terraHex] of COLOR_MAP) {
    if (name.includes(prefix)) {
      matchedColor = { prefix, hex, terraHex };
      break;
    }
  }

  // 2. 素材パレット検出
  let mat = null;
  for (const entry of MATERIAL_PALETTE) {
    if (name.includes(entry.match)) {
      mat = entry;
      break;
    }
  }

  let color = matchedColor ? matchedColor.hex : (mat ? mat.color : '#8E94A0');
  let shape = 'cube';
  let transparent = false;
  let cutout = false;
  let emissive = false;
  let walkThrough = false;
  let directional = false;
  let interactive = false;
  let sharedTileKey = null;
  let tiles = null;

  // 3. 形状の判定
  if (name.endsWith('ハーフブロック')) shape = 'slab';
  else if (name.endsWith('階段')) shape = 'stairs';
  else if (name.endsWith('フェンスゲート')) { shape = 'fence_gate'; interactive = true; }
  else if (name.endsWith('フェンス')) shape = 'fence';
  else if (name.endsWith('塀')) shape = 'wall';
  else if (name.endsWith('トラップドア')) { shape = 'trapdoor'; cutout = true; interactive = true; }
  else if (name.endsWith('ドア')) { shape = 'door'; cutout = true; interactive = true; }
  else if (name.endsWith('ガラス板')) { shape = 'pane'; transparent = true; }
  else if (name.endsWith('金網')) { shape = 'pane'; cutout = true; }
  else if (name.endsWith('カーペット') || name === '雪' || name === '落ち葉' || name === '桜色の花びら' || name === 'スイレンの葉' || name === 'カエルの卵') {
    shape = 'carpet'; walkThrough = true;
  } else if (name.endsWith('感圧板')) { shape = 'pressure_plate'; walkThrough = true; }
  else if (name.endsWith('ボタン')) { shape = 'button'; walkThrough = true; }
  else if (name.endsWith('看板')) { shape = 'sign'; walkThrough = true; }
  else if (name.endsWith('の棚')) { shape = 'shelf'; }
  else if (name.endsWith('ベッド')) { shape = 'bed'; }
  else if (name.endsWith('旗')) { shape = 'banner'; walkThrough = true; }
  else if (name.endsWith('ろうそく')) { shape = 'candle'; emissive = true; walkThrough = true; }
  else if (name.endsWith('ランタン') && !name.includes('シーランタン') && !name.includes('ジャック')) { shape = 'lantern'; emissive = true; }
  else if (name.endsWith('松明') || name === 'レッドストーントーチ') { shape = 'torch'; emissive = true; walkThrough = true; }
  else if (name.endsWith('鎖')) { shape = 'chain'; cutout = true; walkThrough = true; }
  else if (name === 'エンドロッド' || name.endsWith('避雷針') || name === 'レバー' || name === '竹') {
    shape = 'rod';
    if (name === 'エンドロッド') emissive = true;
  } else if (name.endsWith('頭') || name.endsWith('頭蓋骨') || name === '植木鉢' || name === '飾り壺' || name === 'ドラゴンの卵' || name === 'ヘビーコア' || name.includes('ゴーレムの像') || name === '鐘' || name === 'コンジット' || name === 'スニッファーの卵' || name === 'カメの卵' || name === '乾燥したガスト') {
    shape = 'head';
  } else if (name === 'はしご' || name === 'ツタ' || name === 'ヒカリゴケ' || name === 'スカルクヴェイン' || name.includes('額縁')) {
    shape = 'flat_wall'; cutout = true; walkThrough = true;
    if (name.includes('輝く') || name === 'ヒカリゴケ') emissive = true;
  } else if (name.endsWith('レール') || name === 'レッドストーンワイヤー' || name === 'トリップワイヤー') {
    shape = 'carpet'; cutout = true; walkThrough = true;
  } else if (name === 'ケーキ' || name === 'エンチャントテーブル' || name === '日照センサー' || name === '石切台' || name.includes('焚き火') || name.includes('リピーター') || name.includes('コンパレーター')) {
    shape = 'slab';
    if (name.includes('焚き火')) emissive = true;
  } else if (
    name.endsWith('苗木') || name.endsWith('チューリップ') || name.endsWith('キノコ') ||
    name.endsWith('の根') || name.endsWith('ツタ') || name.endsWith('シダ') ||
    name.endsWith('の芽') || name.endsWith('の塊') && name.includes('アメジスト') ||
    name.endsWith('の花') || name.endsWith('の茎') || name.endsWith('の低木') ||
    name.includes('サンゴ') && !name.includes('ブロック') ||
    name.includes('枯れ') || name.includes('草') && !name.includes('ブロック') ||
    name === 'アリウム' || name === 'ヒナソウ' || name === 'ヤグルマギク' || name === 'ライラック' ||
    name === 'スズラン' || name === 'フランスギク' || name === 'ヒマワリ' || name === '野花' ||
    name === 'ウィザーローズ' || name === 'トーチフラワー' || name === 'ウツボカズラ' ||
    name === '閉じたヒトミソウ' || name === '開いたヒトミソウ' || name === '金のタンポポ' ||
    name === 'ツツジ' || name === '開花したツツジ' || name === '茂み' || name === 'ホタルの茂み' ||
    name === '小麦' || name === 'ニンジン' || name === 'ジャガイモ' || name === 'ビートルート' ||
    name === 'サトウキビ' || name === 'コンブ' || name === 'ネザースプラウト' || name === 'ネザーウォート' ||
    name === 'クモの巣' || name === '炎' || name === '魂の炎' || name === 'タケノコ' ||
    name === '鍾乳石' || name === 'つらら' || name === '大きなドリップリーフ' || name === '小さなドリップリーフ' ||
    name === 'コーラスフラワー' || name === 'コーラスプラント' || name === 'シーピクルス' || name === 'カカオの実' ||
    name === 'サルノコシカケ' || name === 'トリップワイヤーフック' || name === '醸造台'
  ) {
    shape = 'cross'; cutout = true; walkThrough = true;
    if (name === '炎' || name === '魂の炎' || name === 'トーチフラワー' || name === 'ホタルの茂み' || name === '開いたヒトミソウ' || name === 'シーピクルス') {
      emissive = true;
    }
  } else if (
    name.endsWith('原木') || name.endsWith('の幹') || name.endsWith('の柱') ||
    name === '竹ブロック' || name === '骨ブロック' || name === '干草の俵' || name === '玄武岩' || name === '磨かれた玄武岩'
  ) {
    shape = 'pillar';
  }

  // 4. 透過・発光・特殊テクスチャの割り当て
  if (name.includes('鉱石')) {
    const isDeepslate = name.includes('深層');
    const isNether = name.includes('ネザー');
    const baseHex = isDeepslate ? '#4B4F59' : isNether ? '#6E2E2E' : '#8A8F98';
    let oreHex = '#D8B46C';
    if (name.includes('石炭')) oreHex = '#1E2024';
    else if (name.includes('鉄')) oreHex = '#D6B89C';
    else if (name.includes('銅')) oreHex = '#D4764E';
    else if (name.includes('金')) oreHex = '#F5CC3B';
    else if (name.includes('ラピス')) oreHex = '#2B56C6';
    else if (name.includes('レッドストーン')) oreHex = '#E02820';
    else if (name.includes('エメラルド')) oreHex = '#32D866';
    else if (name.includes('ダイヤモンド')) oreHex = '#52EAE2';
    else if (name.includes('クォーツ')) oreHex = '#ECE8DF';
    color = oreHex;
    tiles = { all: () => PATTERNS.ore(baseHex, oreHex, seed) };
  } else if (name.includes('彩釉テラコッタ')) {
    tiles = { all: () => PATTERNS.glazedTerracotta(color, seed) };
  } else if (name.includes('テラコッタ') && matchedColor) {
    color = matchedColor.terraHex;
    tiles = { all: () => PATTERNS.stone(color, seed, 10) };
  } else if (name.includes('コンクリートパウダー')) {
    tiles = { all: () => PATTERNS.powder(color, seed) };
  } else if (name.includes('シュルカーボックス')) {
    color = matchedColor ? matchedColor.hex : '#96669E';
    tiles = { all: () => PATTERNS.shulker(color, seed) };
  } else if (name.includes('色付きガラス')) {
    transparent = true;
    tiles = { all: () => PATTERNS.glass(color, 118) };
  } else if (name === '遮光ガラス') {
    color = '#2B2234'; transparent = true;
    tiles = { all: () => PATTERNS.glass('#2B2234', 170) };
  } else if (name.includes('羊毛') || shape === 'carpet' && matchedColor) {
    sharedTileKey = `wool:${color}`;
    tiles = { all: () => PATTERNS.wool(color, seed) };
  } else if (shape === 'bed') {
    color = matchedColor ? matchedColor.hex : '#C89E4A';
    tiles = { all: () => PATTERNS.bed(color, seed) };
  } else if (shape === 'candle') {
    color = matchedColor ? matchedColor.hex : '#E8DCBC';
    tiles = { all: () => PATTERNS.candle(color) };
  } else if (shape === 'door') {
    const isMetal = name.includes('鉄') || name.includes('銅');
    tiles = { all: () => PATTERNS.door(color, isMetal, seed) };
  } else if (shape === 'trapdoor') {
    tiles = { all: () => PATTERNS.trapdoor(color, seed) };
  } else if (name.includes('銅格子')) {
    cutout = true;
    tiles = { all: () => PATTERNS.copperGrate(color, seed) };
  } else if (name.includes('金網')) {
    cutout = true;
    tiles = { all: () => PATTERNS.copperGrate(color, seed + 5) };
  } else if (shape === 'lantern') {
    const frame = name.includes('銅') ? color : '#383E48';
    const glow = name.includes('魂') ? '#54ECF4' : name.includes('酸化') ? '#6AE8C8' : '#FFC64C';
    color = glow;
    tiles = { all: () => PATTERNS.lanternColored(frame, glow) };
  } else if (shape === 'torch') {
    const flame = name.includes('魂') ? '#4CEAF4' : name.includes('銅') ? '#52E89E' : name.includes('レッドストーン') ? '#F02C24' : '#FFAE34';
    color = flame;
    tiles = { all: () => PATTERNS.torchColored(flame) };
  } else if (shape === 'chain') {
    tiles = { all: () => PATTERNS.chain() };
  } else if (name.endsWith('レール')) {
    const acc = name.includes('パワード') ? '#E8B838' : name.includes('ディテクター') ? '#D8322A' : name.includes('アクティベーター') ? '#C84238' : null;
    color = acc || '#9AA4B2';
    tiles = { all: () => PATTERNS.rail(acc) };
  } else if (name === 'はしご') {
    color = '#9A7240';
    tiles = { all: () => PATTERNS.ladder() };
  } else if (name === 'クモの巣') {
    color = '#E8ECF2';
    tiles = { all: () => PATTERNS.cobweb() };
  } else if (name === '炎' || name === '魂の炎') {
    const isSoul = name.includes('魂');
    color = isSoul ? '#48E8F4' : '#FF8424';
    tiles = { all: () => PATTERNS.fire(isSoul) };
  } else if (name === 'ネザーポータル') {
    color = '#8C34E8'; transparent = true; emissive = true; walkThrough = true;
    tiles = { all: () => PATTERNS.netherPortal(seed) };
  } else if (name === 'モンスタースポナー' || name === '試練のスポナー') {
    color = '#32546E'; cutout = true;
    tiles = { all: () => PATTERNS.spawner() };
  } else if (name === '干草の俵') {
    color = '#C2A634';
    tiles = { top: () => PATTERNS.stone('#C8AE3C', 89, 22), bottom: () => PATTERNS.stone('#C8AE3C', 89, 22), side: () => PATTERNS.haySide(89) };
  } else if (name === 'スイカ') {
    color = '#74AE2A';
    tiles = { all: () => PATTERNS.melonSide(90) };
  } else if (name === 'カボチャ' || name === 'くり抜かれたカボチャ') {
    color = '#D67A1A';
    if (name.includes('くり抜')) directional = true;
    tiles = {
      top: () => PATTERNS.pumpkinSide(46),
      bottom: () => PATTERNS.pumpkinSide(46),
      side: () => PATTERNS.pumpkinSide(46),
      front: () => name.includes('くり抜') ? PATTERNS.mobHead('#D67A1A', '#261408', 46) : PATTERNS.pumpkinSide(46),
    };
  } else if (name.includes('スポンジ')) {
    const wet = name.includes('濡れた');
    color = wet ? '#9A9836' : '#CEC84A';
    tiles = { all: () => PATTERNS.sponge(wet, seed) };
  } else if (name.includes('コマンドブロック')) {
    color = name.includes('チェーン') ? '#6EA88A' : name.includes('リピート') ? '#7E64A8' : '#C48A5E';
    tiles = { all: () => PATTERNS.commandBlock(color, seed) };
  } else if (name === '的') {
    color = '#D02E26';
    tiles = { all: () => PATTERNS.targetBlock() };
  } else if (name === 'ケーキ') {
    color = '#F4F0EA';
    tiles = { top: () => PATTERNS.cakeTop(), side: () => PATTERNS.stone('#D8A86C', 98, 12), bottom: () => PATTERNS.stone('#B4844C', 98, 12) };
  } else if (name === 'アメジストブロック' || name === '芽生えたアメジスト') {
    color = '#985CD4';
    tiles = { all: () => PATTERNS.amethyst(seed) };
  } else if (name.includes('スカルク')) {
    color = '#12262E';
    if (name.includes('センサー')) emissive = true;
    tiles = { all: () => PATTERNS.sculk(seed) };
  } else if (name.includes('フロッグライト')) {
    emissive = true;
    color = name.includes('真珠') ? '#F4D8EE' : name.includes('新緑') ? '#C4F2CC' : '#F6E8B4';
    tiles = { all: () => PATTERNS.smoothStone(color, seed) };
  } else if (name === 'シュルームライト' || name === 'ビーコン' || name === 'マグマブロック' || name.includes('電球') || name === 'レッドストーンランプ' || name === 'ライトブロック' || name === 'リスポーンアンカー') {
    emissive = true;
    if (name === 'マグマブロック') color = '#C84C1C';
    else if (name === 'シュルームライト') color = '#F09A3E';
    else if (name === 'ビーコン') { color = '#7AEAE4'; transparent = true; }
    else if (name === 'ライトブロック') { color = '#FFF5B8'; transparent = true; walkThrough = true; }
    tiles = { all: () => name === 'マグマブロック' ? PATTERNS.lava(seed) : PATTERNS.glowstone(seed) };
  } else if (name === 'バリアブロック' || name === 'ストラクチャーヴォイド' || name === '気泡柱') {
    transparent = true; walkThrough = name !== 'バリアブロック';
    color = name === 'バリアブロック' ? '#E84444' : '#7EC8F4';
    tiles = { all: () => PATTERNS.glass(color, 55) };
  } else if (name === 'スライムブロック' || name === 'ハチミツブロック') {
    transparent = true;
    color = name === 'スライムブロック' ? '#6AC454' : '#E8A824';
    tiles = { all: () => PATTERNS.glass(color, 185) };
  } else if (name.includes('氷') || name === '薄氷' || name === '脆い氷') {
    transparent = name === '氷' || name === '薄氷' || name === '脆い氷';
    color = name.includes('青氷') ? '#6EA8F4' : '#94CCF6';
    tiles = { all: () => name.includes('レンガ') ? PATTERNS.stoneBricks(color, seed, false, false) : PATTERNS.ice(seed) };
  } else if (name.endsWith('苗木')) {
    const leafHex = mat?.leaf || '#489136';
    color = leafHex;
    tiles = { all: () => PATTERNS.sapling(leafHex, mat?.bark || '#6F5534', seed) };
  } else if (name.endsWith('葉') && name !== 'スイレンの葉' && name !== '落ち葉') {
    let leafHex = mat?.leaf || '#4E9A38';
    if (name.includes('橙色')) leafHex = '#E0822A';
    else if (name.includes('赤色')) leafHex = '#C83A32';
    else if (name.includes('黄色')) leafHex = '#E4C238';
    else if (name.includes('開花')) leafHex = '#68A43E';
    color = leafHex;
    cutout = true;
    tiles = { all: () => name.includes('サクラ') ? PATTERNS.cherryLeaves(seed) : PATTERNS.leaves(leafHex, seed) };
  } else if (name.includes('サンゴ')) {
    const isDead = name.includes('死んだ');
    let cHex = isDead ? '#827E7A' : '#E05288';
    if (!isDead) {
      if (name.includes('クダ')) cHex = '#3468DC';
      else if (name.includes('ノウ')) cHex = '#DC5294';
      else if (name.includes('ミズタマ')) cHex = '#9E32B8';
      else if (name.includes('ミレポラ')) cHex = '#D43238';
      else if (name.includes('シカツノ')) cHex = '#E6C832';
    }
    color = cHex;
    tiles = { all: () => shape === 'cross' ? PATTERNS.coral(cHex, seed) : PATTERNS.speckled(cHex, '#505050', seed) };
  } else if (name.includes('キノコ')) {
    const isRed = name.includes('赤') || name.includes('真紅');
    const isWarp = name.includes('歪んだ');
    color = isWarp ? '#2CA898' : isRed ? '#C8342E' : '#9A7252';
    tiles = { all: () => shape === 'cross' ? PATTERNS.mushroom(color, '#D8CFC0', seed) : PATTERNS.speckled(color, '#EDE6D8', seed) };
  } else if (shape === 'cross') {
    let petal = '#58A83E';
    if (name.includes('アリウム') || name.includes('ライラック') || name.includes('コーラス')) petal = '#B872DC';
    else if (name.includes('ヤグルマ')) petal = '#4472DC';
    else if (name.includes('バラ') || name.includes('赤')) petal = '#D82E2E';
    else if (name.includes('橙')) petal = '#EC7E28';
    else if (name.includes('桃') || name.includes('桜') || name.includes('胞子')) petal = '#EE8EB8';
    else if (name.includes('白') || name.includes('スズラン') || name.includes('ヒナソウ') || name.includes('フランス')) petal = '#F2F4F8';
    else if (name.includes('ヒマワリ') || name.includes('金') || name.includes('小麦')) petal = '#F4CC34';
    else if (name.includes('ウィザー')) petal = '#282226';
    else if (name.includes('アメジスト')) petal = '#B474EE';
    else if (name.includes('枯れ')) petal = '#8E683E';
    else if (name.includes('鍾乳石')) petal = '#866C5A';
    else if (name.includes('つらら')) petal = '#BCE4FA';
    color = petal;
    tiles = { all: () => (name.includes('草') || name.includes('シダ') || name.includes('竹') || name.includes('サトウキビ') || name.includes('海草') || name.includes('コンブ')) ? PATTERNS.shortGrass(seed) : PATTERNS.flower(petal, '#F4D442', 'poppy') };
  } else if (shape === 'head') {
    if (name.includes('クリーパー')) color = '#52A842';
    else if (name.includes('ゾンビ')) color = '#4E7C44';
    else if (name.includes('スケルトン')) color = name.includes('ウィザー') ? '#2C2A30' : '#D8D8D4';
    else if (name.includes('ドラゴン')) color = '#241E2C';
    else if (name.includes('ピグリン')) color = '#D89E82';
    else if (name.includes('プレイヤー')) color = '#C8926C';
    else if (name.includes('植木鉢') || name.includes('飾り壺')) color = '#A65842';
    tiles = { all: () => (name.includes('頭') ? PATTERNS.mobHead(color, '#181A1E', seed) : PATTERNS.smoothStone(color, seed)) };
  } else if (mat?.kind === 'wood') {
    const isBarkOnly = name.endsWith('の木') || name.endsWith('の菌糸');
    const isLog = name.endsWith('原木') || name.endsWith('の幹');
    const isStripped = name.includes('剥いだ');
    const logStyle =
      mat.birch ? 'birch' :
      name.includes('ジャングル') ? 'jungle' :
      name.includes('サクラ') ? 'cherry' :
      (name.includes('真紅') || name.includes('歪んだ')) ? 'stem' : 'normal';
    const stemAccent = name.includes('真紅') ? '#C83A5E' : name.includes('歪んだ') ? '#3EE2D0' : name.includes('サクラ') ? '#E8A8BC' : '#2B1F16';
    if (isLog) {
      const barkHex = isStripped ? mat.color : (mat.bark || mat.color);
      color = barkHex;
      tiles = {
        top: () => PATTERNS.logTop(barkHex, mat.color, seed),
        bottom: () => PATTERNS.logTop(barkHex, mat.color, seed),
        side: () => isStripped
          ? PATTERNS.logSide(barkHex, mat.color, seed, false)
          : PATTERNS.logSideSpecial(barkHex, stemAccent, logStyle, seed),
      };
    } else if (isBarkOnly) {
      const barkHex = isStripped ? mat.color : (mat.bark || mat.color);
      color = barkHex;
      tiles = {
        all: () => isStripped
          ? PATTERNS.logSide(barkHex, mat.color, seed, false)
          : PATTERNS.logSideSpecial(barkHex, stemAccent, logStyle, seed),
      };
    } else {
      sharedTileKey = `planks:${mat.color}`;
      tiles = { all: () => PATTERNS.planks(mat.color, seed) };
    }
  } else if (mat?.kind === 'bamboo') {
    if (name === '竹ブロック') {
      color = '#7EAA3A';
      tiles = { top: () => PATTERNS.logTop('#5E8428', '#C6B452', seed), bottom: () => PATTERNS.logTop('#5E8428', '#C6B452', seed), side: () => PATTERNS.bambooSide(seed) };
    } else {
      sharedTileKey = `planks:${mat.color}`;
      tiles = { all: () => PATTERNS.planks(mat.color, seed) };
    }
  } else if (mat?.kind === 'copper') {
    sharedTileKey = `copper:${mat.color}:${name.includes('模様') ? 'ch' : 'std'}`;
    tiles = { all: () => name.includes('模様') ? PATTERNS.chiseledStone(mat.color, seed) : PATTERNS.copper(mat.color, seed) };
  } else if (name.includes('模様入り')) {
    if (name.includes('赤い砂岩')) {
      tiles = { top: () => PATTERNS.smoothStone('#B86430', seed), bottom: () => PATTERNS.smoothStone('#B86430', seed), side: () => PATTERNS.chiseledWither('#B86430', seed) };
    } else if (name.includes('砂岩')) {
      tiles = { top: () => PATTERNS.smoothStone('#DECFA0', seed), bottom: () => PATTERNS.smoothStone('#DECFA0', seed), side: () => PATTERNS.chiseledCreeper('#DECFA0', seed) };
    } else if (name.includes('ネザーレンガ')) {
      tiles = { all: () => PATTERNS.chiseledSkull('#3B1E24', seed) };
    } else if (name.includes('ブラックストーン')) {
      tiles = { all: () => PATTERNS.chiseledPiglin('#342F38', seed) };
    } else if (name.includes('凝灰岩')) {
      tiles = { all: () => PATTERNS.chiseledTuff('#6B6E68', seed) };
    } else if (name.includes('深層岩')) {
      tiles = { all: () => PATTERNS.chiseledDeepslate('#4B4F59', seed) };
    } else if (name.includes('クォーツ')) {
      tiles = { all: () => PATTERNS.chiseledQuartz('#ECEAE3', seed) };
    } else if (name.includes('樹脂')) {
      tiles = { all: () => PATTERNS.chiseledResin('#D46624', seed) };
    } else {
      tiles = { all: () => PATTERNS.chiseledStone(color, seed) };
    }
  } else if (name.includes('ひび割れ')) {
    tiles = { all: () => PATTERNS.stoneBricks(color, seed, false, true) };
  } else if (name.includes('苔むした')) {
    tiles = { all: () => name.includes('丸石') ? PATTERNS.cobble(color, seed, true) : PATTERNS.stoneBricks(color, seed, true, false) };
  } else if (name.includes('レンガ')) {
    sharedTileKey = `sbricks:${color}`;
    tiles = { all: () => PATTERNS.stoneBricks(color, seed, false, false) };
  } else if (name.includes('タイル')) {
    sharedTileKey = `tiles:${color}`;
    tiles = { all: () => PATTERNS.deepslateTiles(color, seed) };
  } else if (name.includes('磨かれた') || name.includes('滑らかな') || name.includes('研がれた')) {
    sharedTileKey = `smooth:${color}`;
    tiles = { all: () => PATTERNS.smoothStone(color, seed) };
  } else if (name.includes('丸石')) {
    sharedTileKey = `cobble:${color}`;
    tiles = { all: () => PATTERNS.cobble(color, seed, false) };
  } else if (name.includes('コンクリート')) {
    sharedTileKey = `concrete:${color}`;
    tiles = { all: () => PATTERNS.concrete(color, seed) };
  } else if (mat?.kind === 'prismarine') {
    sharedTileKey = `prismarine:${color}`;
    tiles = { all: () => PATTERNS.prismarine(seed) };
  } else if (mat?.kind === 'sandstone') {
    sharedTileKey = `sandstone:${color}`;
    tiles = { top: () => PATTERNS.smoothStone(color, seed), bottom: () => PATTERNS.stone(color, seed, 14), side: () => PATTERNS.sandstoneSide(color, seed) };
  } else if (mat?.kind === 'metal') {
    sharedTileKey = `metal:${color}`;
    tiles = { all: () => PATTERNS.metalBlock(color, seed) };
  } else if (mat?.kind === 'gem') {
    sharedTileKey = `gem:${color}`;
    tiles = { all: () => PATTERNS.gemBlock(color, seed) };
  } else if (mat?.kind === 'speckled') {
    sharedTileKey = `speckled:${color}`;
    tiles = { all: () => PATTERNS.speckled(color, '#6B6E74', seed) };
  } else if (mat?.kind === 'obsidian') {
    tiles = { all: () => PATTERNS.obsidian(seed) };
  } else if (mat?.kind === 'dirt') {
    tiles = { all: () => PATTERNS.dirt(color, seed) };
  } else {
    sharedTileKey = `stone:${color}:${seed % 11}`;
    tiles = { all: () => PATTERNS.stone(color, seed, 18) };
  }

  return {
    id,
    name,
    category,
    color,
    shape,
    transparent,
    cutout,
    emissive,
    walkThrough,
    directional,
    interactive,
    sharedTileKey,
    tiles,
    lazy: true,
  };
}

// 旧バージョンの非公式ブロックID（赤瓦等）を公式ブロックへ安全に引き継ぐエイリアス
const LEGACY_ALIASES = {
  roof_tile: 'bricks',
  roof_tile_slab: 'bricks_slab',
  roof_tile_stairs: 'bricks_stairs',
};

const FLAT_2D_ICON_SHAPES = new Set(['cross', 'chain', 'flat_wall', 'door', 'trapdoor', 'torch']);

function loadImageUrl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

/**
 * ブラウザ側純粋JSによる ZIP/JAR 内の textures/block/*.png 抽出（外部ライブラリ不要）
 */
async function extractBlockPngsFromZipBuffer(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  let eocd = -1;
  const start = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= start; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) throw new Error('ZIP/JAR形式として読み込めませんでした');

  const count = view.getUint16(eocd + 10, true);
  let ptr = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const map = new Map(); // filename.png -> blobUrl

  for (let i = 0; i < count; i++) {
    if (ptr + 46 > bytes.length || view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOff = view.getUint32(ptr + 42, true);
    const fullName = dec.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    // Java版 (assets/minecraft/textures/block/) または Bedrock版 (textures/blocks/) に対応
    let base = null;
    if (fullName.includes('textures/block/') && fullName.endsWith('.png')) {
      base = fullName.slice(fullName.lastIndexOf('textures/block/') + 'textures/block/'.length);
    } else if (fullName.includes('textures/blocks/') && fullName.endsWith('.png')) {
      base = fullName.slice(fullName.lastIndexOf('textures/blocks/') + 'textures/blocks/'.length);
    }
    if (!base || base.includes('/')) continue;

    if (view.getUint32(localOff, true) !== 0x04034b50) continue;
    const lNameLen = view.getUint16(localOff + 26, true);
    const lExtraLen = view.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const compSlice = bytes.subarray(dataStart, dataStart + compSize);

    let pngBytes = null;
    if (method === 0) {
      pngBytes = compSlice;
    } else if (method === 8 && typeof DecompressionStream !== 'undefined') {
      try {
        const ds = new DecompressionStream('deflate-raw');
        const stream = new Blob([compSlice]).stream().pipeThrough(ds);
        pngBytes = new Uint8Array(await new Response(stream).arrayBuffer());
      } catch {
        continue;
      }
    }
    if (pngBytes) {
      const url = URL.createObjectURL(new Blob([pngBytes], { type: 'image/png' }));
      map.set(base, url);
    }
  }
  return map;
}

export class BlockRegistry {
  constructor() {
    this.atlas = new TextureAtlas();
    this.blocks = [];
    this.byId = new Map();
    this.byNameAndCat = new Map();

    // 本家テクスチャ／リソースパック状態
    this.officialEnabled = false;
    this.officialSourceName = null;
    this.officialAvailableSet = new Set();
    this.officialBlobMap = null; // ローカルZIP読込時の filename -> blobUrl
    this.imageCache = new Map(); // filename -> Promise<HTMLImageElement>
    this.textureListeners = new Set();
    this._notifyTimer = null;

    // 1. 既存プリセットを登録
    for (const def of PRESET_DEFS) {
      const b = this.register({ ...def, lazy: false });
      this.byNameAndCat.set(`${b.category}:${b.name}`, b);
    }

    // 2. 公式カタログの全ブロックを遅延登録
    for (const [catId, names] of Object.entries(OFFICIAL_BLOCK_CATALOG)) {
      for (const name of names) {
        const key = `${catId}:${name}`;
        if (this.byNameAndCat.has(key)) continue;
        const def = inferOfficialBlockDef(name, catId);
        const b = this.register(def);
        this.byNameAndCat.set(key, b);
      }
    }
  }

  onTextureUpdate(fn) {
    this.textureListeners.add(fn);
    return () => this.textureListeners.delete(fn);
  }

  scheduleTextureNotify() {
    if (this._notifyTimer) return;
    this._notifyTimer = setTimeout(() => {
      this._notifyTimer = null;
      for (const fn of this.textureListeners) fn();
    }, 60);
  }

  computeIconUrl(block) {
    const ft = block.faceTiles;
    if (!ft) return '';
    if (FLAT_2D_ICON_SHAPES.has(block.shape)) {
      return (ft.front || ft.side).dataUrl;
    }
    return buildShapeIconUrl(
      ft.side.tileCanvas,
      block.shape,
      ft.top.tileCanvas,
      (ft.front || ft.side).tileCanvas
    );
  }

  getOfficialImage(filename) {
    if (this.imageCache.has(filename)) return this.imageCache.get(filename);
    const url = this.officialBlobMap
      ? this.officialBlobMap.get(filename)
      : `/api/mc-tex/${encodeURIComponent(filename)}`;
    if (!url) return Promise.resolve(null);
    const p = loadImageUrl(url).catch(() => null);
    this.imageCache.set(filename, p);
    return p;
  }

  async applyOfficialToBlock(block) {
    if (!this.officialEnabled || !block || block.custom || block._officialApplied) return;
    const spec = resolveMinecraftTextureSpec(block.name, this.officialAvailableSet);
    if (!spec) return;
    block._officialApplied = true;

    const loadFace = async (entry) => {
      if (!entry) return null;
      const img = await this.getOfficialImage(entry.file);
      if (!img) return null;
      let overlayImg = null;
      if (entry.overlay && this.officialAvailableSet.has(entry.overlay)) {
        overlayImg = await this.getOfficialImage(entry.overlay);
      }
      const key = `mc:${entry.file}:${entry.tint || ''}:${entry.overlay || ''}:${entry.alpha ?? ''}:${entry.crop ? entry.crop.join(',') : ''}`;
      return this.atlas.applyImageToTile(key, img, {
        tint: entry.tint,
        alpha: entry.alpha,
        crop: entry.crop,
        overlayImg,
        overlayTint: entry.overlayTint,
      });
    };

    const [topT, sideT, botT, frontT] = await Promise.all([
      loadFace(spec.top),
      loadFace(spec.side),
      loadFace(spec.bottom),
      loadFace(spec.front),
    ]);

    if (!sideT && !topT) return;
    const fallback = sideT || topT;
    block.faceTiles = {
      top: topT || fallback,
      side: sideT || fallback,
      bottom: botT || topT || fallback,
      front: frontT || sideT || fallback,
    };
    block.iconUrl = this.computeIconUrl(block);
    this.scheduleTextureNotify();
  }

  /**
   * サーバー自動検出の Java版 Minecraft 公式テクスチャを有効化
   */
  async enableServerOfficialTextures(info) {
    if (!info || !info.available || !Array.isArray(info.names) || info.names.length === 0) return false;
    this.officialBlobMap = null;
    this.imageCache.clear();
    this.officialAvailableSet = new Set(info.names);
    this.officialSourceName = info.sourceName || 'Minecraft 公式テクスチャ';
    this.officialEnabled = true;

    const tasks = [];
    for (const b of this.blocks) {
      b._officialApplied = false;
      if (b._materialized) {
        tasks.push(this.applyOfficialToBlock(b));
      }
    }
    await Promise.all(tasks);
    this.scheduleTextureNotify();
    return true;
  }

  /**
   * ブラウザから選択された .jar / .zip リソースパックを読み込んで適用
   */
  async loadResourcePackFile(file) {
    const buf = await file.arrayBuffer();
    const map = await extractBlockPngsFromZipBuffer(buf);
    if (map.size === 0) {
      throw new Error('パック内に textures/block/*.png が見つかりませんでした');
    }
    if (this.officialBlobMap) {
      for (const u of this.officialBlobMap.values()) URL.revokeObjectURL(u);
    }
    this.officialBlobMap = map;
    this.imageCache.clear();
    this.officialAvailableSet = new Set(map.keys());
    this.officialSourceName = file.name;
    this.officialEnabled = true;

    const tasks = [];
    for (const b of this.blocks) {
      b._officialApplied = false;
      if (b._materialized) {
        tasks.push(this.applyOfficialToBlock(b));
      }
    }
    await Promise.all(tasks);
    this.scheduleTextureNotify();
    return map.size;
  }

  /**
   * 標準プロシージャルテクスチャへ戻す
   */
  disableOfficialTextures() {
    this.officialEnabled = false;
    for (const b of this.blocks) {
      b._officialApplied = false;
      if (b._materialized) {
        b._materialized = false;
        this.materialize(b);
      }
    }
    this.scheduleTextureNotify();
  }

  register(def) {
    const shape = def.shape || 'cube';
    const parent = (def.copyFrom && this.byId.has(def.copyFrom)) ? this.byId.get(def.copyFrom) : null;
    const color = def.color || (parent ? parent.color : '#CCCCCC');
    const transparent = def.transparent !== undefined ? Boolean(def.transparent) : Boolean(parent?.transparent);
    const emissive = def.emissive !== undefined ? Boolean(def.emissive) : Boolean(parent?.emissive);
    const isFullCube = shape === 'cube' || shape === 'pillar';

    const normalized = {
      id: def.id,
      name: def.name || def.id,
      reading: toReadingHiragana(def.name || def.id),
      color,
      rgb: hexToRgbNormalized(color),
      category: def.category || 'color',
      shape,
      isFullCube,
      transparent,
      cutout: Boolean(def.cutout),
      emissive,
      walkThrough: Boolean(def.walkThrough),
      directional: Boolean(def.directional),
      interactive: Boolean(def.interactive),
      custom: Boolean(def.custom),
      // 遅延生成用レシピ
      _def: def,
      _parent: parent,
      _materialized: false,
      faceTiles: null,
      iconUrl: null,
    };

    if (!def.lazy) {
      this.materialize(normalized);
    }

    if (this.byId.has(normalized.id)) {
      const idx = this.blocks.findIndex(b => b.id === normalized.id);
      this.blocks[idx] = normalized;
    } else {
      this.blocks.push(normalized);
    }
    this.byId.set(normalized.id, normalized);
    return normalized;
  }

  /**
   * 必要になった瞬間に1回だけテクスチャタイルをアトラスへ描き込み、形状別アイコンを生成する
   */
  materialize(block) {
    if (!block || block._materialized) return block;
    const def = block._def || {};
    const parent = block._parent;
    let topTile, sideTile, bottomTile, frontTile;

    if (parent) {
      this.materialize(parent);
      topTile = parent.faceTiles.top;
      sideTile = parent.faceTiles.side;
      bottomTile = parent.faceTiles.bottom;
      frontTile = parent.faceTiles.front || sideTile;
    } else if (def.tiles && def.tiles.all) {
      const tileKey = def.sharedTileKey || `${block.id}:all`;
      const t = this.atlas.registerTile(tileKey, def.tiles.all());
      topTile = sideTile = bottomTile = frontTile = t;
    } else if (def.tiles) {
      const prefix = def.sharedTileKey || block.id;
      topTile = this.atlas.registerTile(`${prefix}:top`, (def.tiles.top || def.tiles.side)());
      sideTile = this.atlas.registerTile(`${prefix}:side`, (def.tiles.side || def.tiles.top)());
      bottomTile = this.atlas.registerTile(`${prefix}:bottom`, (def.tiles.bottom || def.tiles.top || def.tiles.side)());
      frontTile = def.tiles.front
        ? this.atlas.registerTile(`${prefix}:front`, def.tiles.front())
        : sideTile;
    } else {
      const seed = [...block.id].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      const t = this.atlas.registerTile(`concrete:${block.color}`, PATTERNS.concrete(block.color, seed));
      topTile = sideTile = bottomTile = frontTile = t;
    }

    block.faceTiles = { top: topTile, side: sideTile, bottom: bottomTile, front: frontTile };
    block.iconUrl = this.computeIconUrl(block);
    block._materialized = true;

    if (this.officialEnabled && !block.custom && !block._officialApplied) {
      this.applyOfficialToBlock(block);
    }
    return block;
  }

  addCustomColor(name, color) {
    const baseId = 'custom_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5);
    return this.register({
      id: baseId,
      name: name.trim() || color.toUpperCase(),
      color,
      category: 'custom',
      custom: true,
      lazy: false,
    });
  }

  removeCustomBlock(id) {
    const b = this.byId.get(id);
    if (!b || !b.custom) return false;
    this.byId.delete(id);
    this.blocks = this.blocks.filter(item => item.id !== id);
    return true;
  }

  get(id) {
    if (!id) return null;
    const bar = id.indexOf('|');
    const rawBaseId = bar === -1 ? id : id.slice(0, bar);
    const baseId = LEGACY_ALIASES[rawBaseId] || rawBaseId;
    const b = this.byId.get(baseId) || null;
    if (b && !b._materialized) this.materialize(b);
    return b;
  }

  getAll() {
    return this.blocks;
  }

  getByCategory(categoryId) {
    return this.blocks.filter(b => b.category === categoryId);
  }

  search(query) {
    const rawQ = query.trim().toLowerCase();
    if (!rawQ) return [];
    const hiraQ = toReadingHiragana(rawQ);
    const matched = [];
    for (const b of this.blocks) {
      const nameLower = b.name.toLowerCase();
      const reading = b.reading || toReadingHiragana(b.name);
      const idLower = b.id.toLowerCase();

      let score = 99;
      if (nameLower === rawQ || reading === hiraQ) score = 0;
      else if (nameLower.startsWith(rawQ) || reading.startsWith(hiraQ)) score = 1;
      else if (nameLower.includes(rawQ) || reading.includes(hiraQ)) score = 2;
      else if (idLower.includes(rawQ)) score = 3;
      else continue;

      matched.push({ block: b, score });
    }
    matched.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return a.block.name.length - b.block.name.length;
    });
    return matched.map(m => m.block);
  }

  serializeCustom() {
    return this.blocks
      .filter(b => b.custom)
      .map(({ id, name, color }) => ({ id, name, color, category: 'custom', custom: true }));
  }

  loadCustom(list = []) {
    this.blocks = this.blocks.filter(b => !b.custom);
    this.byId.clear();
    for (const b of this.blocks) {
      this.byId.set(b.id, b);
    }
    for (const item of list) {
      this.register({ ...item, category: 'custom', custom: true, lazy: false });
    }
  }
}
