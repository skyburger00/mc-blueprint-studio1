/**
 * 日本語公式ブロック名 → Minecraft Java版 textures/block/*.png マッピング解決モジュール
 * - 上面 / 側面 / 底面 / 正面 の多面テクスチャ対応
 * - バイオーム着色（草・葉・水・ツタ等）および草側面オーバーレイ合成対応
 * - ハーフ・階段・フェンス・塀・ドア・トラップドア・16色・銅の4段階酸化も規則的に網羅
 */

const JP_TO_EN_COLOR = [
  ['薄灰色', 'light_gray'],
  ['青緑色', 'cyan'],
  ['赤紫色', 'magenta'],
  ['黄緑色', 'lime'],
  ['空色', 'light_blue'],
  ['黒色', 'black'],
  ['青色', 'blue'],
  ['茶色', 'brown'],
  ['灰色', 'gray'],
  ['緑色', 'green'],
  ['橙色', 'orange'],
  ['桃色', 'pink'],
  ['紫色', 'purple'],
  ['赤色', 'red'],
  ['白色', 'white'],
  ['黄色', 'yellow'],
];

const JP_TO_EN_WOOD = [
  ['ダークオーク', 'dark_oak'],
  ['ペールオーク', 'pale_oak'],
  ['マングローブ', 'mangrove'],
  ['ジャングル', 'jungle'],
  ['シラカバ', 'birch'],
  ['アカシア', 'acacia'],
  ['サクラ', 'cherry'],
  ['ポプラ', 'poplar'],
  ['トウヒ', 'spruce'],
  ['オーク', 'oak'],
  ['真紅', 'crimson'],
  ['歪んだ', 'warped'],
  ['竹', 'bamboo'],
];

function lanternSpec(file) {
  return {
    side: { file, crop: [0, 2, 6, 7] },
    top: { file, crop: [0, 9, 6, 6] },
    bottom: { file, crop: [0, 9, 6, 6] },
    front: { file, crop: [0, 2, 6, 7] },
  };
}

