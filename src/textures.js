/**
 * 16x16 マインクラフト風プロシージャル・ピクセルテクスチャ & アトラス生成器
 * 外部画像ファイル不要で、高精度なドット絵質感のブロックテクスチャと形状別アイコンを生成します。
 */

const TILE_SIZE = 16;

// 決定論的ハッシュ乱数（毎回同じ綺麗なドット模様を生成）
function hash2(x, y, seed = 0) {
  let n = Math.imul(x + 37, 374761393) + Math.imul(y + 17, 668265263) + Math.imul(seed + 13, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [200, 200, 200];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function shadeRgb(rgb, delta) {
  return [
    clampByte(rgb[0] + delta),
    clampByte(rgb[1] + delta),
    clampByte(rgb[2] + delta),
  ];
}

function mixRgb(a, b, t) {
  return [
    clampByte(a[0] + (b[0] - a[0]) * t),
    clampByte(a[1] + (b[1] - a[1]) * t),
    clampByte(a[2] + (b[2] - a[2]) * t),
  ];
}

function createTileImageData(painter) {
  const img = new ImageData(TILE_SIZE, TILE_SIZE);
  const d = img.data;
  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const [r, g, b, a = 255] = painter(x, y);
      const idx = (y * TILE_SIZE + x) * 4;
      d[idx] = clampByte(r);
      d[idx + 1] = clampByte(g);
      d[idx + 2] = clampByte(b);
      d[idx + 3] = clampByte(a);
    }
  }
  return img;
}

/**
 * 各種ブロック面パターンのペインター群
 */
