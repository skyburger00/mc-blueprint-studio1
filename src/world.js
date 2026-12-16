/**
 * ボクセルワールドデータ・ブロック状態（向き/上下/開閉）・Undo/Redo・対称配置・資材カウント管理
 *
 * ブロック値フォーマット（既存JSON/LocalStorageと完全後方互換）:
 *   通常ブロック: "stone_bricks"
 *   状態付きブロック: "oak_stairs|f=n,h=bottom" / "oak_slab|h=top" / "oak_door|f=s,o=1"
 *   - f: facing ('n' | 's' | 'e' | 'w')
 *   - h: half ('bottom' | 'top' | 'double')
 *   - a: axis ('y' | 'x' | 'z')
 *   - o: open ('0' | '1')
 */

export const WORLD_SIZE = 64; // X, Z: 0..63
export const WORLD_HEIGHT = 64; // Y: 0..63

export function keyOf(x, y, z) {
  return `${x},${y},${z}`;
}

export function parseKey(key) {
  const parts = key.split(',');
  return [Number(parts[0]), Number(parts[1]), Number(parts[2])];
}

export function getBaseBlockId(val) {
  if (!val || typeof val !== 'string') return null;
  const bar = val.indexOf('|');
  return bar === -1 ? val : val.slice(0, bar);
}

export function parseBlockVal(val) {
  if (!val || typeof val !== 'string') return null;
  const bar = val.indexOf('|');
  if (bar === -1) {
    return { id: val, meta: {} };
  }
  const id = val.slice(0, bar);
  const meta = {};
  const parts = val.slice(bar + 1).split(',');
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq > 0) {
      meta[part.slice(0, eq)] = part.slice(eq + 1);
    }
  }
  return { id, meta };
}

export function formatBlockVal(id, meta = null) {
  if (!id) return null;
  if (!meta) return id;
  const keys = Object.keys(meta).filter(k => meta[k] !== undefined && meta[k] !== null && meta[k] !== '');
  if (keys.length === 0) return id;
  keys.sort();
  const encoded = keys.map(k => `${k}=${meta[k]}`).join(',');
  return `${id}|${encoded}`;
}

export function mirrorBlockVal(val, flipX = false, flipZ = false) {
  if (!val || (!flipX && !flipZ)) return val;
  const parsed = parseBlockVal(val);
  if (!parsed || !parsed.meta || !parsed.meta.f) return val;
  let f = parsed.meta.f;
  if (flipX) {
    if (f === 'e') f = 'w';
    else if (f === 'w') f = 'e';
  }
  if (flipZ) {
    if (f === 'n') f = 's';
    else if (f === 's') f = 'n';
  }
  if (f === parsed.meta.f) return val;
  return formatBlockVal(parsed.id, { ...parsed.meta, f });
}