// 特殊な多面・固有ブロックの明示マッピング
const EXACT_SPEC = {
  '草ブロック': {
    top: { file: 'grass_block_top.png', tint: '#79C05A' },
    side: { file: 'grass_block_side.png', overlay: 'grass_block_side_overlay.png', overlayTint: '#79C05A' },
    bottom: { file: 'dirt.png' },
  },
  '土の道': { top: 'dirt_path_top.png', side: 'dirt_path_side.png', bottom: 'dirt.png' },
  '耕地': { top: 'farmland_moist.png', side: 'dirt.png', bottom: 'dirt.png' },
  'ポドゾル': { top: 'podzol_top.png', side: 'podzol_side.png', bottom: 'dirt.png' },
  '菌糸': { top: 'mycelium_top.png', side: 'mycelium_side.png', bottom: 'dirt.png' },
  '真紅のナイリウム': { top: 'crimson_nylium.png', side: 'crimson_nylium_side.png', bottom: 'netherrack.png' },
  '歪んだナイリウム': { top: 'warped_nylium.png', side: 'warped_nylium_side.png', bottom: 'netherrack.png' },
  '土': { all: 'dirt.png' },
  '粗い土': { all: 'coarse_dirt.png' },
  '根付いた土': { all: 'rooted_dirt.png' },
  '泥': { all: 'mud.png' },
  '固めた泥': { all: 'packed_mud.png' },
  '泥レンガ': { all: 'mud_bricks.png' },
  '砂': { all: 'sand.png' },
  '赤い砂': { all: 'red_sand.png' },
  '砂利': { all: 'gravel.png' },
  '怪しげな砂': { all: 'suspicious_sand_0.png' },
  '怪しげな砂利': { all: 'suspicious_gravel_0.png' },
  '粘土': { all: 'clay.png' },
  '苔ブロック': { all: 'moss_block.png' },
  '苔のカーペット': { all: 'moss_block.png' },
  '色あせた苔ブロック': { all: 'pale_moss_block.png' },
  '色あせた苔のカーペット': { all: 'pale_moss_block.png' },
  '雪ブロック': { all: 'snow.png' },
  '雪': { all: 'snow.png' },
  '粉雪': { all: 'powder_snow.png' },
  '氷': { all: 'ice.png' },
  '氷塊': { all: 'packed_ice.png' },
  '青氷': { all: 'blue_ice.png' },
  '薄氷': { all: 'frosted_ice_0.png' },
  '水': { all: { file: 'water_still.png', tint: '#3F76E4', alpha: 185 } },
  '溶岩': { all: 'lava_still.png' },
  '岩盤': { all: 'bedrock.png' },
  'ネザーラック': { all: 'netherrack.png' },
  'ソウルサンド': { all: 'soul_sand.png' },
  'ソウルソイル': { all: 'soul_soil.png' },
  'マグマブロック': { all: 'magma.png' },
  'グロウストーン': { all: 'glowstone.png' },
  'シュルームライト': { all: 'shroomlight.png' },
  'シーランタン': { all: 'sea_lantern.png' },
  'スポンジ': { all: 'sponge.png' },
  '濡れたスポンジ': { all: 'wet_sponge.png' },
  'アメジストブロック': { all: 'amethyst_block.png' },
  '芽生えたアメジスト': { all: 'budding_amethyst.png' },
  'スカルク': { all: 'sculk.png' },
  'スカルクカタリスト': { top: 'sculk_catalyst_top.png', side: 'sculk_catalyst_side.png', bottom: 'sculk_catalyst_bottom.png' },
  '鍾乳石ブロック': { all: 'dripstone_block.png' },
  '骨ブロック': { top: 'bone_block_top.png', side: 'bone_block_side.png', bottom: 'bone_block_top.png' },
  '干草の俵': { top: 'hay_block_top.png', side: 'hay_block_side.png', bottom: 'hay_block_top.png' },
  'ハニカムブロック': { all: 'honeycomb_block.png' },
  'ハチミツブロック': { top: 'honey_block_top.png', side: 'honey_block_side.png', bottom: 'honey_block_bottom.png' },
  'スライムブロック': { all: 'slime_block.png' },
  '乾燥した昆布ブロック': { top: 'dried_kelp_top.png', side: 'dried_kelp_side.png', bottom: 'dried_kelp_bottom.png' },
  '古代の残骸': { top: 'ancient_debris_top.png', side: 'ancient_debris_side.png', bottom: 'ancient_debris_top.png' },
  'スイカ': { top: 'melon_top.png', side: 'melon_side.png', bottom: 'melon_top.png' },
  'カボチャ': { top: 'pumpkin_top.png', side: 'pumpkin_side.png', bottom: 'pumpkin_top.png' },
  'くり抜かれたカボチャ': { top: 'pumpkin_top.png', side: 'pumpkin_side.png', bottom: 'pumpkin_top.png', front: 'carved_pumpkin.png' },
  'ジャック・オ・ランタン': { top: 'pumpkin_top.png', side: 'pumpkin_side.png', bottom: 'pumpkin_top.png', front: 'jack_o_lantern.png' },
  'サボテン': { top: 'cactus_top.png', side: 'cactus_side.png', bottom: 'cactus_bottom.png' },
  '茶色のキノコブロック': { all: 'brown_mushroom_block.png' },
  '赤色のキノコブロック': { all: 'red_mushroom_block.png' },
  'キノコの柄': { all: 'mushroom_stem.png' },
  'ネザーウォートブロック': { all: 'nether_wart_block.png' },
  '歪んだウォートブロック': { all: 'warped_wart_block.png' },
  '黄土色のフロッグライト': { top: 'ochre_froglight_top.png', side: 'ochre_froglight_side.png', bottom: 'ochre_froglight_top.png' },
  '真珠色のフロッグライト': { top: 'pearlescent_froglight_top.png', side: 'pearlescent_froglight_side.png', bottom: 'pearlescent_froglight_top.png' },
  '新緑色のフロッグライト': { top: 'verdant_froglight_top.png', side: 'verdant_froglight_side.png', bottom: 'verdant_froglight_top.png' },
  'ミツバチの巣': { top: 'bee_nest_top.png', side: 'bee_nest_side.png', bottom: 'bee_nest_bottom.png', front: 'bee_nest_front.png' },
  '養蜂箱': { top: 'beehive_end.png', side: 'beehive_side.png', bottom: 'beehive_end.png', front: 'beehive_front.png' },

  // 石・模様入り・柱系
  '石': { all: 'stone.png' },
  '丸石': { all: 'cobblestone.png' },
  '苔むした丸石': { all: 'mossy_cobblestone.png' },
  '石レンガ': { all: 'stone_bricks.png' },
  '苔むした石レンガ': { all: 'mossy_stone_bricks.png' },
  'ひび割れた石レンガ': { all: 'cracked_stone_bricks.png' },
  '模様入りの石レンガ': { all: 'chiseled_stone_bricks.png' },
  '滑らかな石': { all: 'smooth_stone.png' },
  '安山岩': { all: 'andesite.png' },
  '磨かれた安山岩': { all: 'polished_andesite.png' },
  '閃緑岩': { all: 'diorite.png' },
  '磨かれた閃緑岩': { all: 'polished_diorite.png' },
  '花崗岩': { all: 'granite.png' },
  '磨かれた花崗岩': { all: 'polished_granite.png' },
  '深層岩': { top: 'deepslate_top.png', side: 'deepslate.png', bottom: 'deepslate_top.png' },
  '深層岩の丸石': { all: 'cobbled_deepslate.png' },
  '磨かれた深層岩': { all: 'polished_deepslate.png' },
  '深層岩レンガ': { all: 'deepslate_bricks.png' },
  'ひび割れた深層岩レンガ': { all: 'cracked_deepslate_bricks.png' },
  '深層岩タイル': { all: 'deepslate_tiles.png' },
  'ひび割れた深層岩タイル': { all: 'cracked_deepslate_tiles.png' },
  '模様入りの深層岩': { all: 'chiseled_deepslate.png' },
  '強化された深層岩': { top: 'reinforced_deepslate_top.png', side: 'reinforced_deepslate_side.png', bottom: 'reinforced_deepslate_bottom.png' },
  '凝灰岩': { all: 'tuff.png' },
  '磨かれた凝灰岩': { all: 'polished_tuff.png' },
  '凝灰岩レンガ': { all: 'tuff_bricks.png' },
  '模様入りの凝灰岩': { top: 'chiseled_tuff_top.png', side: 'chiseled_tuff.png', bottom: 'chiseled_tuff_top.png' },
  '模様入りの凝灰岩レンガ': { top: 'chiseled_tuff_bricks_top.png', side: 'chiseled_tuff_bricks.png', bottom: 'chiseled_tuff_bricks_top.png' },
  '方解石': { all: 'calcite.png' },
  '方解石の柱': { top: ['calcite_pillar_top.png', 'calcite.png'], side: ['calcite_pillar.png', 'calcite_pillar_side.png'], bottom: ['calcite_pillar_top.png', 'calcite.png'] },
  '磨かれた方解石': { all: ['polished_calcite.png'] },
  '磨かれた方解石レンガ': { all: ['polished_calcite_bricks.png', 'calcite_bricks.png'] },
  '模様入りのソウルシェール': { all: ['chiseled_soul_shale.png', 'soul_shale.png'] },
  // 雪・氷アップデート (Java 26.4)
  '雪レンガ': { all: ['snow_bricks.png'] },
  '氷塊レンガ': { all: ['packed_ice_bricks.png', 'ice_bricks.png'] },
  '模様入りの氷塊': { all: ['chiseled_packed_ice.png', 'chiseled_ice.png'] },
  '脆い氷': { all: ['brittle_ice.png', 'brittle_ice_0.png', 'fragile_ice.png', 'frosted_ice_0.png'] },
  '氷晶': { all: ['ice_crystal.png', 'frost_crystal.png', 'icicle_crystal.png', 'ice_cluster.png'] },
  'つらら': { all: ['icicle.png', 'icicle_tip.png', 'icicle_down_tip.png', 'icicle_up_tip.png', 'pointed_ice.png'] },
  '玄武岩': { top: 'basalt_top.png', side: 'basalt_side.png', bottom: 'basalt_top.png' },
  '磨かれた玄武岩': { top: 'polished_basalt_top.png', side: 'polished_basalt_side.png', bottom: 'polished_basalt_top.png' },
  '滑らかな玄武岩': { all: 'smooth_basalt.png' },
  'ブラックストーン': { top: 'blackstone_top.png', side: 'blackstone.png', bottom: 'blackstone_top.png' },
  '磨かれたブラックストーン': { all: 'polished_blackstone.png' },
  '磨かれたブラックストーンレンガ': { all: 'polished_blackstone_bricks.png' },
  'ひび割れた磨かれたブラックストーンレンガ': { all: 'cracked_polished_blackstone_bricks.png' },
  '模様入りの磨かれたブラックストーン': { all: 'chiseled_polished_blackstone.png' },
  'きらめくブラックストーン': { all: 'gilded_blackstone.png' },
  '黒曜石': { all: 'obsidian.png' },
  '泣く黒曜石': { all: 'crying_obsidian.png' },
  'ネザーレンガ': { all: 'nether_bricks.png' },
  'ひび割れたネザーレンガ': { all: 'cracked_nether_bricks.png' },
  '模様入りのネザーレンガ': { all: 'chiseled_nether_bricks.png' },
  '赤いネザーレンガ': { all: 'red_nether_bricks.png' },
  'エンドストーン': { all: 'end_stone.png' },
  'エンドストーンレンガ': { all: 'end_stone_bricks.png' },
  'プルプァブロック': { all: 'purpur_block.png' },
  'プルプァの柱': { top: 'purpur_pillar_top.png', side: 'purpur_pillar.png', bottom: 'purpur_pillar_top.png' },
  '砂岩': { top: 'sandstone_top.png', side: 'sandstone.png', bottom: 'sandstone_bottom.png' },
  '滑らかな砂岩': { all: 'sandstone_top.png' },
  '研がれた砂岩': { top: 'sandstone_top.png', side: 'cut_sandstone.png', bottom: 'sandstone_top.png' },
  '模様入りの砂岩': { top: 'sandstone_top.png', side: 'chiseled_sandstone.png', bottom: 'sandstone_top.png' },
  '赤い砂岩': { top: 'red_sandstone_top.png', side: 'red_sandstone.png', bottom: 'red_sandstone_bottom.png' },
  '滑らかな赤い砂岩': { all: 'red_sandstone_top.png' },
  '研がれた赤い砂岩': { top: 'red_sandstone_top.png', side: 'cut_red_sandstone.png', bottom: 'red_sandstone_top.png' },
  '模様入りの赤い砂岩': { top: 'red_sandstone_top.png', side: 'chiseled_red_sandstone.png', bottom: 'red_sandstone_top.png' },
  '樹脂レンガ': { all: 'resin_bricks.png' },
  '模様入りの樹脂レンガ': { all: 'chiseled_resin_bricks.png' },
  '樹脂の塊': { all: 'resin_block.png' },
  // 硫黄・辰砂 (Java 26.3 新ブロック群)
  '硫黄': { all: 'sulfur.png' },
  '磨かれた硫黄': { all: 'polished_sulfur.png' },
  '硫黄レンガ': { all: 'sulfur_bricks.png' },
  '模様入りの硫黄': { all: 'chiseled_sulfur.png' },
  '強力な硫黄': { all: 'potent_sulfur.png' },
  '尖った硫黄': { all: 'sulfur_spike_up_tip.png' },
  '辰砂': { all: 'cinnabar.png' },
  '磨かれた辰砂': { all: 'polished_cinnabar.png' },
  '辰砂レンガ': { all: 'cinnabar_bricks.png' },
  '模様入りの辰砂': { all: 'chiseled_cinnabar.png' },

  // 建材・クォーツ・プリズマリン・鉱物ブロック
  'レンガ': { all: 'bricks.png' },
  'クォーツブロック': { top: 'quartz_block_top.png', side: 'quartz_block_side.png', bottom: 'quartz_block_bottom.png' },
  '滑らかなクォーツブロック': { all: 'quartz_block_bottom.png' },
  'クォーツレンガ': { all: 'quartz_bricks.png' },
  'クォーツの柱': { top: 'quartz_pillar_top.png', side: 'quartz_pillar.png', bottom: 'quartz_pillar_top.png' },
  '模様入りのクォーツブロック': { top: 'chiseled_quartz_block_top.png', side: 'chiseled_quartz_block.png', bottom: 'chiseled_quartz_block_top.png' },
  'プリズマリン': { all: 'prismarine.png' },
  'プリズマリンレンガ': { all: 'prismarine_bricks.png' },
  'ダークプリズマリン': { all: 'dark_prismarine.png' },
  'テラコッタ': { all: 'terracotta.png' },
  'ガラス': { all: 'glass.png' },
  'ガラス板': { all: 'glass.png' },
  '遮光ガラス': { all: 'tinted_glass.png' },
  '鉄格子': { all: 'iron_bars.png' },
  '鉄ブロック': { all: 'iron_block.png' },
  '金ブロック': { all: 'gold_block.png' },
  'ダイヤモンドブロック': { all: 'diamond_block.png' },
  'エメラルドブロック': { all: 'emerald_block.png' },
  'ラピスラズリブロック': { all: 'lapis_block.png' },
  '石炭ブロック': { all: 'coal_block.png' },
  'レッドストーンブロック': { all: 'redstone_block.png' },
  '鉄の原石ブロック': { all: 'raw_iron_block.png' },
  '金の原石ブロック': { all: 'raw_gold_block.png' },
  '銅の原石ブロック': { all: 'raw_copper_block.png' },

  // 家具・装置・装飾・その他
  '作業台': { top: 'crafting_table_top.png', side: 'crafting_table_side.png', bottom: 'oak_planks.png', front: 'crafting_table_front.png' },
  '自動作業台': { top: 'crafter_top.png', side: 'crafter_east.png', bottom: 'crafter_bottom.png', front: 'crafter_north.png' },
  'かまど': { top: 'furnace_top.png', side: 'furnace_side.png', bottom: 'furnace_top.png', front: 'furnace_front.png' },
  '溶鉱炉': { top: 'blast_furnace_top.png', side: 'blast_furnace_side.png', bottom: 'blast_furnace_top.png', front: 'blast_furnace_front.png' },
  '燻製器': { top: 'smoker_top.png', side: 'smoker_side.png', bottom: 'smoker_bottom.png', front: 'smoker_front.png' },
  '本棚': { top: 'oak_planks.png', side: 'bookshelf.png', bottom: 'oak_planks.png' },
  '模様入りの本棚': { top: 'chiseled_bookshelf_top.png', side: 'chiseled_bookshelf_side.png', bottom: 'chiseled_bookshelf_top.png', front: 'chiseled_bookshelf_occupied.png' },
  '樽': { top: 'barrel_top.png', side: 'barrel_side.png', bottom: 'barrel_bottom.png' },
  '製図台': { top: 'cartography_table_top.png', side: 'cartography_table_side1.png', bottom: 'dark_oak_planks.png' },
  '矢細工台': { top: 'fletching_table_top.png', side: 'fletching_table_side.png', bottom: 'birch_planks.png' },
  '鍛冶台': { top: 'smithing_table_top.png', side: 'smithing_table_side.png', bottom: 'smithing_table_bottom.png', front: 'smithing_table_front.png' },
  '機織り機': { top: 'loom_top.png', side: 'loom_side.png', bottom: 'loom_bottom.png', front: 'loom_front.png' },
  'ジュークボックス': { top: 'jukebox_top.png', side: 'jukebox_side.png', bottom: 'jukebox_side.png' },
  '音符ブロック': { all: 'note_block.png' },
  'TNT': { top: 'tnt_top.png', side: 'tnt_side.png', bottom: 'tnt_bottom.png' },
  '的': { top: 'target_top.png', side: 'target_side.png', bottom: 'target_top.png' },
  'オブザーバー': { top: 'observer_top.png', side: 'observer_side.png', bottom: 'observer_top.png', front: 'observer_front.png' },
  'ディスペンサー': { top: 'furnace_top.png', side: 'furnace_side.png', bottom: 'furnace_top.png', front: 'dispenser_front.png' },
  'ドロッパー': { top: 'furnace_top.png', side: 'furnace_side.png', bottom: 'furnace_top.png', front: 'dropper_front.png' },
  'ピストン': { top: 'piston_top.png', side: 'piston_side.png', bottom: 'piston_bottom.png' },
  '粘着ピストン': { top: 'piston_top_sticky.png', side: 'piston_side.png', bottom: 'piston_bottom.png' },
  'レッドストーンランプ': { all: 'redstone_lamp.png' },
  'ロードストーン': { top: 'lodestone_top.png', side: 'lodestone_side.png', bottom: 'lodestone_top.png' },
  'リスポーンアンカー': { top: 'respawn_anchor_top.png', side: 'respawn_anchor_side0.png', bottom: 'respawn_anchor_bottom.png' },
  'エンチャントテーブル': { top: 'enchanting_table_top.png', side: 'enchanting_table_side.png', bottom: 'enchanting_table_bottom.png' },
  'ビーコン': { all: 'beacon.png' },
  'ケーキ': { top: 'cake_top.png', side: 'cake_side.png', bottom: 'cake_bottom.png' },
  'モンスタースポナー': { all: 'spawner.png' },
  '試練のスポナー': { top: 'trial_spawner_top_inactive.png', side: 'trial_spawner_side_inactive.png', bottom: 'trial_spawner_bottom.png' },
  '宝物庫': { top: 'vault_top.png', side: 'vault_side_on.png', bottom: 'vault_bottom.png', front: 'vault_front_on.png' },
  'コマンドブロック': { all: 'command_block_front.png' },
  'チェーンコマンドブロック': { all: 'chain_command_block_front.png' },
  'リピートコマンドブロック': { all: 'repeating_command_block_front.png' },
  'ストラクチャーブロック': { all: 'structure_block.png' },
  'ジグソーブロック': { top: 'jigsaw_top.png', side: 'jigsaw_side.png', bottom: 'jigsaw_bottom.png' },
  '金床': { top: 'anvil_top.png', side: 'anvil.png', bottom: 'anvil.png' },
  '欠けた金床': { top: 'chipped_anvil_top.png', side: 'anvil.png', bottom: 'anvil.png' },
  '壊れかけの金床': { top: 'damaged_anvil_top.png', side: 'anvil.png', bottom: 'anvil.png' },
  '鐘': { top: 'bell_top.png', side: 'bell_side.png', bottom: 'bell_bottom.png' },
  '醸造台': { all: 'brewing_stand.png' },
  '焚き火': { top: 'campfire_fire.png', side: 'campfire_log_lit.png', bottom: 'campfire_log.png' },
  '魂の焚き火': { top: 'soul_campfire_fire.png', side: 'soul_campfire_log_lit.png', bottom: 'campfire_log.png' },
  '大釜': { top: 'cauldron_top.png', side: 'cauldron_side.png', bottom: 'cauldron_bottom.png' },
  'コンポスター': { top: 'composter_compost.png', side: 'composter_side.png', bottom: 'composter_bottom.png' },
  'ホッパー': { top: 'hopper_top.png', side: 'hopper_outside.png', bottom: 'hopper_inside.png' },
  '書見台': { top: 'lectern_top.png', side: 'lectern_sides.png', bottom: 'lectern_base.png', front: 'lectern_front.png' },
  '砥石': { top: 'grindstone_round.png', side: 'grindstone_side.png', bottom: 'grindstone_round.png' },
  '日照センサー': { top: 'daylight_detector_top.png', side: 'daylight_detector_side.png', bottom: 'daylight_detector_side.png' },
  '石切台': { top: 'stonecutter_top.png', side: 'stonecutter_side.png', bottom: 'stonecutter_bottom.png' },
  'レッドストーンリピーター': { all: 'repeater.png' },
  'レッドストーンコンパレーター': { all: 'comparator.png' },
  'レバー': { all: 'lever.png' },
  'スカルクセンサー': { top: 'sculk_sensor_top.png', side: 'sculk_sensor_side.png', bottom: 'sculk_sensor_bottom.png' },
  '調律されたスカルクセンサー': { top: 'calibrated_sculk_sensor_top.png', side: 'calibrated_sculk_sensor_input_side.png', bottom: 'sculk_sensor_bottom.png' },
  'スカルクシュリーカー': { top: 'sculk_shrieker_top.png', side: 'sculk_shrieker_side.png', bottom: 'sculk_shrieker_bottom.png' },
  'スカルクヴェイン': { all: 'sculk_vein.png' },
  'クリーキングの心臓': { top: 'creaking_heart_top_awake.png', side: 'creaking_heart_awake.png', bottom: 'creaking_heart_top_awake.png' },
  'ヘビーコア': { all: 'heavy_core.png' },
  'シュルカーボックス': { all: 'shulker_box.png' },
  'エンドポータルフレーム': { top: 'end_portal_frame_top.png', side: 'end_portal_frame_side.png', bottom: 'end_stone.png' },
  'トリップワイヤー': { all: 'tripwire.png' },
  'トリップワイヤーフック': { all: 'tripwire_hook.png' },
  '藁のベッド': { all: 'straw_bed.png' },
  '重量用感圧板': { all: 'iron_block.png' },
  '軽量用感圧板': { all: 'gold_block.png' },
  'ボタン': { all: 'stone.png' },
  'ランタン': lanternSpec('lantern.png'),
  '魂のランタン': lanternSpec('soul_lantern.png'),
  'エンドロッド': { all: 'end_rod.png' },
  '避雷針': { all: 'lightning_rod.png' },
  '植木鉢': { all: 'flower_pot.png' },
  'ドラゴンの卵': { all: 'dragon_egg.png' },
  'スニッファーの卵': { top: 'sniffer_egg_not_cracked_top.png', side: 'sniffer_egg_not_cracked_north.png', bottom: 'sniffer_egg_not_cracked_bottom.png' },
  'カメの卵': { all: 'turtle_egg.png' },
  'はしご': { all: 'ladder.png' },
  'レール': { all: 'rail.png' },
  'パワードレール': { all: 'powered_rail_on.png' },
  'ディテクターレール': { all: 'detector_rail.png' },
  'アクティベーターレール': { all: 'activator_rail.png' },
  'クモの巣': { all: 'cobweb.png' },
  '松明': { all: 'torch.png' },
  '魂の松明': { all: 'soul_torch.png' },
  'レッドストーントーチ': { all: 'redstone_torch.png' },
  '鉄の鎖': { all: 'chain.png' },
  'ネザーポータル': { all: 'nether_portal.png' },
  '炎': { all: 'fire_0.png' },
  '魂の炎': { all: 'soul_fire_0.png' },
  '足場': { top: 'scaffolding_top.png', side: 'scaffolding_side.png', bottom: 'scaffolding_bottom.png' },

  // 鉱石
  '石炭鉱石': { all: 'coal_ore.png' },
  '鉄鉱石': { all: 'iron_ore.png' },
  '銅鉱石': { all: 'copper_ore.png' },
  '金鉱石': { all: 'gold_ore.png' },
  'ラピスラズリ鉱石': { all: 'lapis_ore.png' },
  'レッドストーン鉱石': { all: 'redstone_ore.png' },
  'エメラルド鉱石': { all: 'emerald_ore.png' },
  'ダイヤモンド鉱石': { all: 'diamond_ore.png' },
  '深層石炭鉱石': { all: 'deepslate_coal_ore.png' },
  '深層鉄鉱石': { all: 'deepslate_iron_ore.png' },
  '深層銅鉱石': { all: 'deepslate_copper_ore.png' },
  '深層金鉱石': { all: 'deepslate_gold_ore.png' },
  '深層ラピスラズリ鉱石': { all: 'deepslate_lapis_ore.png' },
  '深層レッドストーン鉱石': { all: 'deepslate_redstone_ore.png' },
  '深層エメラルド鉱石': { all: 'deepslate_emerald_ore.png' },
  '深層ダイヤモンド鉱石': { all: 'deepslate_diamond_ore.png' },
  'ネザー金鉱石': { all: 'nether_gold_ore.png' },
  'ネザークォーツ鉱石': { all: 'nether_quartz_ore.png' },

  // 植物・花・葉
  'ポピー': { all: 'poppy.png' },
  'タンポポ': { all: 'dandelion.png' },
  'ヒスイラン': { all: 'blue_orchid.png' },
  'アリウム': { all: 'allium.png' },
  'ヒナソウ': { all: 'azure_bluet.png' },
  'ヤグルマギク': { all: 'cornflower.png' },
  'スズラン': { all: 'lily_of_the_valley.png' },
  'フランスギク': { all: 'oxeye_daisy.png' },
  'ウィザーローズ': { all: 'wither_rose.png' },
  'トーチフラワー': { all: 'torchflower.png' },
  '赤色のチューリップ': { all: 'red_tulip.png' },
  '橙色のチューリップ': { all: 'orange_tulip.png' },
  '白色のチューリップ': { all: 'white_tulip.png' },
  '桃色のチューリップ': { all: 'pink_tulip.png' },
  'ヒマワリ': { all: 'sunflower_front.png' },
  'ライラック': { all: 'lilac_top.png' },
  'バラの低木': { all: 'rose_bush_top.png' },
  '草': { all: { file: 'short_grass.png', tint: '#6FC248' } },
  '背の高い草': { all: { file: 'tall_grass_top.png', tint: '#6FC248' } },
  'シダ': { all: { file: 'fern.png', tint: '#6FC248' } },
  '大きなシダ': { all: { file: 'large_fern_top.png', tint: '#6FC248' } },
  '枯れ木': { all: 'dead_bush.png' },
  'サトウキビ': { all: { file: 'sugar_cane.png', tint: '#79C05A' } },
  'ツタ': { all: { file: 'vine.png', tint: '#5EB33E' } },
  'スイレンの葉': { all: { file: 'lily_pad.png', tint: '#4C9E38' } },
  '茶色のキノコ': { all: 'brown_mushroom.png' },
  '赤色のキノコ': { all: 'red_mushroom.png' },
  '真紅のキノコ': { all: 'crimson_fungus.png' },
  '歪んだキノコ': { all: 'warped_fungus.png' },
  '真紅の根': { all: 'crimson_roots.png' },
  '歪んだ根': { all: 'warped_roots.png' },
  '橙色のポプラの葉': { all: 'orange_poplar_leaves.png' },
  '赤色のポプラの葉': { all: 'red_poplar_leaves.png' },
  '黄色のポプラの葉': { all: 'yellow_poplar_leaves.png' },
  'ジャガイモ': { all: 'potatoes_stage3.png' },
  'ツツジ': { all: 'azalea_side.png' },
  '開花したツツジ': { all: 'flowering_azalea_side.png' },
  'ツツジの葉': { all: 'azalea_leaves.png' },
  '開花したツツジの葉': { all: 'flowering_azalea_leaves.png' },
  '桜色の花びら': { all: 'pink_petals.png' },
  '竹': { all: 'bamboo_stalk.png' },
  '竹ブロック': { top: 'bamboo_block_top.png', side: 'bamboo_block.png', bottom: 'bamboo_block_top.png' },
  '竹細工': { all: 'bamboo_mosaic.png' },
};