const PATTERNS = {
  // 基本の石（本家マイクラ風の水平に流れる柔らかな石層ストローク）
  stone(baseHex, seed = 1, contrast = 18) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const band1 = hash2(x >> 2, y, seed);
      const band2 = hash2(((x + 2) & 15) >> 2, (y + 1) & 15, seed + 11);
      const fine = hash2(x, y, seed + 23);
      const streak = hash2(x >> 1, y >> 1, seed + 37);
      const raw = band1 * 0.40 + band2 * 0.22 + streak * 0.20 + fine * 0.18 - 0.5;
      // 本家風のやや段階的なドット陰影
      const stepped = Math.round(raw * 6) / 6;
      const v = stepped * contrast * 2.1;
      return [...shadeRgb(base, v), 255];
    };
  },

  // 丸石（トーラス空間ボロノイによる本家マイクラ風の有機的シームレス丸石＋任意で苔）
  cobble(baseHex, seed = 2, mossy = false) {
    const base = hexToRgb(baseHex);
    const mortar = shadeRgb(base, -48);
    const moss = [78, 136, 52];
    const pts = [
      [2, 2], [7, 1], [13, 2],
      [1, 6], [6, 5], [11, 6], [15, 5],
      [3, 10], [8, 9], [13, 10],
      [1, 14], [6, 13], [11, 14], [14, 13],
    ];
    return (x, y) => {
      let d1 = 999, d2 = 999, best = 0;
      for (let i = 0; i < pts.length; i++) {
        let dx = Math.abs(x - pts[i][0]);
        let dy = Math.abs(y - pts[i][1]);
        if (dx > 8) dx = 16 - dx;
        if (dy > 8) dy = 16 - dy;
        const dist = dx * dx * 0.85 + dy * dy * 1.15;
        if (dist < d1) {
          d2 = d1;
          d1 = dist;
          best = i;
        } else if (dist < d2) {
          d2 = dist;
        }
      }
      const edgeGap = Math.sqrt(d2) - Math.sqrt(d1);
      const isMortar = edgeGap < 0.52;
      const isHighlight = !isMortar && edgeGap < 1.15 && ((y - pts[best][1] + 16) % 16 > 12 || (x - pts[best][0] + 16) % 16 > 12);
      const isShadow = !isMortar && edgeGap < 1.05 && !isHighlight;

      let col;
      if (isMortar) {
        const n = (hash2(x, y, seed) - 0.5) * 14;
        col = shadeRgb(mortar, n);
      } else {
        const stoneTone = (hash2(best, 3, seed + 5) - 0.5) * 30;
        const grain = (hash2(x, y, seed + 17) - 0.5) * 16;
        const bevel = isHighlight ? 18 : isShadow ? -14 : 0;
        col = shadeRgb(base, stoneTone + grain + bevel);
      }
      if (mossy) {
        const m = hash2(x, y, seed + 53);
        const cluster = hash2(x >> 1, y >> 1, seed + 61);
        if ((isMortar && m > 0.34) || (cluster > 0.68 && m > 0.42)) {
          col = mixRgb(col, shadeRgb(moss, (m - 0.5) * 32), 0.84);
        }
      }
      return [...col, 255];
    };
  },

  // 石レンガ（本家マイクラ準拠の2段互い違い切り石＋ベベル＋任意で苔／ひび割れ）
  stoneBricks(baseHex, seed = 3, mossy = false, cracked = false) {
    const base = hexToRgb(baseHex);
    const mortar = shadeRgb(base, -46);
    const moss = [74, 132, 50];
    return (x, y) => {
      const row = y >> 3;
      const localY = y % 8;
      const seamX = row === 0 ? 7 : 15;
      const isMortar = localY === 7 || x === seamX;
      const isTopHi = localY === 0;
      const isLeftHi = ((x - seamX + 16) % 16) === 1;
      const isBotSh = localY === 6;

      let col;
      if (isMortar) {
        col = shadeRgb(mortar, (hash2(x, y, seed) - 0.5) * 12);
      } else {
        const streak = (hash2(x >> 2, y, seed + 9) - 0.5) * 18;
        const grain = (hash2(x, y, seed + 3) - 0.5) * 16;
        const bevel = (isTopHi || isLeftHi) ? 16 : isBotSh ? -14 : 0;
        col = shadeRgb(base, streak + grain + bevel);
      }

      if (cracked) {
        const isCrack =
          (x === 3 && y >= 1 && y <= 4) || (x === 4 && y >= 4 && y <= 6) ||
          (x === 11 && y >= 2 && y <= 5) || (x === 12 && y === 3) ||
          (x === 6 && y >= 9 && y <= 13) || (x === 7 && y >= 12 && y <= 14) ||
          (x === 13 && y >= 9 && y <= 11);
        if (isCrack) {
          col = shadeRgb(mortar, -16);
        }
      }

      if (mossy) {
        const m = hash2(x, y, seed + 41);
        const cl = hash2(x >> 1, y >> 1, seed + 47);
        const nearMortar = localY <= 1 || localY >= 6 || Math.abs(x - seamX) <= 1;
        if ((nearMortar && m > 0.38) || (cl > 0.72 && m > 0.45)) {
          col = mixRgb(col, shadeRgb(moss, (m - 0.5) * 30), 0.80);
        }
      }
      return [...col, 255];
    };
  },

  // 模様入り石レンガ（段差付き二重渦巻き枠）
  chiseledStone(baseHex, seed = 14) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const d = Math.min(x, y, 15 - x, 15 - y);
      const n = (hash2(x, y, seed) - 0.5) * 12;
      let delta = n;
      if (d === 0 || d === 3 || d === 6) delta -= 38;
      else if (d === 1 || d === 4 || d === 7) delta += 18;
      if ((d === 2 || d === 5) && (x === d || y === d)) delta += 10;
      return [...shadeRgb(base, delta), 255];
    };
  },

  // 模様入り砂岩（クリーパー顔レリーフ）
  chiseledCreeper(baseHex, seed = 114) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const n = (hash2(x, y, seed) - 0.5) * 10;
      if (y === 0 || y === 15 || y === 2 || y === 13) return [...shadeRgb(base, -26 + n), 255];
      const eyeL = x >= 4 && x <= 5 && y >= 5 && y <= 6;
      const eyeR = x >= 10 && x <= 11 && y >= 5 && y <= 6;
      const nose = x >= 7 && x <= 8 && y >= 7 && y <= 9;
      const mouth = (x >= 6 && x <= 9 && y >= 8 && y <= 10) || ((x === 6 || x === 9) && y === 11);
      if (eyeL || eyeR || nose || mouth) return [...shadeRgb(base, -44 + n), 255];
      if (x === 0 || x === 15) return [...shadeRgb(base, -18 + n), 255];
      return [...shadeRgb(base, 8 + n), 255];
    };
  },

  // 模様入り赤い砂岩（ウィザー紋章レリーフ）
  chiseledWither(baseHex, seed = 115) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const n = (hash2(x, y, seed) - 0.5) * 10;
      if (y === 0 || y === 15 || y === 2 || y === 13) return [...shadeRgb(base, -28 + n), 255];
      const heads = (y >= 4 && y <= 6) && ((x >= 3 && x <= 5) || (x >= 7 && x <= 8) || (x >= 10 && x <= 12));
      const spine = (x >= 7 && x <= 8 && y >= 7 && y <= 11) || (y === 8 && x >= 5 && x <= 10) || (y === 10 && x >= 6 && x <= 9);
      if (heads || spine) return [...shadeRgb(base, -42 + n), 255];
      return [...shadeRgb(base, 6 + n), 255];
    };
  },

  // 模様入りネザーレンガ（ウィザースケルトン頭蓋骨レリーフ）
  chiseledSkull(baseHex, seed = 116) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const n = (hash2(x, y, seed) - 0.5) * 10;
      const border = x === 0 || y === 0 || x === 15 || y === 15;
      if (border) return [...shadeRgb(base, -24 + n), 255];
      const cranium = x >= 4 && x <= 11 && y >= 3 && y <= 9;
      const jaw = x >= 5 && x <= 10 && y >= 10 && y <= 12;
      const eyeL = x >= 5 && x <= 6 && y >= 6 && y <= 7;
      const eyeR = x >= 9 && x <= 10 && y >= 6 && y <= 7;
      const teeth = y === 11 && (x === 6 || x === 8 || x === 9);
      if (eyeL || eyeR || teeth) return [...shadeRgb(base, -34), 255];
      if (cranium || jaw) return [...shadeRgb(base, 24 + n), 255];
      return [...shadeRgb(base, -10 + n), 255];
    };
  },

  // 模様入り磨かれたブラックストーン（ピグリン鼻レリーフ）
  chiseledPiglin(baseHex, seed = 117) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const n = (hash2(x, y, seed) - 0.5) * 12;
      const d = Math.min(x, y, 15 - x, 15 - y);
      if (d === 0 || d === 2) return [...shadeRgb(base, -26 + n), 255];
      const snout = x >= 5 && x <= 10 && y >= 6 && y <= 10;
      const nostril = (x === 6 || x === 9) && y >= 7 && y <= 9;
      if (nostril) return [...shadeRgb(base, -36), 255];
      if (snout) return [...shadeRgb(base, 26 + n), 255];
      return [...shadeRgb(base, n), 255];
    };
  },

  // 模様入り凝灰岩（古代石像の顔）
  chiseledTuff(baseHex, seed = 118) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const n = (hash2(x, y, seed) - 0.5) * 12;
      if (y === 0 || y === 15 || x === 0 || x === 15) return [...shadeRgb(base, -28 + n), 255];
      const brow = y === 4 && x >= 3 && x <= 12;
      const eyes = y >= 5 && y <= 6 && ((x >= 4 && x <= 5) || (x >= 10 && x <= 11));
      const mouth = y >= 10 && y <= 12 && x >= 4 && x <= 11 && (x % 2 === 0 || y === 10);
      if (eyes || mouth) return [...shadeRgb(base, -42), 255];
      if (brow) return [...shadeRgb(base, 20 + n), 255];
      return [...shadeRgb(base, n), 255];
    };
  },

  // 模様入り深層岩（中央ダイヤ彫り）
  chiseledDeepslate(baseHex, seed = 119) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const n = (hash2(x, y, seed) - 0.5) * 12;
      const d = Math.min(x, y, 15 - x, 15 - y);
      const md = Math.abs(x - 7.5) + Math.abs(y - 7.5);
      if (d === 0 || d === 2 || Math.round(md) === 4) return [...shadeRgb(base, -30 + n), 255];
      if (d === 1 || Math.round(md) === 3) return [...shadeRgb(base, 18 + n), 255];
      return [...shadeRgb(base, n), 255];
    };
  },

  // 模様入りクォーツ（繊細二重枠＆中央線）
  chiseledQuartz(baseHex, seed = 120) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const n = (hash2(x, y, seed) - 0.5) * 6;
      const d = Math.min(x, y, 15 - x, 15 - y);
      if (d === 0 || d === 3 || d === 5) return [...shadeRgb(base, -26 + n), 255];
      if (d === 1 || d === 4) return [...shadeRgb(base, 12 + n), 255];
      return [...shadeRgb(base, n), 255];
    };
  },

  // 模様入り樹脂レンガ（クリーキングの目）
  chiseledResin(baseHex, seed = 121) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const n = (hash2(x, y, seed) - 0.5) * 12;
      if (x === 0 || y === 0 || x === 15 || y === 15) return [...shadeRgb(base, -34), 255];
      const eye = ((x === 5 || x === 10) && y >= 5 && y <= 6) || (x === 7 && y >= 8 && y <= 9);
      if (eye) return [255, 224, 96, 255];
      return [...shadeRgb(base, (Math.min(x, y, 15 - x, 15 - y) === 2 ? -22 : 0) + n), 255];
    };
  },

  // 樹種特化原木側面（ジャングル横樹皮 / サクラ横線 / 真紅・歪んだ発光脈）
  logSideSpecial(baseHex, accentHex, style = 'normal', seed = 12) {
    const base = hexToRgb(baseHex);
    const accent = hexToRgb(accentHex);
    return (x, y) => {
      const n = hash2(x, y, seed);
      if (style === 'jungle') {
        // ジャングル原木は横向き樹皮＋苔の緑差し色
        const rowWave = (hash2(x >> 2, y, seed) - 0.5) * 32;
        const moss = hash2(x >> 1, y >> 1, seed + 29) > 0.80 ? [86, 124, 46] : null;
        if (moss) return [...mixRgb(base, moss, 0.55), 255];
        return [...shadeRgb(base, rowWave + (y % 4 === 0 ? -16 : 6)), 255];
      }
      if (style === 'cherry') {
        // サクラ原木は暗紫茶にピンクの水平節ライン
        const band = ((y === 3 && x >= 2 && x <= 7) || (y === 8 && x >= 9 && x <= 14) || (y === 12 && x >= 3 && x <= 9));
        if (band) return [...shadeRgb(accent, (n - 0.5) * 20), 255];
        return [...shadeRgb(base, (x % 3 === 0 ? -12 : 6) + (n - 0.5) * 16), 255];
      }
      if (style === 'stem') {
        // 真紅・歪んだ幹（縦にうねる明るい菌糸脈）
        const vein = Math.sin(y * 0.65 + x * 0.9) > 0.55;
        if (vein) return [...shadeRgb(accent, (n - 0.5) * 24), 255];
        return [...shadeRgb(base, (n - 0.5) * 20), 255];
      }
      return PATTERNS.logSide(baseHex, accentHex, seed, style === 'birch')(x, y);
    };
  },

  // 深層岩タイル（細かい黒タイル）
  deepslateTiles(baseHex, seed = 15) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const row = y >> 2;
      const ly = y % 4;
      const lx = (x + (row % 2) * 2) % 4;
      const n = (hash2(x, y, seed) - 0.5) * 16;
      if (ly === 0 || lx === 0) return [...shadeRgb(base, -26 + n * 0.5), 255];
      if (ly === 1) return [...shadeRgb(base, 10 + n), 255];
      return [...shadeRgb(base, n), 255];
    };
  },

  // 滑らかな石（縁付きパネル）
  smoothStone(baseHex, seed = 4) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const border = x === 0 || y === 0 || x === 15 || y === 15;
      const inner = x === 1 || y === 1 || x === 14 || y === 14;
      const grain = (hash2(x, y, seed) - 0.5) * 10;
      let delta = grain;
      if (border) delta -= 28;
      else if (inner && (x === 1 || y === 1)) delta += 14;
      else if (inner) delta -= 10;
      return [...shadeRgb(base, delta), 255];
    };
  },

  // 磨かれた石（縁付き＋微細斑点）
  polishedStone(baseHex, speckHex, seed = 16) {
    const base = hexToRgb(baseHex);
    const speck = hexToRgb(speckHex);
    return (x, y) => {
      const border = x === 0 || y === 0 || x === 15 || y === 15;
      const innerHi = (x === 1 || y === 1) && !border;
      const n = hash2(x, y, seed);
      let col = n > 0.78 ? mixRgb(base, speck, 0.45) : shadeRgb(base, (n - 0.5) * 14);
      if (border) col = shadeRgb(col, -24);
      else if (innerHi) col = shadeRgb(col, 14);
      return [...col, 255];
    };
  },

  // 斑点石（閃緑岩・花崗岩・安山岩・砂利など）
  speckled(baseHex, speckHex, seed = 5) {
    const base = hexToRgb(baseHex);
    const speck = hexToRgb(speckHex);
    return (x, y) => {
      const n = hash2(x, y, seed);
      const cluster = hash2(x >> 1, y >> 1, seed + 13);
      if (n > 0.72 || (cluster > 0.76 && n > 0.45)) {
        return [...shadeRgb(speck, (n - 0.5) * 24), 255];
      }
      return [...shadeRgb(base, (n - 0.5) * 22), 255];
    };
  },

  // 黒曜石（深い黒紫の結晶）
  obsidian(seed = 6) {
    const dark = [22, 18, 34];
    const crystal = [68, 42, 108];
    return (x, y) => {
      const n = hash2(x, y, seed);
      const streak = hash2((x + y) >> 1, y >> 1, seed + 5);
      if (streak > 0.78 && n > 0.45) {
        return [...shadeRgb(crystal, (n - 0.5) * 24), 255];
      }
      return [...shadeRgb(dark, (n - 0.5) * 18), 255];
    };
  },

  // 木材板（本家マイクラ準拠の4段横板＋立体溝＋横木目）
  planks(baseHex, seed = 10) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const plankRow = y >> 2;
      const py = y % 4;
      const seamX = [3, 11, 6, 14][plankRow];
      const afterSeam = ((x - seamX + 16) % 16) === 1;
      if (py === 3) {
        return [...shadeRgb(base, -34 + (hash2(x, y, seed) - 0.5) * 8), 255];
      }
      if (x === seamX) {
        return [...shadeRgb(base, -28 + (hash2(x, y, seed) - 0.5) * 8), 255];
      }
      const rowTint = (hash2(plankRow, 1, seed) - 0.5) * 14;
      const woodStreak = (hash2(x >> 2, y, seed + 7) - 0.5) * 20;
      const micro = (hash2(x, y, seed + 13) - 0.5) * 8;
      const bevel = (py === 0 || afterSeam) ? 14 : py === 2 ? -10 : 0;
      return [...shadeRgb(base, rowTint + woodStreak + micro + bevel), 255];
    };
  },

  // 原木の側面（本家風の縦樹皮溝／シラカバの横長黒節）
  logSide(baseHex, accentHex, seed = 12, isBirch = false) {
    const base = hexToRgb(baseHex);
    const accent = hexToRgb(accentHex);
    return (x, y) => {
      if (isBirch) {
        const n = hash2(x, y, seed);
        const isKnot =
          (y === 2 && x >= 2 && x <= 5) || (y === 3 && x >= 3 && x <= 4) ||
          (y === 6 && x >= 10 && x <= 14) || (y === 10 && x >= 5 && x <= 8) ||
          (y === 13 && x >= 1 && x <= 4) || (y === 14 && x >= 11 && x <= 13);
        if (isKnot) {
          return [...shadeRgb(accent, (n - 0.5) * 24), 255];
        }
        const streak = (hash2(x >> 1, y, seed + 9) - 0.5) * 14;
        return [...shadeRgb(base, streak + (n - 0.5) * 12), 255];
      }
      const colWave = (hash2(x, y >> 2, seed) - 0.5) * 34;
      const groove = (x % 4 === 0 && hash2(x, y >> 1, seed + 17) > 0.35) ? -22 : (x % 4 === 2 ? 10 : 0);
      const micro = (hash2(x, y, seed + 5) - 0.5) * 14;
      const col = mixRgb(base, accent, Math.max(0, Math.min(1, 0.38 + colWave / 75)));
      return [...shadeRgb(col, micro + groove), 255];
    };
  },

  // 原木の上下断面（外周樹皮＋明るい形成層＋くっきり年輪）
  logTop(barkHex, innerHex, seed = 14) {
    const bark = hexToRgb(barkHex);
    const inner = hexToRgb(innerHex);
    return (x, y) => {
      if (x === 0 || y === 0 || x === 15 || y === 15) {
        return [...shadeRgb(bark, (hash2(x, y, seed) - 0.5) * 20), 255];
      }
      if (x === 1 || y === 1 || x === 14 || y === 14) {
        return [...shadeRgb(inner, 16 + (hash2(x, y, seed + 3) - 0.5) * 10), 255];
      }
      const dx = Math.abs(x - 7.5);
      const dy = Math.abs(y - 7.5);
      const dist = Math.max(dx, dy);
      const ring = Math.floor(dist) % 2 === 0 ? -16 : 10;
      const n = (hash2(x, y, seed + 9) - 0.5) * 12;
      return [...shadeRgb(inner, ring + n), 255];
    };
  },

  // 草ブロック上面（本家マイクラ風の柔らかな芝生クラスタ）
  grassTop(baseHex, seed = 20) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const n1 = hash2(x, y, seed);
      const n2 = hash2(x >> 1, y >> 1, seed + 7);
      const blade = hash2(x, y >> 1, seed + 13);
      const delta = (n1 * 0.45 + n2 * 0.30 + blade * 0.25 - 0.5) * 40;
      return [...shadeRgb(base, delta), 255];
    };
  },

  // 草ブロック側面（本家準拠の垂れ草フリンジ＋下に落ちる影＋小石入り土）
  grassSide(grassHex, dirtHex, seed = 21) {
    const grass = hexToRgb(grassHex);
    const dirt = hexToRgb(dirtHex);
    const drops = [3, 4, 3, 2, 4, 5, 3, 4, 2, 3, 5, 4, 3, 2, 4, 3];
    return (x, y) => {
      const drop = drops[x & 15];
      const n = (hash2(x, y, seed + 3) - 0.5) * 24;
      if (y < drop) {
        const edgeShade = y === drop - 1 ? -18 : y === 0 ? 12 : 0;
        return [...shadeRgb(grass, n + edgeShade), 255];
      }
      const underShadow = y === drop ? -18 : 0;
      const pebble = hash2(x, y, seed + 17);
      if (pebble > 0.90) return [...shadeRgb([124, 122, 118], (pebble - 0.9) * 120), 255];
      const darkClod = pebble < 0.14 ? -24 : (pebble > 0.80 ? 16 : 0);
      return [...shadeRgb(dirt, n + underShadow + darkClod), 255];
    };
  },

  // 土の道（上面：黄土色の踏み固め道）
  grassPathTop(seed = 23) {
    const base = [152, 130, 74];
    return (x, y) => {
      const n1 = hash2(x, y, seed);
      const n2 = hash2(x >> 1, y >> 1, seed + 9);
      const delta = (n1 * 0.55 + n2 * 0.45 - 0.5) * 34;
      return [...shadeRgb(base, delta), 255];
    };
  },

  // 土の道側面
  grassPathSide(seed = 24) {
    const top = [152, 130, 74];
    const dirt = [134, 96, 67];
    return (x, y) => {
      const n = (hash2(x, y, seed) - 0.5) * 22;
      if (y <= 1) return [...shadeRgb(top, n), 255];
      return [...shadeRgb(dirt, n), 255];
    };
  },

  // 耕地上面（濡れた畝）
  farmlandTop(seed = 25) {
    const wet = [82, 48, 26];
    return (x, y) => {
      const groove = y % 4 === 0 ? -18 : y % 4 === 2 ? 10 : 0;
      const n = (hash2(x, y, seed) - 0.5) * 16;
      return [...shadeRgb(wet, groove + n), 255];
    };
  },

  // 土（本家風の暗い土塊＋明るい土＋灰色小石ドット）
  dirt(baseHex, seed = 22) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const n = hash2(x, y, seed);
      const cl = hash2(x >> 1, y >> 1, seed + 11);
      if (n > 0.91) return [...shadeRgb([124, 122, 118], (cl - 0.5) * 24), 255];
      const delta = (n - 0.5) * 26 + (cl - 0.5) * 20 + (n < 0.14 ? -22 : 0);
      return [...shadeRgb(base, delta), 255];
    };
  },

  // 葉っぱ（本家マイクラ Fancy 描画：立体葉クラスタ＋小さな透過の木漏れ日穴）
  leaves(baseHex, seed = 24) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const n1 = hash2(x, y, seed);
      const n2 = hash2(x >> 1, y >> 1, seed + 3);
      // さりげない木漏れ日カットアウト穴（約13%）
      const isHole = ((x * 3 + y * 5) % 7 === 0) && n1 < 0.48 && x > 0 && x < 15 && y > 0 && y < 15;
      if (isHole) return [0, 0, 0, 0];
      const isHighlight = ((x + y) % 4 === 0) && n2 > 0.52;
      const isDeep = n1 < 0.25;
      const delta = isHighlight ? 26 : isDeep ? -34 : (n1 * 0.55 + n2 * 0.45 - 0.5) * 34;
      return [...shadeRgb(base, delta), 255];
    };
  },

  // 桜の葉（ピンクの立体花びらクラスタ＋小さな透過穴）
  cherryLeaves(seed = 26) {
    const base = [240, 166, 198];
    const light = [255, 218, 236];
    const dark = [204, 114, 154];
    return (x, y) => {
      const n1 = hash2(x, y, seed);
      const n2 = hash2(x >> 1, y >> 1, seed + 7);
      const isHole = ((x * 3 + y * 5) % 8 === 0) && n1 < 0.45 && x > 0 && x < 15 && y > 0 && y < 15;
      if (isHole) return [0, 0, 0, 0];
      if (n1 > 0.72) return [...light, 255];
      if (n1 < 0.24) return [...dark, 255];
      return [...shadeRgb(base, (n2 - 0.5) * 28), 255];
    };
  },

  // 赤レンガ（本家Jappa準拠：温かみのある赤茶＋クリーム目地＋個体色ムラ）
  bricks(brickHex, mortarHex, seed = 30) {
    const brick = hexToRgb(brickHex);
    const mortar = hexToRgb(mortarHex);
    return (x, y) => {
      const row = y >> 2;
      const ly = y % 4;
      const off = (row % 2) * 4;
      const lx = (x + off) % 8;
      if (ly === 3 || lx === 7) {
        return [...shadeRgb(mortar, (hash2(x, y, seed) - 0.5) * 14), 255];
      }
      const tileVar = (hash2((x + off) >> 3, row, seed + 7) - 0.5) * 32;
      const bevel = ly === 0 ? 12 : ly === 2 ? -10 : 0;
      const grain = (hash2(x, y, seed + 13) - 0.5) * 14;
      return [...shadeRgb(brick, tileVar + bevel + grain), 255];
    };
  },

  // 砂岩側面
  sandstoneSide(baseHex, seed = 31) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const n = (hash2(x, y, seed) - 0.5) * 16;
      if (y <= 2) return [...shadeRgb(base, 12 + n * 0.6), 255];
      if (y === 3) return [...shadeRgb(base, -22), 255];
      const band = (y === 7 || y === 12) ? -14 : 0;
      return [...shadeRgb(base, band + n), 255];
    };
  },

  // クォーツの柱（縦溝）
  quartzPillarSide(seed = 32) {
    const base = [236, 233, 226];
    return (x, y) => {
      const groove = (x % 4 === 0) ? -22 : (x % 4 === 1 ? 10 : 0);
      const cap = (y === 0 || y === 15) ? -16 : 0;
      const n = (hash2(x, y, seed) - 0.5) * 8;
      return [...shadeRgb(base, groove + cap + n), 255];
    };
  },

  // プリズマリン
  prismarine(seed = 33) {
    const base = [92, 164, 152];
    const crack = [52, 108, 104];
    return (x, y) => {
      const isLine = (x % 5 === 0 && (y + x) % 3 !== 0) || (y % 5 === 0);
      const n = (hash2(x, y, seed) - 0.5) * 24;
      if (isLine) return [...shadeRgb(crack, n * 0.6), 255];
      return [...shadeRgb(base, n), 255];
    };
  },

  // 銅ブロック（切り出し銅／酸化銅）
  copper(baseHex, seed = 34) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const edge = x === 0 || y === 0 || x === 15 || y === 15 || x === 8 || y === 8;
      const rivet = (x === 2 || x === 13 || x === 6 || x === 10) && (y === 2 || y === 13 || y === 6 || y === 10);
      const n = (hash2(x, y, seed) - 0.5) * 14;
      if (edge) return [...shadeRgb(base, -28 + n * 0.5), 255];
      if (rivet) return [...shadeRgb(base, 24), 255];
      return [...shadeRgb(base, n), 255];
    };
  },

  // ガラス（本家Jappa準拠：繊細な外1pxフレーム＋斜めハイライト＋高透過クリア中央）
  glass(tintHex, alpha = 36) {
    const tint = hexToRgb(tintHex);
    const frame = mixRgb(tint, [232, 246, 255], 0.62);
    const shine = [248, 253, 255];
    return (x, y) => {
      const isOuter = x === 0 || y === 0 || x === 15 || y === 15;
      if (isOuter) return [...frame, 222];
      const isGlint =
        (x === 2 && y === 3) || (x === 3 && y === 2) ||
        (x === 4 && y === 2) ||
        (x === 12 && y === 13) || (x === 13 && y === 12);
      if (isGlint) return [...shine, 215];
      return [...tint, alpha];
    };
  },

  // 鉄格子（アルファ抜き格子）
  ironBars() {
    const iron = [126, 134, 146];
    const light = [176, 184, 196];
    const dark = [66, 72, 82];
    return (x, y) => {
      const isBarX = x === 1 || x === 2 || x === 7 || x === 8 || x === 13 || x === 14;
      const isBarY = y === 1 || y === 2 || y === 7 || y === 8 || y === 13 || y === 14;
      if (isBarX || isBarY) {
        if (x === 1 || x === 7 || x === 13 || y === 1 || y === 7 || y === 13) return [...light, 255];
        if (x === 2 || x === 8 || x === 14) return [...dark, 255];
        return [...iron, 255];
      }
      return [0, 0, 0, 0];
    };
  },

  // グロウストーン
  glowstone(seed = 33) {
    const warm = [245, 206, 108];
    const bright = [255, 246, 198];
    const dark = [152, 102, 42];
    return (x, y) => {
      const c = hash2(x >> 1, y >> 1, seed);
      const n = hash2(x, y, seed + 7);
      if (c > 0.68 || n > 0.82) return [...bright, 255];
      if (c < 0.24) return [...dark, 255];
      return [...shadeRgb(warm, (n - 0.5) * 26), 255];
    };
  },

  // シーランタン
  seaLantern(seed = 36) {
    const outer = [158, 212, 204];
    const core = [228, 252, 248];
    return (x, y) => {
      const d = Math.min(x, y, 15 - x, 15 - y);
      const n = (hash2(x, y, seed) - 0.5) * 14;
      if (d <= 1) return [...shadeRgb(outer, -16 + n), 255];
      if (d === 2 || d === 3) return [...shadeRgb(outer, 12 + n), 255];
      return [...shadeRgb(core, n * 0.5), 255];
    };
  },

  // 金属ブロック（鉄・金）
  metalBlock(baseHex, seed = 34) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const distEdge = Math.min(x, y, 15 - x, 15 - y);
      const diag = ((x + y) / 30 - 0.5) * 20;
      const n = (hash2(x, y, seed) - 0.5) * 8;
      if (distEdge === 0) return [...shadeRgb(base, -26 + n), 255];
      if (distEdge === 1) return [...shadeRgb(base, (x <= 1 || y <= 1) ? 22 : -14), 255];
      return [...shadeRgb(base, diag + n), 255];
    };
  },

  // 宝石ブロック（ダイヤ・エメラルド）
  gemBlock(baseHex, seed = 37) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const d = Math.min(x, y, 15 - x, 15 - y);
      const n = (hash2(x, y, seed) - 0.5) * 14;
      if (d === 0) return [...shadeRgb(base, -34), 255];
      if (d === 2 && (x === 2 || y === 2)) return [...shadeRgb(base, 48), 255];
      if (d === 2) return [...shadeRgb(base, -22), 255];
      if ((x === 4 && y === 4) || (x === 5 && y === 4) || (x === 4 && y === 5)) {
        return [245, 255, 255, 255];
      }
      return [...shadeRgb(base, n + (d >= 5 ? 16 : 0)), 255];
    };
  },

  // 水面表現
  water(seed = 35) {
    const base = [46, 134, 222];
    return (x, y) => {
      const wave = Math.sin((x * 0.7 + y * 0.45)) * 18;
      const n = (hash2(x, y, seed) - 0.5) * 14;
      return [...shadeRgb(base, wave + n), 175];
    };
  },

  // 氷塊
  ice(seed = 38) {
    const base = [156, 212, 248];
    return (x, y) => {
      const streak = ((x + y) % 7 === 0) ? 28 : 0;
      const n = (hash2(x, y, seed) - 0.5) * 14;
      return [...shadeRgb(base, streak + n), 205];
    };
  },

  // 溶岩（発光マグマ）
  lava(seed = 39) {
    const hot = [255, 212, 68];
    const mid = [238, 108, 28];
    const crust = [152, 42, 16];
    return (x, y) => {
      const c = hash2(x >> 1, y >> 1, seed);
      const n = hash2(x, y, seed + 5);
      if (c > 0.72) return [...shadeRgb(hot, (n - 0.5) * 24), 255];
      if (c < 0.25) return [...shadeRgb(crust, (n - 0.5) * 20), 255];
      return [...shadeRgb(mid, (n - 0.5) * 30), 255];
    };
  },

  // 本棚側面
  bookshelf(seed = 40) {
    const wood = hexToRgb('#B48A55');
    const back = [48, 36, 26];
    const bookColors = [
      [182, 48, 44], [52, 124, 184], [64, 148, 72],
      [212, 166, 56], [136, 72, 168], [198, 106, 48],
    ];
    return (x, y) => {
      if (y <= 1 || y >= 14 || y === 7 || y === 8) {
        const n = (hash2(x, y, seed) - 0.5) * 16;
        return [...shadeRgb(wood, (y === 0 || y === 7 || y === 14 ? -18 : 6) + n), 255];
      }
      const shelfRow = y < 7 ? 0 : 1;
      const bookIdx = Math.floor(x / 2);
      const col = bookColors[(bookIdx * 3 + shelfRow * 2) % bookColors.length];
      const topGap = (y === 2 || y === 9) && hash2(bookIdx, shelfRow, seed) > 0.65;
      if (topGap) return [...back, 255];
      const stripe = (y === 4 || y === 11) ? 30 : 0;
      const shade = (x % 2 === 1 ? -18 : 8) + (hash2(x, y, seed + 3) - 0.5) * 12;
      return [...shadeRgb(col, stripe + shade), 255];
    };
  },

  // 作業台上面（3x3グリッド）
  craftingTop(seed = 41) {
    const base = hexToRgb('#B6854D');
    const line = [72, 48, 24];
    return (x, y) => {
      if (x === 0 || y === 0 || x === 15 || y === 15) return [...shadeRgb(line, 12), 255];
      if (x === 5 || x === 10 || y === 5 || y === 10) return [...line, 255];
      const n = (hash2(x, y, seed) - 0.5) * 16;
      return [...shadeRgb(base, n), 255];
    };
  },

  // 作業台側面（工具モチーフ）
  craftingSide(seed = 42) {
    const wood = hexToRgb('#9C6B3B');
    const dark = [66, 42, 22];
    const iron = [182, 190, 200];
    return (x, y) => {
      if (y <= 2) return [...shadeRgb(dark, (hash2(x, y, seed) - 0.5) * 14), 255];
      if (x === 0 || x === 15 || y === 15) return [...dark, 255];
      // ノコギリ・ハンマー風の銀ドット
      const tool = (x >= 3 && x <= 5 && y >= 5 && y <= 11) || (x >= 10 && x <= 12 && y >= 5 && y <= 8);
      if (tool) return [...iron, 255];
      if (x === 11 && y >= 9 && y <= 12) return [...dark, 255];
      const n = (hash2(x, y, seed) - 0.5) * 16;
      return [...shadeRgb(wood, n), 255];
    };
  },

  // かまど正面
  furnaceFront(seed = 43) {
    const stone = hexToRgb('#848992');
    return (x, y) => {
      // 上の丸い焚き口と下の灰受け
      const topMouth = x >= 4 && x <= 11 && y >= 3 && y <= 6;
      const botMouth = x >= 4 && x <= 11 && y >= 10 && y <= 13;
      if (topMouth) {
        const glow = y >= 5 && x >= 5 && x <= 10;
        return glow ? [242, 134, 36, 255] : [32, 34, 38, 255];
      }
      if (botMouth) return [36, 38, 42, 255];
      const border = x === 0 || y === 0 || x === 15 || y === 15 || y === 8;
      const n = (hash2(x, y, seed) - 0.5) * 20;
      return [...shadeRgb(stone, (border ? -28 : 0) + n), 255];
    };
  },

  // チェスト正面
  chestFront(seed = 44) {
    const wood = hexToRgb('#A8722E');
    const border = [76, 48, 18];
    const latch = [212, 218, 224];
    return (x, y) => {
      if (x >= 7 && x <= 8 && y >= 5 && y <= 8) return [...latch, 255];
      if (x === 0 || y === 0 || x === 15 || y === 15 || y === 6) return [...border, 255];
      const n = (hash2(x, y, seed) - 0.5) * 16;
      return [...shadeRgb(wood, (y < 6 ? 10 : -4) + n), 255];
    };
  },

  // TNT側面
  tntSide(seed = 45) {
    const red = [196, 46, 36];
    const band = [238, 236, 230];
    const ink = [32, 32, 36];
    return (x, y) => {
      if (y >= 5 && y <= 10) {
        // 中央の白帯と "TNT" ドット風
        const isLetter =
          (y === 6 && (x === 2 || x === 3 || x === 4 || x === 6 || x === 9 || x === 11 || x === 12 || x === 13)) ||
          (y === 7 && (x === 3 || x === 6 || x === 7 || x === 9 || x === 12)) ||
          (y === 8 && (x === 3 || x === 6 || x === 8 || x === 9 || x === 12)) ||
          (y === 9 && (x === 3 || x === 6 || x === 9 || x === 12));
        return [...(isLetter ? ink : band), 255];
      }
      const stripe = (x % 4 === 0) ? -28 : 0;
      const n = (hash2(x, y, seed) - 0.5) * 14;
      return [...shadeRgb(red, stripe + n), 255];
    };
  },

  // カボチャ側面 & ジャック・オ・ランタン正面
  pumpkinSide(seed = 46) {
    const orange = [214, 122, 26];
    return (x, y) => {
      const rib = (x % 4 === 0) ? -26 : (x % 4 === 2 ? 12 : 0);
      const n = (hash2(x, y, seed) - 0.5) * 14;
      return [...shadeRgb(orange, rib + n), 255];
    };
  },

  jackOLanternFront(seed = 47) {
    const orange = [214, 122, 26];
    const glow = [255, 232, 112];
    return (x, y) => {
      const eyeL = x >= 3 && x <= 5 && y >= 4 && y <= 6;
      const eyeR = x >= 10 && x <= 12 && y >= 4 && y <= 6;
      const mouth = y >= 9 && y <= 12 && x >= 3 && x <= 12 && !((x === 5 || x === 9) && y === 9);
      if (eyeL || eyeR || mouth) return [...glow, 255];
      const rib = (x % 4 === 0) ? -24 : 0;
      const n = (hash2(x, y, seed) - 0.5) * 14;
      return [...shadeRgb(orange, rib + n), 255];
    };
  },

  // ドア（上部小窓透過＋下部パネル＋ドアノブ）
  door(baseHex, isIron = false, seed = 48) {
    const base = hexToRgb(baseHex);
    const frame = shadeRgb(base, -26);
    const knob = isIron ? [100, 108, 118] : [64, 52, 42];
    return (x, y) => {
      // 上部に4つの小窓穴
      const winX = (x >= 3 && x <= 6) || (x >= 9 && x <= 12);
      const winY = (y >= 2 && y <= 4) || (y >= 6 && y <= 8);
      if (winX && winY) return [0, 0, 0, 0];
      // ドアノブ
      if (x >= 12 && x <= 13 && y >= 10 && y <= 11) return [...knob, 255];
      const border = x <= 1 || x >= 14 || y === 0 || y === 15 || y === 9;
      const panel = !border && y >= 11 && y <= 13 && x >= 3 && x <= 12;
      const n = (hash2(x, y, seed) - 0.5) * 14;
      if (border) return [...shadeRgb(frame, n), 255];
      if (panel) return [...shadeRgb(base, -14 + n), 255];
      return [...shadeRgb(base, n), 255];
    };
  },

  // トラップドア（枠＋4つの小穴）
  trapdoor(baseHex, seed = 49) {
    const base = hexToRgb(baseHex);
    const frame = shadeRgb(base, -22);
    return (x, y) => {
      const holeX = (x >= 3 && x <= 6) || (x >= 9 && x <= 12);
      const holeY = (y >= 3 && y <= 6) || (y >= 9 && y <= 12);
      if (holeX && holeY) return [0, 0, 0, 0];
      const border = x <= 1 || x >= 14 || y <= 1 || y >= 14;
      const n = (hash2(x, y, seed) - 0.5) * 14;
      return [...shadeRgb(border ? frame : base, n), 255];
    };
  },

  // 松明テクスチャ（柄＋先端の炎）
  torch() {
    return (x, y) => {
      if (y <= 3) return [255, 242, 130, 255];
      if (y <= 5) return [248, 152, 40, 255];
      const n = (hash2(x, y, 71) - 0.5) * 18;
      return [...shadeRgb([134, 96, 54], n), 255];
    };
  },

  // ランタン本体（鉄枠＋温かい炎または魂の青い炎）
  lantern(isSoul = false) {
    const iron = [56, 62, 72];
    const glow = isSoul ? [84, 236, 244] : [255, 198, 76];
    const bright = isSoul ? [196, 255, 255] : [255, 244, 178];
    return (x, y) => {
      if (x <= 1 || x >= 14 || y <= 1 || y >= 14) return [...iron, 255];
      if (x >= 5 && x <= 10 && y >= 5 && y <= 10) return [...bright, 255];
      return [...glow, 255];
    };
  },

  // 鎖（アルファ抜き縦リング）
  chain() {
    const metal = [72, 80, 94];
    const hi = [126, 136, 152];
    return (x, y) => {
      const ring = ((x === 6 || x === 9) && (y % 4 !== 0)) || ((x === 7 || x === 8) && (y % 4 === 0 || y % 4 === 2));
      if (!ring) return [0, 0, 0, 0];
      return [...(x <= 7 ? hi : metal), 255];
    };
  },

  // 花（ポピー・タンポポ・青いヒスイラン）
  flower(petalHex, centerHex, style = 'poppy') {
    const petal = hexToRgb(petalHex);
    const center = hexToRgb(centerHex);
    const stem = [58, 126, 46];
    const leaf = [74, 154, 54];
    return (x, y) => {
      // 茎
      if ((x === 7 || x === 8) && y >= 7 && y <= 15) return [...stem, 255];
      // 葉
      if ((x === 5 || x === 6) && y >= 11 && y <= 13) return [...leaf, 255];
      if ((x === 9 || x === 10) && y >= 10 && y <= 12) return [...leaf, 255];
      if (style === 'dandelion') {
        if (x >= 6 && x <= 9 && y >= 4 && y <= 7) {
          return [...((x === 7 && y === 5) ? center : petal), 255];
        }
        return [0, 0, 0, 0];
      }
      if (style === 'orchid') {
        const b1 = x >= 5 && x <= 10 && y >= 2 && y <= 5;
        const b2 = x >= 4 && x <= 11 && y >= 5 && y <= 8 && (x + y) % 2 === 0;
        if (b1 || b2) return [...((x === 7 && y === 4) ? center : petal), 255];
        return [0, 0, 0, 0];
      }
      // ポピー
      const inFlower = x >= 5 && x <= 10 && y >= 3 && y <= 7 && !((x === 5 || x === 10) && (y === 3 || y === 7));
      if (inFlower) {
        const isCenter = x >= 7 && x <= 8 && y === 5;
        return [...(isCenter ? center : shadeRgb(petal, ((x + y) % 2) * 14 - 7)), 255];
      }
      return [0, 0, 0, 0];
    };
  },

  // 背の低い草（アルファ抜き）
  shortGrass(seed = 75) {
    const g1 = [72, 148, 48];
    const g2 = [98, 178, 62];
    return (x, y) => {
      if (y < 4) return [0, 0, 0, 0];
      const blade =
        (x === 3 && y >= 9) || (x === 4 && y >= 7) ||
        (x === 6 && y >= 5) || (x === 7 && y >= 6) ||
        (x === 9 && y >= 4) || (x === 10 && y >= 7) ||
        (x === 12 && y >= 8) || (x === 13 && y >= 11);
      if (!blade) return [0, 0, 0, 0];
      const n = hash2(x, y, seed);
      return [...(n > 0.5 ? g2 : g1), 255];
    };
  },

  // 羊毛（柔らかい織物・カーペット用）
  wool(baseHex, seed = 60) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const weave = ((x + y) % 2 === 0) ? 8 : -8;
      const n = (hash2(x, y, seed) - 0.5) * 18;
      return [...shadeRgb(base, weave + n), 255];
    };
  },

  // 滑らかな色コンクリート
  concrete(baseHex, seed = 50) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const n = (hash2(x, y, seed) - 0.5) * 12;
      const edge = (x === 0 || y === 0) ? 6 : (x === 15 || y === 15) ? -8 : 0;
      return [...shadeRgb(base, n + edge), 255];
    };
  },

  // 鉱石（本家1.17+準拠：石層ベース＋立体鉱脈クラスタ＋光沢ハイライト）
  ore(baseHex, oreHex, seed = 80) {
    const base = hexToRgb(baseHex);
    const ore = hexToRgb(oreHex);
    const oreHi = shadeRgb(ore, 54);
    const oreDark = shadeRgb(ore, -42);
    const clusters = [
      [3, 3], [11, 4], [5, 11], [12, 11],
    ];
    return (x, y) => {
      for (let i = 0; i < clusters.length; i++) {
        const cx = (clusters[i][0] + ((seed + i * 3) % 3) - 1);
        const cy = (clusters[i][1] + ((seed + i * 5) % 3) - 1);
        const dx = x - cx;
        const dy = y - cy;
        if ((dx === 0 && dy === 0) || (dx === 1 && dy === 0) || (dx === 0 && dy === 1) || (dx === -1 && dy === 1)) {
          if (dx === 0 && dy === 0) return [...oreHi, 255];
          if (dx === 1 || dy === 1) return [...ore, 255];
          return [...oreDark, 255];
        }
      }
      const band = hash2(x >> 2, y, seed);
      const fine = hash2(x, y, seed + 19);
      const v = (band * 0.6 + fine * 0.4 - 0.5) * 32;
      return [...shadeRgb(base, v), 255];
    };
  },

  // コンクリートパウダー・砂粒
  powder(baseHex, seed = 81) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const n = hash2(x, y, seed);
      const v = (n - 0.5) * 42;
      return [...shadeRgb(base, v), 255];
    };
  },

  // 彩釉テラコッタ（幾何学モザイク）
  glazedTerracotta(baseHex, seed = 82) {
    const base = hexToRgb(baseHex);
    const hi = shadeRgb(base, 54);
    const dark = shadeRgb(base, -46);
    const gold = mixRgb(base, [238, 212, 138], 0.55);
    return (x, y) => {
      const mx = Math.min(x, 15 - x);
      const my = Math.min(y, 15 - y);
      const ring = (mx + my) % 6;
      const n = (hash2(x, y, seed) - 0.5) * 12;
      if (ring === 0) return [...shadeRgb(dark, n), 255];
      if (ring === 1 || ring === 2) return [...shadeRgb(hi, n), 255];
      if ((x + y) % 5 === 0) return [...shadeRgb(gold, n), 255];
      return [...shadeRgb(base, n), 255];
    };
  },

  // シュルカーボックス
  shulker(baseHex, seed = 83) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const seam = y === 7 || y === 8;
      const border = x === 0 || x === 15 || y === 0 || y === 15;
      const n = (hash2(x, y, seed) - 0.5) * 14;
      if (seam) return [...shadeRgb(base, -42), 255];
      if (border) return [...shadeRgb(base, -22 + n), 255];
      return [...shadeRgb(base, (y < 7 ? 10 : -4) + n), 255];
    };
  },

  // ベッド（上部白い枕＋布団カラー）
  bed(baseHex, seed = 84) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const n = (hash2(x, y, seed) - 0.5) * 14;
      if (y <= 4) {
        const edge = x === 0 || x === 15 || y === 0 || y === 4;
        return [...shadeRgb([238, 240, 244], (edge ? -18 : 0) + n), 255];
      }
      const quilt = (y === 5 || y === 6) ? 18 : 0;
      return [...shadeRgb(base, quilt + n), 255];
    };
  },

  // 銅格子（穴あき格子キューブ）
  copperGrate(baseHex, seed = 85) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      const frame = x <= 1 || x >= 14 || y <= 1 || y >= 14 || x === 7 || x === 8 || y === 7 || y === 8;
      if (!frame) return [0, 0, 0, 0];
      const n = (hash2(x, y, seed) - 0.5) * 18;
      const bevel = (x === 0 || y === 0 || x === 7 || y === 7) ? 16 : -14;
      return [...shadeRgb(base, bevel + n), 255];
    };
  },

  // レール
  rail(accentHex = null) {
    const rail = [172, 180, 192];
    const wood = [142, 102, 58];
    const accent = accentHex ? hexToRgb(accentHex) : null;
    return (x, y) => {
      if (x === 2 || x === 3 || x === 12 || x === 13) {
        return [...(accent && (y % 4 === 1) ? accent : rail), 255];
      }
      if (y % 4 === 1 || y % 4 === 2) {
        if (accent && x >= 6 && x <= 9) return [...accent, 255];
        if (x >= 1 && x <= 14) return [...wood, 255];
      }
      return [0, 0, 0, 0];
    };
  },

  // はしご
  ladder() {
    const wood = [154, 114, 64];
    const dark = [108, 76, 40];
    return (x, y) => {
      if (x === 2 || x === 3 || x === 12 || x === 13) return [...(x % 2 === 0 ? wood : dark), 255];
      if ((y === 2 || y === 3 || y === 7 || y === 8 || y === 12 || y === 13) && x >= 2 && x <= 13) {
        return [...(y % 5 === 2 ? wood : dark), 255];
      }
      return [0, 0, 0, 0];
    };
  },

  // クモの巣
  cobweb() {
    return (x, y) => {
      const diag = Math.abs(x - y) <= 0 || Math.abs(x + y - 15) <= 0;
      const cross = x === 7 || y === 7;
      const ring = (Math.abs(x - 7.5) + Math.abs(y - 7.5)) % 4 < 0.8;
      if (diag || cross || ring) return [236, 240, 246, 225];
      return [0, 0, 0, 0];
    };
  },

  // 炎（通常・魂の炎）
  fire(isSoul = false) {
    const c1 = isSoul ? [72, 232, 244] : [255, 118, 24];
    const c2 = isSoul ? [196, 255, 255] : [255, 232, 92];
    return (x, y) => {
      const h = 4 + Math.floor(hash2(x, 0, 91) * 7);
      if (y < h) return [0, 0, 0, 0];
      if (x <= 1 || x >= 14) return [0, 0, 0, 0];
      return [...(y > 10 ? c2 : c1), 255];
    };
  },

  // ろうそく
  candle(baseHex) {
    const wax = hexToRgb(baseHex);
    return (x, y) => {
      if (y <= 2) return [255, 230, 110, 255];
      if (y === 3) return [40, 40, 44, 255];
      const edge = (x <= 2 || x >= 13) ? -22 : 0;
      return [...shadeRgb(wax, edge), 255];
    };
  },

  // カラー松明（魂・銅・レッドストーン）
  torchColored(flameHex, stickHex = '#866036') {
    const flame = hexToRgb(flameHex);
    const core = shadeRgb(flame, 70);
    const stick = hexToRgb(stickHex);
    return (x, y) => {
      if (y <= 3) return [...core, 255];
      if (y <= 5) return [...flame, 255];
      const n = (hash2(x, y, 71) - 0.5) * 18;
      return [...shadeRgb(stick, n), 255];
    };
  },

  // カラーランタン（銅・酸化銅・通常・魂）
  lanternColored(frameHex, glowHex) {
    const frame = hexToRgb(frameHex);
    const glow = hexToRgb(glowHex);
    const bright = shadeRgb(glow, 68);
    return (x, y) => {
      if (x <= 1 || x >= 14 || y <= 1 || y >= 14) return [...frame, 255];
      if (x >= 5 && x <= 10 && y >= 5 && y <= 10) return [...bright, 255];
      return [...glow, 255];
    };
  },

  // アメジスト結晶
  amethyst(seed = 86) {
    const base = [152, 92, 212];
    const bright = [222, 178, 255];
    const dark = [88, 44, 138];
    return (x, y) => {
      const n = hash2(x, y, seed);
      const facet = (x + y) % 5 === 0;
      if (facet && n > 0.4) return [...bright, 255];
      if (n < 0.22) return [...dark, 255];
      return [...shadeRgb(base, (n - 0.5) * 32), 255];
    };
  },

  // スカルク
  sculk(seed = 87) {
    const dark = [14, 34, 42];
    const star = [42, 212, 216];
    return (x, y) => {
      const n = hash2(x, y, seed);
      if (n > 0.86) return [...star, 255];
      return [...shadeRgb(dark, (n - 0.5) * 18), 255];
    };
  },

  // ネザーポータル
  netherPortal(seed = 88) {
    const p1 = [118, 36, 212];
    const p2 = [184, 92, 255];
    return (x, y) => {
      const swirl = Math.sin((x - 7.5) * 0.65) + Math.cos((y - 7.5) * 0.65);
      return [...mixRgb(p1, p2, swirl * 0.25 + 0.5), 185];
    };
  },

  // 干草の俵
  haySide(seed = 89) {
    const straw = [194, 166, 52];
    const band = [174, 44, 34];
    return (x, y) => {
      if (y === 4 || y === 11) return [...band, 255];
      const streak = (hash2(x, y >> 1, seed) - 0.5) * 34;
      return [...shadeRgb(straw, streak), 255];
    };
  },

  // スイカ
  melonSide(seed = 90) {
    const g1 = [116, 174, 42];
    const g2 = [62, 114, 28];
    return (x, y) => {
      const stripe = (x % 4 === 0 || x % 4 === 1);
      const n = (hash2(x, y, seed) - 0.5) * 20;
      return [...shadeRgb(stripe ? g2 : g1, n), 255];
    };
  },

  // 竹ブロック側面
  bambooSide(seed = 91) {
    const base = [132, 176, 58];
    return (x, y) => {
      const node = y === 5 || y === 12;
      const col = x % 4 === 0 ? -24 : x % 4 === 1 ? 14 : 0;
      const n = (hash2(x, y, seed) - 0.5) * 16;
      return [...shadeRgb(base, (node ? -28 : col) + n), 255];
    };
  },

  // スポンジ
  sponge(wet = false, seed = 92) {
    const base = wet ? [154, 152, 54] : [206, 200, 74];
    const hole = wet ? [92, 96, 36] : [142, 134, 40];
    return (x, y) => {
      const isHole = ((x % 4 === 1 || x % 4 === 2) && (y % 4 === 1 || y % 4 === 2)) && hash2(x >> 2, y >> 2, seed) > 0.3;
      const n = (hash2(x, y, seed) - 0.5) * 18;
      return [...shadeRgb(isHole ? hole : base, n), 255];
    };
  },

  // コマンドブロック
  commandBlock(baseHex, seed = 93) {
    const base = hexToRgb(baseHex);
    const panel = [72, 78, 88];
    return (x, y) => {
      if (x >= 4 && x <= 11 && y >= 4 && y <= 11) {
        if ((x === 6 && y === 6) || (x === 9 && y === 6) || (x === 7 && y === 9)) return [92, 232, 180, 255];
        return [...panel, 255];
      }
      const border = x === 0 || y === 0 || x === 15 || y === 15;
      const n = (hash2(x, y, seed) - 0.5) * 14;
      return [...shadeRgb(base, (border ? -30 : 0) + n), 255];
    };
  },

  // モンスタースポナー
  spawner() {
    const frame = [38, 54, 72];
    const glow = [68, 174, 212];
    return (x, y) => {
      const edge = x <= 1 || x >= 14 || y <= 1 || y >= 14 || x === 7 || x === 8 || y === 7 || y === 8;
      if (edge) return [...((x + y) % 5 === 0 ? glow : frame), 255];
      return [0, 0, 0, 0];
    };
  },

  // 苗木（アルファ抜き）
  sapling(leafHex, trunkHex = '#6F5534', seed = 94) {
    const leaf = hexToRgb(leafHex);
    const trunk = hexToRgb(trunkHex);
    return (x, y) => {
      if ((x === 7 || x === 8) && y >= 9) return [...trunk, 255];
      const dx = x - 7.5, dy = y - 6;
      if (dx * dx + dy * dy <= 22 && y >= 2 && y <= 10) {
        const n = (hash2(x, y, seed) - 0.5) * 34;
        return [...shadeRgb(leaf, n), 255];
      }
      return [0, 0, 0, 0];
    };
  },

  // サンゴ / 芽（アルファ抜き）
  coral(baseHex, seed = 95) {
    const base = hexToRgb(baseHex);
    return (x, y) => {
      if (y < 4) return [0, 0, 0, 0];
      const branch =
        (x >= 6 && x <= 9 && y >= 10) ||
        ((x === 4 || x === 5) && y >= 6 && y <= 11) ||
        ((x === 10 || x === 11) && y >= 5 && y <= 11) ||
        ((x === 7 || x === 8) && y >= 4 && y <= 11);
      if (!branch) return [0, 0, 0, 0];
      const n = (hash2(x, y, seed) - 0.5) * 30;
      return [...shadeRgb(base, n), 255];
    };
  },

  // キノコ（アルファ抜き）
  mushroom(capHex, stemHex = '#D8CFC0', seed = 96) {
    const cap = hexToRgb(capHex);
    const stem = hexToRgb(stemHex);
    return (x, y) => {
      if ((x === 7 || x === 8) && y >= 10 && y <= 15) return [...stem, 255];
      if (x >= 4 && x <= 11 && y >= 6 && y <= 10 && !((x === 4 || x === 11) && y === 6)) {
        const spot = (x === 6 && y === 7) || (x === 9 && y === 8);
        return [...(spot ? [245, 240, 232] : shadeRgb(cap, (hash2(x, y, seed) - 0.5) * 18)), 255];
      }
      return [0, 0, 0, 0];
    };
  },

  // モブの頭・クリーパーなど
  mobHead(baseHex, eyeHex = '#181A1E', seed = 97) {
    const base = hexToRgb(baseHex);
    const eye = hexToRgb(eyeHex);
    return (x, y) => {
      const eyeL = x >= 3 && x <= 5 && y >= 5 && y <= 7;
      const eyeR = x >= 10 && x <= 12 && y >= 5 && y <= 7;
      const mouth = x >= 6 && x <= 9 && y >= 9 && y <= 12;
      if (eyeL || eyeR || mouth) return [...eye, 255];
      const n = (hash2(x, y, seed) - 0.5) * 24;
      return [...shadeRgb(base, n), 255];
    };
  },

  // 的ブロック
  targetBlock() {
    return (x, y) => {
      const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      const isRed = d < 1.8 || (d >= 3.5 && d < 5.3) || d >= 6.8;
      return [...(isRed ? [208, 46, 38] : [242, 236, 224]), 255];
    };
  },

  // ケーキ上面
  cakeTop() {
    return (x, y) => {
      const berry = (x === 4 && y === 4) || (x === 11 && y === 5) || (x === 6 && y === 10) || (x === 11 && y === 11);
      if (berry) return [214, 42, 42, 255];
      return [244, 240, 234, 255];
    };
  },
};