export class VoxelWorld {
  constructor(size = WORLD_SIZE, height = WORLD_HEIGHT) {
    this.size = size;
    this.height = height;
    this.blocks = new Map(); // "x,y,z" -> blockVal ("id" or "id|k=v,...")
    this.undoStack = [];
    this.redoStack = [];
    this.maxHistory = 100;
    this.listeners = new Set();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emitChange() {
    for (const fn of this.listeners) fn();
  }

  inBounds(x, y, z) {
    return (
      Number.isInteger(x) &&
      Number.isInteger(y) &&
      Number.isInteger(z) &&
      x >= 0 && x < this.size &&
      y >= 0 && y < this.height &&
      z >= 0 && z < this.size
    );
  }

  get(x, y, z) {
    if (!this.inBounds(x, y, z)) return null;
    return this.blocks.get(keyOf(x, y, z)) || null;
  }

  getParsed(x, y, z) {
    const raw = this.get(x, y, z);
    return raw ? parseBlockVal(raw) : null;
  }

  has(x, y, z) {
    return this.get(x, y, z) !== null;
  }

  /**
   * 複数ブロック変更を1つのUndo単位として適用する
   * @param {Array<{x:number, y:number, z:number, blockId:string|null}>} changes
   */
  applyChanges(changes) {
    const merged = new Map();
    for (const c of changes) {
      if (!this.inBounds(c.x, c.y, c.z)) continue;
      merged.set(keyOf(c.x, c.y, c.z), c);
    }

    const record = [];
    for (const [k, c] of merged) {
      const prev = this.blocks.get(k) || null;
      const next = c.blockId || null;
      if (prev === next) continue;

      record.push({ x: c.x, y: c.y, z: c.z, prev, next });
      if (next === null) {
        this.blocks.delete(k);
      } else {
        this.blocks.set(k, next);
      }
    }

    if (record.length === 0) return false;

    this.undoStack.push(record);
    if (this.undoStack.length > this.maxHistory) {
      this.undoStack.shift();
    }
    this.redoStack = [];
    this.emitChange();
    return true;
  }

  /**
   * 対称モードを考慮して座標リストを展開（階段やドアの向きも自動反転）
   */
  expandSymmetry(coords, mirrorX = false, mirrorZ = false) {
    const result = [];
    const maxIdx = this.size - 1;
    for (const c of coords) {
      result.push(c);
      if (mirrorX) {
        result.push({
          ...c,
          x: maxIdx - c.x,
          blockId: c.blockId ? mirrorBlockVal(c.blockId, true, false) : c.blockId,
        });
      }
      if (mirrorZ) {
        result.push({
          ...c,
          z: maxIdx - c.z,
          blockId: c.blockId ? mirrorBlockVal(c.blockId, false, true) : c.blockId,
        });
      }
      if (mirrorX && mirrorZ) {
        result.push({
          ...c,
          x: maxIdx - c.x,
          z: maxIdx - c.z,
          blockId: c.blockId ? mirrorBlockVal(c.blockId, true, true) : c.blockId,
        });
      }
    }
    return result;
  }

  setBlock(x, y, z, blockId, mirrorX = false, mirrorZ = false) {
    const coords = this.expandSymmetry([{ x, y, z, blockId }], mirrorX, mirrorZ);
    return this.applyChanges(coords);
  }

  fillBox(p1, p2, blockId, mirrorX = false, mirrorZ = false) {
    const minX = Math.min(p1[0], p2[0]);
    const maxX = Math.max(p1[0], p2[0]);
    const minY = Math.min(p1[1], p2[1]);
    const maxY = Math.max(p1[1], p2[1]);
    const minZ = Math.min(p1[2], p2[2]);
    const maxZ = Math.max(p1[2], p2[2]);

    const raw = [];
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          raw.push({ x, y, z, blockId });
        }
      }
    }
    const coords = this.expandSymmetry(raw, mirrorX, mirrorZ);
    return this.applyChanges(coords);
  }

  undo() {
    if (this.undoStack.length === 0) return false;
    const record = this.undoStack.pop();
    for (let i = record.length - 1; i >= 0; i--) {
      const { x, y, z, prev } = record[i];
      const k = keyOf(x, y, z);
      if (prev === null) {
        this.blocks.delete(k);
      } else {
        this.blocks.set(k, prev);
      }
    }
    this.redoStack.push(record);
    this.emitChange();
    return true;
  }

  redo() {
    if (this.redoStack.length === 0) return false;
    const record = this.redoStack.pop();
    for (const { x, y, z, next } of record) {
      const k = keyOf(x, y, z);
      if (next === null) {
        this.blocks.delete(k);
      } else {
        this.blocks.set(k, next);
      }
    }
    this.undoStack.push(record);
    this.emitChange();
    return true;
  }

  clear() {
    if (this.blocks.size === 0) return false;
    const changes = [];
    for (const [k] of this.blocks) {
      const [x, y, z] = parseKey(k);
      changes.push({ x, y, z, blockId: null });
    }
    return this.applyChanges(changes);
  }

  getMaterialCounts(maxLayerY = this.height - 1) {
    const counts = new Map();
    let total = 0;
    for (const [k, rawVal] of this.blocks) {
      const [, y] = parseKey(k);
      if (y > maxLayerY) continue;
      const parsed = parseBlockVal(rawVal);
      if (!parsed) continue;
      // ダブルハーフはハーフブロック2個分として集計
      const amount = parsed.meta.h === 'double' ? 2 : 1;
      counts.set(parsed.id, (counts.get(parsed.id) || 0) + amount);
      total += amount;
    }
    return { counts, total };
  }

  getDimensions() {
    if (this.blocks.size === 0) {
      return { width: 0, height: 0, depth: 0 };
    }
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    for (const [k] of this.blocks) {
      const [x, y, z] = parseKey(k);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    return {
      width: maxX - minX + 1,
      height: maxY - minY + 1,
      depth: maxZ - minZ + 1,
    };
  }

  serialize() {
    const voxels = [];
    for (const [k, blockId] of this.blocks) {
      const [x, y, z] = parseKey(k);
      voxels.push([x, y, z, blockId]);
    }
    return {
      version: 2,
      size: this.size,
      height: this.height,
      voxels,
    };
  }

  deserialize(data) {
    this.blocks.clear();
    this.undoStack = [];
    this.redoStack = [];
    if (data && Array.isArray(data.voxels)) {
      for (const entry of data.voxels) {
        const [x, y, z, blockId] = entry;
        if (this.inBounds(x, y, z) && typeof blockId === 'string') {
          this.blocks.set(keyOf(x, y, z), blockId);
        }
      }
    }
    this.emitChange();
  }

  /**
   * テストプレイや設計の起点になるマイクラ風コテージ建築
   * 階段屋根・ハーフブロックの段差・柵の庭・ガラス板・ランタン・ドア・花・内装家具まで網羅
   */
  loadSampleHouse() {
    const changes = [];
    for (const [k] of this.blocks) {
      const [x, y, z] = parseKey(k);
      changes.push({ x, y, z, blockId: null });
    }

    const add = (x, y, z, blockId) => {
      changes.push({ x, y, z, blockId });
    };

    const ox = Math.floor(this.size / 2) - 5; // 64サイズ時は 27
    const oz = Math.floor(this.size / 2) - 6; // 64サイズ時は 26
    const w = 10;
    const d = 10;

    // 1. 芝生と草の道の小道
    for (let x = ox - 3; x < ox + w + 3; x++) {
      for (let z = oz - 2; z < oz + d + 6; z++) {
        const isPath = (x === ox + 4 || x === ox + 5) && z >= oz + d;
        add(x, 0, z, isPath ? 'grass_path' : 'grass_block');
      }
    }

    // 2. 庭を囲むオークの柵とフェンスゲート＆コーナーランタン
    const gardenMinX = ox - 3;
    const gardenMaxX = ox + w + 2;
    const gardenMinZ = oz - 2;
    const gardenMaxZ = oz + d + 5;
    for (let x = gardenMinX; x <= gardenMaxX; x++) {
      // 前面の柵（小道部分はフェンスゲート）
      if (x === ox + 4 || x === ox + 5) {
        add(x, 1, gardenMaxZ, 'oak_fence_gate|f=s');
      } else {
        add(x, 1, gardenMaxZ, 'oak_fence');
      }
      // 背面の石塀
      add(x, 1, gardenMinZ, 'cobblestone_wall');
    }
    for (let z = gardenMinZ + 1; z < gardenMaxZ; z++) {
      add(gardenMinX, 1, z, 'oak_fence');
      add(gardenMaxX, 1, z, 'oak_fence');
    }
    // 門柱にランタン
    add(ox + 3, 2, gardenMaxZ, 'lantern');
    add(ox + 6, 2, gardenMaxZ, 'lantern');

    // 3. 石レンガの基礎とオーク木材の床
    for (let x = ox; x < ox + w; x++) {
      for (let z = oz; z < oz + d; z++) {
        add(x, 0, z, 'stone_bricks');
        add(x, 1, z, 'oak_planks');
      }
    }

    // 玄関ポーチ（オークのハーフブロックと階段）
    for (let x = ox + 3; x <= ox + 6; x++) {
      add(x, 1, oz + d, 'stone_bricks');
      add(x, 1, oz + d + 1, 'stone_bricks_stairs|f=n');
    }
    add(ox + 3, 2, oz + d, 'oak_fence');
    add(ox + 6, 2, oz + d, 'oak_fence');
    add(ox + 3, 3, oz + d, 'oak_fence');
    add(ox + 6, 3, oz + d, 'oak_fence');
    for (let x = ox + 3; x <= ox + 6; x++) {
      add(x, 4, oz + d, 'spruce_slab|h=bottom');
    }
    add(ox + 4, 3, oz + d, 'lantern|h=top');

    // 4. 壁 (y=2..5)
    for (let y = 2; y <= 5; y++) {
      for (let x = ox; x < ox + w; x++) {
        for (let z = oz; z < oz + d; z++) {
          const isEdgeX = x === ox || x === ox + w - 1;
          const isEdgeZ = z === oz || z === oz + d - 1;
          if (!isEdgeX && !isEdgeZ) continue;

          // 四隅はオーク原木の柱
          if (isEdgeX && isEdgeZ) {
            add(x, y, z, 'oak_log');
            continue;
          }

          // 正面の出入口 (z === oz + d - 1) にオークのドア
          if (z === oz + d - 1 && (x === ox + 4 || x === ox + 5) && y <= 3) {
            if (x === ox + 4 && y === 2) add(x, y, z, 'oak_door|f=s');
            if (x === ox + 4 && y === 3) add(x, y, z, 'oak_door|f=s');
            if (x === ox + 5 && y === 2) add(x, y, z, 'oak_door|f=s');
            if (x === ox + 5 && y === 3) add(x, y, z, 'oak_door|f=s');
            continue;
          }

          // 最下段(y=2)は石レンガの腰壁
          if (y === 2) {
            add(x, y, z, 'stone_bricks');
            continue;
          }

          // ガラス板の窓
          const isWindowFront = z === oz + d - 1 && (x === ox + 2 || x === ox + 7) && (y === 3 || y === 4);
          const isWindowSide = isEdgeX && (z === oz + 3 || z === oz + 4 || z === oz + 6) && (y === 3 || y === 4);
          const isWindowBack = z === oz && (x === ox + 3 || x === ox + 4 || x === ox + 5 || x === ox + 6) && (y === 3 || y === 4);

          if (isWindowFront || isWindowSide || isWindowBack) {
            add(x, y, z, 'glass_pane');
          } else {
            add(x, y, z, 'birch_planks');
          }
        }
      }
    }

    // 窓の外にトウヒのトラップドア鎧戸（装飾）
    add(ox + 1, 3, oz + d, 'spruce_trapdoor|f=s,h=bottom,o=1');
    add(ox + 8, 3, oz + d, 'spruce_trapdoor|f=s,h=bottom,o=1');
    add(ox + 2, 2, oz + d, 'dirt');
    add(ox + 2, 3, oz + d, 'poppy');
    add(ox + 7, 2, oz + d, 'dirt');
    add(ox + 7, 3, oz + d, 'dandelion');

    // 5. 室内家具（作業台・かまど・本棚・チェスト・赤カーペット・吊り下げランタン）
    add(ox + 1, 2, oz + 1, 'crafting_table');
    add(ox + 2, 2, oz + 1, 'furnace|f=s');
    add(ox + 3, 2, oz + 1, 'chest|f=s');
    add(ox + 7, 2, oz + 1, 'bookshelf');
    add(ox + 8, 2, oz + 1, 'bookshelf');
    add(ox + 8, 3, oz + 1, 'bookshelf');
    add(ox + 8, 2, oz + 2, 'bookshelf');
    // リビングの赤カーペット
    for (let x = ox + 3; x <= ox + 6; x++) {
      for (let z = oz + 4; z <= oz + 6; z++) {
        add(x, 2, z, 'carpet_red');
      }
    }
    // 室内天井照明（鎖＋吊りランタン）
    add(ox + 4, 6, oz + 5, 'chain');
    add(ox + 4, 5, oz + 5, 'lantern|h=top');
    add(ox + 5, 6, oz + 5, 'chain');
    add(ox + 5, 5, oz + 5, 'lantern|h=top');

    // 6. 階段ブロックによる美しい切妻屋根（トウヒ階段＋レンガ階段＋逆さ階段の軒）
    for (let step = 0; step <= 4; step++) {
      const y = 6 + step;
      const minX = ox - 1 + step;
      const maxX = ox + w - step;
      if (minX > maxX) break;
      for (let z = oz - 1; z <= oz + d; z++) {
        const isTrim = z === oz - 1 || z === oz + d;
        const stairId = isTrim ? 'spruce_stairs' : 'bricks_stairs';

        add(minX, y, z, `${stairId}|f=e`);
        add(maxX, y, z, `${stairId}|f=w`);
        // 軒下の逆さ階段（立体的なマイクラ屋根の定番テク）
        if (step > 0 && isTrim) {
          add(minX, y - 1, z, 'spruce_stairs|f=w,h=top');
          add(maxX, y - 1, z, 'spruce_stairs|f=e,h=top');
        }

        // 妻壁（前後）
        if (z === oz || z === oz + d - 1) {
          for (let x = minX + 1; x < maxX; x++) {
            add(x, y, z, 'birch_planks');
          }
        }
      }
    }
    // 屋根頂上（y=11）をハーフブロックで綺麗に棟仕上げ
    for (let z = oz - 1; z <= oz + d; z++) {
      const isTrim = z === oz - 1 || z === oz + d;
      add(ox + 4, 11, z, isTrim ? 'spruce_slab|h=bottom' : 'bricks_slab|h=bottom');
      add(ox + 5, 11, z, isTrim ? 'spruce_slab|h=bottom' : 'bricks_slab|h=bottom');
    }

    // 7. レンガの煙突（上にレンガの塀を載せて細く仕上げ）
    for (let y = 7; y <= 11; y++) {
      add(ox + 2, y, oz + 2, 'bricks');
    }
    add(ox + 2, 12, oz + 2, 'bricks_wall');

    // 8. 庭の桜の木と草花
    const tx = ox - 1;
    const tz = oz + d + 2;
    add(tx, 1, tz, 'cherry_log');
    add(tx, 2, tz, 'cherry_log');
    add(tx, 3, tz, 'cherry_log');
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        add(tx + dx, 4, tz + dz, 'cherry_leaves');
        if (Math.abs(dx) + Math.abs(dz) <= 1) {
          add(tx + dx, 5, tz + dz, 'cherry_leaves');
        }
      }
    }
    // 庭の花と草
    add(ox + 1, 1, oz + d + 2, 'poppy');
    add(ox + 2, 1, oz + d + 3, 'dandelion');
    add(ox + 7, 1, oz + d + 2, 'short_grass');
    add(ox + 8, 1, oz + d + 3, 'poppy');
    add(ox + 9, 1, oz + d + 2, 'blue_orchid');
    add(ox + 10, 1, oz + d + 3, 'short_grass');

    this.applyChanges(changes);
  }
}