const LEAF_BIOME_TINT = {
  oak: '#5EB33E',
  spruce: '#4F8C58',
  birch: '#6FA64E',
  jungle: '#48B518',
  acacia: '#78B238',
  dark_oak: '#4B8E2C',
  mangrove: '#6FA438',
};

function findEnWood(name) {
  for (const [jp, en] of JP_TO_EN_WOOD) {
    if (name.includes(jp)) return en;
  }
  return null;
}

function findEnColor(name) {
  for (const [jp, en] of JP_TO_EN_COLOR) {
    if (name.includes(jp)) return en;
  }
  return null;
}

function getCopperPrefix(name) {
  if (name.includes('酸化した')) return 'oxidized_';
  if (name.includes('風化した')) return 'exposed_';
  if (name.includes('錆びた')) return 'weathered_';
  return '';
}

function normalizeEntry(entry, availableSet = null) {
  if (!entry) return null;
  if (Array.isArray(entry)) {
    for (const item of entry) {
      const n = normalizeEntry(item, availableSet);
      if (n && (!availableSet || availableSet.has(n.file))) return n;
    }
    return null;
  }
  return typeof entry === 'string' ? { file: entry } : entry;
}

function findFileByKeywords(availableSet, requiredWords, excludeWords = []) {
  for (const fname of availableSet) {
    if (requiredWords.every(w => fname.includes(w)) && excludeWords.every(w => !fname.includes(w))) {
      return fname;
    }
  }
  return null;
}