/**
 * マインクラフトのインベントリ風 3D斜めアイソメトリック・キューブアイコン (36x36) を生成
 * 上面・左側面・右正面が同時に見えるため、原木・草・作業台・かまど・模様入りが一目で判別できる！
 */
export function buildIsoCubeIconUrl(topCanvas, sideCanvas, frontCanvas = sideCanvas, heightRatio = 1.0) {
  const size = 36;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  // アフィン変換で上面・左面・右面を描画
  const cx = 18;
  const dx = 14; // X半幅
  const dy = 7;  // Y傾き
  const fullH = 16;
  const h = Math.max(4, Math.round(fullH * heightRatio));
  const topY = 3 + (fullH - h);

  // 1. 上面（最も明るい）
  ctx.save();
  ctx.setTransform(dx / 16, dy / 16, -dx / 16, dy / 16, cx, topY);
  ctx.drawImage(topCanvas, 0, 0, 16, 16);
  ctx.restore();

  // 2. 左面（透過を保ったままやや暗め）
  ctx.save();
  ctx.filter = 'brightness(0.84)';
  ctx.setTransform(dx / 16, dy / 16, 0, h / 16, cx - dx, topY + dy);
  ctx.drawImage(sideCanvas, 0, Math.round(16 * (1 - heightRatio)), 16, Math.max(2, Math.round(16 * heightRatio)), 0, 0, 16, 16);
  ctx.restore();

  // 3. 右面（正面・透過を保ったままさらに少し陰影）
  ctx.save();
  ctx.filter = 'brightness(0.70)';
  ctx.setTransform(dx / 16, -dy / 16, 0, h / 16, cx, topY + dy * 2);
  ctx.drawImage(frontCanvas, 0, Math.round(16 * (1 - heightRatio)), 16, Math.max(2, Math.round(16 * heightRatio)), 0, 0, 16, 16);
  ctx.restore();

  return c.toDataURL('image/png');
}

/**
 * 形状が一目で分かる 36x36 ピクセルアート・ミニチュアアイコンを生成
 */
export function buildShapeIconUrl(tileCanvas, shape, topCanvas = tileCanvas, frontCanvas = tileCanvas) {
  if (shape === 'cube' || shape === 'pillar' || shape === 'path') {
    return buildIsoCubeIconUrl(topCanvas, tileCanvas, frontCanvas, shape === 'path' ? 0.9 : 1.0);
  }
  if (shape === 'slab') {
    return buildIsoCubeIconUrl(topCanvas, tileCanvas, frontCanvas, 0.5);
  }

  const size = 36;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  if (shape === 'stairs') {
    // 立体感のあるL字階段アイコン
    ctx.drawImage(tileCanvas, 0, 8, 16, 8, 3, 18, 30, 15);
    ctx.drawImage(tileCanvas, 8, 0, 8, 8, 18, 3, 15, 15);
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.fillRect(18, 3, 15, 3);
    ctx.fillRect(3, 18, 15, 3);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.moveTo(3.5, 32.5);
    ctx.lineTo(32.5, 32.5);
    ctx.lineTo(32.5, 3.5);
    ctx.lineTo(18.5, 3.5);
    ctx.lineTo(18.5, 18.5);
    ctx.lineTo(3.5, 18.5);
    ctx.closePath();
    ctx.stroke();
  } else if (shape === 'fence') {
    ctx.drawImage(tileCanvas, 0, 0, 16, 16, 4, 3, 8, 30);
    ctx.drawImage(tileCanvas, 0, 0, 16, 16, 24, 3, 8, 30);
    ctx.drawImage(tileCanvas, 0, 4, 16, 6, 12, 9, 12, 6);
    ctx.drawImage(tileCanvas, 0, 8, 16, 6, 12, 20, 12, 6);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.strokeRect(4.5, 3.5, 7, 29);
    ctx.strokeRect(24.5, 3.5, 7, 29);
  } else if (shape === 'fence_gate') {
    ctx.drawImage(tileCanvas, 0, 0, 16, 16, 3, 6, 6, 26);
    ctx.drawImage(tileCanvas, 0, 0, 16, 16, 27, 6, 6, 26);
    ctx.drawImage(tileCanvas, 0, 4, 16, 10, 9, 10, 18, 16);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(17, 10, 2, 16);
  } else if (shape === 'wall') {
    ctx.drawImage(tileCanvas, 0, 2, 16, 14, 2, 12, 32, 22);
    ctx.drawImage(tileCanvas, 0, 0, 16, 16, 10, 4, 16, 30);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.strokeRect(10.5, 4.5, 15, 29);
  } else if (shape === 'pane') {
    ctx.drawImage(tileCanvas, 0, 0, 16, 16, 10, 2, 16, 32);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.strokeRect(10.5, 2.5, 15, 31);
  } else if (shape === 'carpet') {
    ctx.drawImage(tileCanvas, 0, 10, 16, 6, 2, 24, 32, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(2, 24, 32, 2);
  } else if (shape === 'torch') {
    ctx.drawImage(tileCanvas, 0, 0, 16, 16, 2, 2, 32, 32);
  } else if (shape === 'lantern') {
    ctx.fillStyle = '#475569';
    ctx.fillRect(15, 2, 6, 5);
    ctx.fillRect(11, 7, 14, 3);
    ctx.drawImage(tileCanvas, 0, 0, 16, 16, 9, 10, 18, 20);
    ctx.fillStyle = '#334155';
    ctx.fillRect(9, 29, 18, 4);
  } else if (shape === 'button') {
    ctx.drawImage(tileCanvas, 0, 0, 16, 16, 10, 14, 16, 9);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.strokeRect(10.5, 14.5, 15, 8);
  } else if (shape === 'pressure_plate') {
    ctx.drawImage(tileCanvas, 0, 8, 16, 8, 4, 24, 28, 7);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.strokeRect(4.5, 24.5, 27, 6);
  } else if (shape === 'sign') {
    ctx.drawImage(tileCanvas, 0, 0, 16, 16, 3, 5, 30, 15);
    ctx.drawImage(tileCanvas, 6, 0, 4, 16, 16, 20, 4, 13);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.strokeRect(3.5, 5.5, 29, 14);
  } else if (shape === 'bed') {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(3, 15, 10, 9);
    ctx.drawImage(tileCanvas, 0, 6, 16, 10, 13, 15, 20, 9);
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(3, 24, 4, 7);
    ctx.fillRect(29, 24, 4, 7);
  } else if (shape === 'banner') {
    ctx.fillStyle = '#9c6b3b';
    ctx.fillRect(16, 3, 4, 30);
    ctx.drawImage(tileCanvas, 0, 0, 16, 16, 10, 4, 16, 24);
  } else if (shape === 'candle') {
    ctx.drawImage(tileCanvas, 4, 4, 8, 12, 13, 13, 10, 18);
    ctx.fillStyle = '#ffbb33';
    ctx.fillRect(16, 6, 4, 6);
  } else if (shape === 'head') {
    ctx.drawImage(tileCanvas, 0, 0, 16, 16, 8, 8, 20, 20);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.strokeRect(8.5, 8.5, 19, 19);
  } else if (shape === 'rod') {
    ctx.drawImage(tileCanvas, 6, 0, 4, 16, 15, 3, 6, 30);
  } else {
    ctx.drawImage(tileCanvas, 0, 0, 16, 16, 2, 2, 32, 32);
  }

  return c.toDataURL('image/png');
}

/**
 * テクスチャアトラス管理クラス
 * すべてのブロック面テクスチャを1枚のキャンバス (16x32 = 最大512タイル) に配置し、
 * UV矩形とアイコン用DataURLを提供する
 */
export class TextureAtlas {
  constructor() {
    this.cols = 64;
    this.rows = 32; // 最大2,048タイル (1024x512px)
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.cols * TILE_SIZE;
    this.canvas.height = this.rows * TILE_SIZE;
    this.ctx = this.canvas.getContext('2d');
    this.tiles = new Map(); // tileKey -> { index, u0, v0, u1, v1, dataUrl, tileCanvas }
    this.nextIndex = 0;
    this.version = 0;
  }

  registerTile(tileKey, painter) {
    if (this.tiles.has(tileKey)) {
      return this.tiles.get(tileKey);
    }
    const maxTiles = this.cols * this.rows;
    const index = this.nextIndex < maxTiles ? this.nextIndex++ : (maxTiles - 1);
    const col = index % this.cols;
    const row = Math.floor(index / this.cols);
    const imgData = createTileImageData(painter);

    this.ctx.putImageData(imgData, col * TILE_SIZE, row * TILE_SIZE);

    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = TILE_SIZE;
    tileCanvas.height = TILE_SIZE;
    tileCanvas.getContext('2d').putImageData(imgData, 0, 0);
    const dataUrl = tileCanvas.toDataURL('image/png');

    // ピクセル境界のにじみ防止に微小インセットを入れる
    const eps = 0.001;
    const info = {
      index,
      u0: (col + eps) / this.cols,
      v0: (row + eps) / this.rows,
      u1: (col + 1 - eps) / this.cols,
      v1: (row + 1 - eps) / this.rows,
      dataUrl,
      tileCanvas,
    };
    this.tiles.set(tileKey, info);
    this.version++;
    return info;
  }

  /**
   * 外部PNG（本家Minecraftテクスチャ / リソースパック）でタイルを登録またはインプレース更新
   * - アニメーションPNG（縦長 16x16N）は先頭正方形フレームのみ自動切出し
   * - バイオーム着色(tint)・草側面オーバーレイ合成(overlayImg + overlayTint)対応
   */
  applyImageToTile(tileKey, img, options = {}) {
    const tmp = document.createElement('canvas');
    tmp.width = TILE_SIZE;
    tmp.height = TILE_SIZE;
    const tctx = tmp.getContext('2d');
    tctx.imageSmoothingEnabled = false;

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    const frameSize = Math.min(srcW, srcH);
    if (options.crop && Array.isArray(options.crop)) {
      const [cx, cy, cw, ch] = options.crop;
      const scale = frameSize / 16;
      tctx.drawImage(
        img,
        cx * scale, cy * scale, cw * scale, ch * scale,
        0, 0, TILE_SIZE, TILE_SIZE
      );
    } else {
      tctx.drawImage(img, 0, 0, frameSize, frameSize, 0, 0, TILE_SIZE, TILE_SIZE);
    }

    if (options.tint || options.alpha !== undefined) {
      const imgData = tctx.getImageData(0, 0, TILE_SIZE, TILE_SIZE);
      const d = imgData.data;
      const tintRgb = options.tint ? hexToRgb(options.tint) : null;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        if (tintRgb) {
          d[i] = clampByte((d[i] * tintRgb[0]) / 255);
          d[i + 1] = clampByte((d[i + 1] * tintRgb[1]) / 255);
          d[i + 2] = clampByte((d[i + 2] * tintRgb[2]) / 255);
        }
        if (options.alpha !== undefined) {
          d[i + 3] = Math.min(d[i + 3], options.alpha);
        }
      }
      tctx.putImageData(imgData, 0, 0);
    }

    if (options.overlayImg) {
      const ov = document.createElement('canvas');
      ov.width = TILE_SIZE;
      ov.height = TILE_SIZE;
      const octx = ov.getContext('2d');
      octx.imageSmoothingEnabled = false;
      const ow = options.overlayImg.naturalWidth || options.overlayImg.width;
      const oh = options.overlayImg.naturalHeight || options.overlayImg.height;
      const of = Math.min(ow, oh);
      octx.drawImage(options.overlayImg, 0, 0, of, of, 0, 0, TILE_SIZE, TILE_SIZE);
      if (options.overlayTint) {
        const od = octx.getImageData(0, 0, TILE_SIZE, TILE_SIZE);
        const rgb = hexToRgb(options.overlayTint);
        for (let i = 0; i < od.data.length; i += 4) {
          if (od.data[i + 3] === 0) continue;
          od.data[i] = clampByte((od.data[i] * rgb[0]) / 255);
          od.data[i + 1] = clampByte((od.data[i + 1] * rgb[1]) / 255);
          od.data[i + 2] = clampByte((od.data[i + 2] * rgb[2]) / 255);
        }
        octx.putImageData(od, 0, 0);
      }
      tctx.drawImage(ov, 0, 0);
    }

    let info = this.tiles.get(tileKey);
    if (!info) {
      const maxTiles = this.cols * this.rows;
      const index = this.nextIndex < maxTiles ? this.nextIndex++ : (maxTiles - 1);
      const col = index % this.cols;
      const row = Math.floor(index / this.cols);
      const eps = 0.001;
      info = {
        index,
        u0: (col + eps) / this.cols,
        v0: (row + eps) / this.rows,
        u1: (col + 1 - eps) / this.cols,
        v1: (row + 1 - eps) / this.rows,
        dataUrl: '',
        tileCanvas: document.createElement('canvas'),
      };
      info.tileCanvas.width = TILE_SIZE;
      info.tileCanvas.height = TILE_SIZE;
      this.tiles.set(tileKey, info);
    }

    const col = info.index % this.cols;
    const row = Math.floor(info.index / this.cols);
    this.ctx.clearRect(col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    this.ctx.drawImage(tmp, col * TILE_SIZE, row * TILE_SIZE);

    const ic = info.tileCanvas.getContext('2d');
    ic.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
    ic.drawImage(tmp, 0, 0);
    info.dataUrl = info.tileCanvas.toDataURL('image/png');
    this.version++;
    return info;
  }

  getTile(tileKey) {
    return this.tiles.get(tileKey) || null;
  }
}

export { PATTERNS };