function hasFile(availableSet, entry) {
  if (!entry) return false;
  return availableSet.has(entry.file);
}

/**
 * ブロックの日本語名から、利用可能な公式PNGファイル仕様 { top, side, bottom, front } を返す
 * 該当ファイルが存在しない場合は null（プロシージャルにフォールバック）
 */
export function resolveMinecraftTextureSpec(name, availableSet) {
  if (!availableSet || availableSet.size === 0) return null;

  const pack = (spec) => {
    if (!spec) return null;
    if (spec.all) {
      const e = normalizeEntry(spec.all, availableSet);
      if (hasFile(availableSet, e)) return { top: e, side: e, bottom: e, front: e };
      return null;
    }
    const side = normalizeEntry(spec.side, availableSet);
    const top = normalizeEntry(spec.top, availableSet) || side;
    const bottom = normalizeEntry(spec.bottom, availableSet) || top;
    const front = normalizeEntry(spec.front, availableSet) || side;
    if (side && hasFile(availableSet, side)) {
      return {
        top: hasFile(availableSet, top) ? top : side,
        side,
        bottom: hasFile(availableSet, bottom) ? bottom : side,
        front: hasFile(availableSet, front) ? front : side,
      };
    }
    return null;
  };

  // 1. 直接一致
  if (EXACT_SPEC[name]) {
    const res = pack(EXACT_SPEC[name]);
    if (res) return res;
  }

  // 2. 虫食い石系は親の石と同じテクスチャ
  if (name.includes('虫食い')) {
    const clean = name.replace('虫食い', '');
    if (EXACT_SPEC[clean]) {
      const res = pack(EXACT_SPEC[clean]);
      if (res) return res;
    }
  }

  // 3. 銅系・避雷針・銅のランタン（錆止めされた〜 / 切り込み / 模様入り / 格子 / ドア / トラップドア / 電球）
  if (name.includes('避雷針')) {
    const pfx = getCopperPrefix(name);
    const r = pack({ all: `${pfx}lightning_rod.png` });
    if (r) return r;
  }
  if (name.includes('銅')) {
    const pfx = getCopperPrefix(name);
    if (name.includes('ランタン')) {
      const r = pack(lanternSpec(`${pfx}copper_lantern.png`));
      if (r) return r;
    }
    if (name.includes('模様入り')) {
      const r = pack({ all: `${pfx}chiseled_copper.png` });
      if (r) return r;
    }
    if (name.includes('銅格子') || name.includes('金網')) {
      const r = pack({ all: `${pfx}copper_grate.png` });
      if (r) return r;
    }
    if (name.includes('トラップドア')) {
      const r = pack({ all: `${pfx}copper_trapdoor.png` });
      if (r) return r;
    }
    if (name.includes('ドア')) {
      const r = pack({ all: `${pfx}copper_door_top.png` });
      if (r) return r;
    }
    if (name.includes('電球')) {
      const r = pack({ all: `${pfx}copper_bulb_lit.png` }) || pack({ all: `${pfx}copper_bulb.png` });
      if (r) return r;
    }
    if (name.includes('切り込み')) {
      const r = pack({ all: `${pfx}cut_copper.png` });
      if (r) return r;
    }
    if (!name.includes('原石') && !name.includes('鉱石') && !name.includes('松明') && !name.includes('鎖')) {
      const file = pfx ? `${pfx}copper.png` : 'copper_block.png';
      const r = pack({ all: file });
      if (r) return r;
    }
  }

  // 4. 木材・原木・幹・木・菌糸・葉・苗木・ドア・トラップドア・棚・看板・フェンス等
  const wood = findEnWood(name);
  if (wood) {
    const isStem = wood === 'crimson' || wood === 'warped';
    const isStripped = name.includes('剥いだ');
    const logBase = isStem
      ? (isStripped ? `stripped_${wood}_stem` : `${wood}_stem`)
      : (isStripped ? `stripped_${wood}_log` : `${wood}_log`);

    if (name.endsWith('原木') || name.endsWith('幹')) {
      const r = pack({ top: `${logBase}_top.png`, side: `${logBase}.png`, bottom: `${logBase}_top.png` });
      if (r) return r;
    }
    if (name.endsWith('の木') || name.endsWith('菌糸')) {
      const r = pack({ all: `${logBase}.png` });
      if (r) return r;
    }
    if (name.endsWith('の葉')) {
      const tint = LEAF_BIOME_TINT[wood];
      const r = pack({ all: tint ? { file: `${wood}_leaves.png`, tint } : `${wood}_leaves.png` });
      if (r) return r;
    }
    if (name.endsWith('苗木')) {
      const r = pack({ all: `${wood}_sapling.png` });
      if (r) return r;
    }
    if (name.endsWith('ドア') && !name.endsWith('トラップドア')) {
      const r = pack({ all: `${wood}_door_top.png` });
      if (r) return r;
    }
    if (name.endsWith('トラップドア')) {
      const r = pack({ all: `${wood}_trapdoor.png` });
      if (r) return r;
    }
    if (name.endsWith('棚')) {
      const r = pack({ all: `${wood}_shelf.png` });
      if (r) return r;
    }
    if (name.endsWith('吊り看板')) {
      const r = pack({ all: `${wood}_hanging_sign.png` });
      if (r) return r;
    }
    if (name.endsWith('看板')) {
      const r = pack({ all: `${wood}_sign.png` });
      if (r) return r;
    }
    if (name.includes('竹細工')) {
      const r = pack({ all: 'bamboo_mosaic.png' });
      if (r) return r;
    }
    if (name.endsWith('板材') || name.endsWith('ハーフブロック') || name.endsWith('階段') ||
        name.endsWith('フェンス') || name.endsWith('フェンスゲート') ||
        name.endsWith('ボタン') || name.endsWith('感圧板')) {
      const r = pack({ all: `${wood}_planks.png` });
      if (r) return r;
    }
  }

  // 5. 鉄ドア・鉄トラップドア
  if (name === '鉄のドア') return pack({ all: 'iron_door_top.png' });
  if (name === '鉄のトラップドア') return pack({ all: 'iron_trapdoor.png' });

  // 6. 16色ブロック系
  const enCol = findEnColor(name);
  if (enCol) {
    if (name.includes('ベッド')) {
      return pack({
        top: `${enCol}_bed_head_up.png`,
        side: `${enCol}_bed_foot_east.png`,
        bottom: 'oak_planks.png',
        front: `${enCol}_bed_foot_south.png`,
      }) || pack({ all: `${enCol}_wool.png` });
    }
    if (name.includes('彩釉テラコッタ')) return pack({ all: `${enCol}_glazed_terracotta.png` });
    if (name.includes('テラコッタ')) return pack({ all: `${enCol}_terracotta.png` });
    if (name.includes('コンクリートパウダー')) return pack({ all: `${enCol}_concrete_powder.png` });
    if (name.includes('コンクリート')) return pack({ all: `${enCol}_concrete.png` });
    if (name.includes('羊毛') || name.includes('カーペット') || name.includes('旗')) return pack({ all: `${enCol}_wool.png` });
    if (name.includes('色付きガラス')) return pack({ all: `${enCol}_stained_glass.png` });
    if (name.includes('シュルカーボックス')) return pack({ all: `${enCol}_shulker_box.png` });
  }

  // 7. ハーフブロック・階段・塀・フェンス・ボタン・感圧板は親素材から解決！
  const suffixes = ['のハーフブロック', 'の階段', 'の塀', 'のフェンス', 'のボタン', 'の感圧板'];
  for (const suf of suffixes) {
    if (name.endsWith(suf)) {
      const stem = name.slice(0, -suf.length);
      if (EXACT_SPEC[stem]) {
        const r = pack(EXACT_SPEC[stem]);
        if (r) return r;
      }
      if (EXACT_SPEC[`${stem}ブロック`]) {
        const r = pack(EXACT_SPEC[`${stem}ブロック`]);
        if (r) return r;
      }
    }
  }

  // 8. 26.4以降の新ブロック向けキーワード自動探索フォールバック（雪・氷・方解石・ソウルシェール等）
  const keywordFallbacks = [
    ['雪レンガ', ['snow', 'brick']],
    ['氷塊レンガ', ['ice', 'brick']],
    ['模様入りの氷塊', ['chiseled', 'ice']],
    ['脆い氷', ['brittle', 'ice']],
    ['氷晶', ['ice', 'crystal']],
    ['つらら', ['icicle']],
    ['方解石の柱', ['calcite', 'pillar']],
    ['磨かれた方解石レンガ', ['calcite', 'brick']],
    ['磨かれた方解石', ['polished', 'calcite']],
    ['ソウルシェール', ['soul_shale']],
  ];
  for (const [jpKey, words] of keywordFallbacks) {
    if (name.includes(jpKey)) {
      const found = findFileByKeywords(availableSet, words, ['particle']);
      if (found) return pack({ all: found });
    }
  }

  return null;
}
