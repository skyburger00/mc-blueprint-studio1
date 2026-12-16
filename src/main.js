/**
 * MC Blueprint Studio - メインアプリケーションコントローラー
 * - 10カテゴリ目次＋横断検索による公式1,180種超ブロック選択（遅延アイコン生成で高速）
 * - ハーフブロック・階段・柵・塀・ガラス板・ドア・照明・装飾の直感配置
 * - テストプレイ時のドラッグ不要FPS視点操作（ポインターロック＋Escでカーソル復帰）
 * - 視点感度調整スライダー & 誤削除対策の「戻す」ボタン強化
 */

import { BlockRegistry, BLOCK_CATEGORIES } from './blocks.js';
import { VoxelWorld, WORLD_SIZE, WORLD_HEIGHT, parseBlockVal, formatBlockVal, getBaseBlockId } from './world.js';
import { VoxelRenderer, getBlockBoxes } from './renderer.js';
import { screenToRay, raycastVoxels, raycastHorizontalPlane, raycastVerticalAxisY } from './raycast.js';
import { FirstPersonPlayer } from './player.js';

const STORAGE_KEY = 'mc_blueprint_studio_v2';
const SETTINGS_KEY = 'mc_blueprint_settings_v1';

const TOOL_HINTS = {
  place: '左クリック: 配置 / 右クリック: 削除 / R: 向き・上下切替 / Shift+左: ドア開閉',
  erase: '左クリック: ブロック削除 / 右ドラッグ: 視点回転 / ホイール: ズーム',
  box: '始点(左:配置 / 右:削除) → 横を広げて 左:縦(Y)へ伸ばす / 右:横のまま確定',
  paint: '左クリック: 既存ブロックを選択ブロックに置換 / R: 向き・上下切替',
  pick: '左クリック: クリックしたブロックをスポイト取得',
};

const FACING_CYCLE = [null, 'n', 'e', 's', 'w'];
const FACING_LABELS = { n: '北(-Z)', e: '東(+X)', s: '南(+Z)', w: '西(-X)' };
const HALF_CYCLE = [null, 'bottom', 'top'];
const HALF_LABELS = { bottom: '下付き', top: '上付き' };
const AXIS_CYCLE = ['y', 'x', 'z'];
const AXIS_LABELS = { y: '縦(Y)', x: '横(X)', z: '横(Z)' };

const registry = new BlockRegistry();
const world = new VoxelWorld(WORLD_SIZE, WORLD_HEIGHT);
const canvas = document.getElementById('gl-canvas');
const renderer = new VoxelRenderer(canvas, world, registry);
const player = new FirstPersonPlayer(world, registry);

// アプリ状態
const state = {
  mode: 'design', // 'design' | 'play'
  tool: 'place',  // 'place' | 'erase' | 'box' | 'paint' | 'pick'
  activeCategory: 'stone',
  searchQuery: '',
  selectedBlockId: 'stone_bricks',
  blueprintY: 1,
  lookSensitivity: 1.0,
  // 配置時の手動オーバーライド（R / Shift+R で変更、null なら自動判定）
  manualFacing: null,
  manualHalf: null,
  manualAxis: 'y',
  box: null,
  mousePos: { x: 0, y: 0, inside: false },
  orbitKeys: new Set(),
};

// DOM参照
const elCategoryTabs = document.getElementById('category-tabs');
const elBlockSearch = document.getElementById('block-search');
const elPalette = document.getElementById('block-palette');
const elCustomForm = document.getElementById('custom-color-form');
const elHotbar = document.getElementById('hotbar');
const elToolList = document.getElementById('tool-list');
const elToolHint = document.getElementById('tool-hint');
const elSelectedIcon = document.getElementById('selected-block-icon');
const elSelectedName = document.getElementById('selected-block-name');
const elCoord = document.getElementById('coord-display');
const elBoxStatus = document.getElementById('box-status');
const elLayerSlider = document.getElementById('layer-slider');
const elLayerValue = document.getElementById('layer-value');
const elBlueprintSlider = document.getElementById('blueprint-y-slider');
const elBlueprintValue = document.getElementById('blueprint-y-value');
const elBlueprintCanvas = document.getElementById('blueprint-canvas');
const bpCtx = elBlueprintCanvas.getContext('2d');
const elTotalBlocks = document.getElementById('total-blocks');
const elDimensions = document.getElementById('dimensions-display');
const elMaterialList = document.getElementById('material-list');
const elToast = document.getElementById('toast');
const elPlayHud = document.getElementById('play-hud');
const elPlayLockPrompt = document.getElementById('play-lock-prompt');
const elCameraControls = document.getElementById('camera-controls');
const btnModeDesign = document.getElementById('btn-mode-design');
const btnModePlay = document.getElementById('btn-mode-play');
const btnToggleFly = document.getElementById('btn-toggle-fly');
const btnUndo = document.getElementById('btn-undo');
const btnRedo = document.getElementById('btn-redo');
const btnPlayUndo = document.getElementById('btn-play-undo');
const elDesignSensSlider = document.getElementById('design-sens-slider');
const elDesignSensValue = document.getElementById('design-sens-value');
const elPlaySensSlider = document.getElementById('play-sens-slider');
const elPlaySensValue = document.getElementById('play-sens-value');
const btnTexPack = document.getElementById('btn-tex-pack');
const fileTexPack = document.getElementById('file-tex-pack');
const elTexModal = document.getElementById('tex-modal');
const elTexModalStatus = document.getElementById('tex-modal-status');
const elTexDropzone = document.getElementById('tex-dropzone');
const btnTexModalClose = document.getElementById('btn-tex-modal-close');
const btnTexChoose = document.getElementById('btn-tex-choose');
const btnTexReset = document.getElementById('btn-tex-reset');
const btnCopyMcPath = document.getElementById('btn-copy-mc-path');
const elMcVersionsPath = document.getElementById('mc-versions-path');

let toastTimer = null;
function showToast(msg) {
  elToast.textContent = msg;
  elToast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    elToast.classList.add('hidden');
  }, 2200);
}

// ---------- 設定（視点感度） ----------
function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (typeof data.lookSensitivity === 'number' && data.lookSensitivity >= 0.2 && data.lookSensitivity <= 3.0) {
      state.lookSensitivity = Math.round(data.lookSensitivity * 10) / 10;
    }
  } catch {
    // 無視
  }
}

function setSensitivity(val) {
  const clamped = Math.max(0.2, Math.min(3.0, Math.round(Number(val) * 10) / 10));
  if (Number.isNaN(clamped)) return;
  state.lookSensitivity = clamped;
  const label = `${clamped.toFixed(1)}x`;
  elDesignSensSlider.value = String(clamped);
  elDesignSensValue.textContent = label;
  elPlaySensSlider.value = String(clamped);
  elPlaySensValue.textContent = label;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ lookSensitivity: clamped }));
  } catch {
    // 無視
  }
}

// ---------- Undo / Redo（通知＆ボタン同期） ----------
function performUndo() {
  if (world.undo()) {
    showToast(`1手戻しました（残り ${world.undoStack.length} 回）`);
  } else {
    showToast('戻せる操作がありません');
  }
}

function performRedo() {
  if (world.redo()) {
    showToast('操作をやり直しました');
  }
}

// ---------- ポインターロック（テストプレイのドラッグ不要FPS視点操作） ----------
function requestPlayPointerLock() {
  if (state.mode !== 'play' || !canvas.requestPointerLock) return;
  try {
    const res = canvas.requestPointerLock();
    if (res && typeof res.catch === 'function') {
      res.catch(() => {
        updatePlayLockUI();
      });
    }
  } catch {
    updatePlayLockUI();
  }
}

function updatePlayLockUI() {
  if (state.mode !== 'play') {
    elPlayLockPrompt.classList.add('hidden');
    return;
  }
  const locked = document.pointerLockElement === canvas;
  elPlayLockPrompt.classList.toggle('hidden', locked);
  if (!locked) {
    // Escでカーソル操作へ戻ったときにキー押しっぱなしを防ぐ
    player.keys.clear();
  }
}

document.addEventListener('pointerlockchange', updatePlayLockUI);
document.addEventListener('pointerlockerror', updatePlayLockUI);

// ---------- 向き・上下・ドア開閉ロジック ----------
function getCameraForwardXZ() {
  if (state.mode === 'play') {
    const fwd = player.getForwardVector();
    return [fwd[0], fwd[2]];
  }
  const eye = renderer.getOrbitCameraPos();
  return [renderer.cameraTarget[0] - eye[0], renderer.cameraTarget[2] - eye[2]];
}

function getAutoFacingDir(towardCamera = false) {
  const [fx, fz] = getCameraForwardXZ();
  const dx = towardCamera ? -fx : fx;
  const dz = towardCamera ? -fz : fz;
  if (Math.abs(dx) >= Math.abs(dz)) {
    return dx >= 0 ? 'e' : 'w';
  }
  return dz >= 0 ? 's' : 'n';
}

function normalToDir(normal) {
  if (!normal) return null;
  if (normal[0] > 0.5) return 'w';
  if (normal[0] < -0.5) return 'e';
  if (normal[2] > 0.5) return 'n';
  if (normal[2] < -0.5) return 's';
  return null;
}

function resolveAutoHalf(hit) {
  if (!hit) return 'bottom';
  if (hit.normal && hit.normal[1] === -1) return 'top';
  if (hit.normal && hit.normal[1] === 0 && hit.hitPoint && hit.block) {
    const localY = hit.hitPoint[1] - hit.block[1];
    if (localY >= 0.5) return 'top';
  }
  return 'bottom';
}

function resolvePlacement(blockId, hit = null, allowDoubleSlab = true) {
  const block = registry.get(blockId);
  if (!block) return { pos: hit?.place || null, val: blockId, meta: {} };

  const shape = block.shape || 'cube';
  const meta = {};

  // ハーフブロック同士のダブル合体チェック
  if (allowDoubleSlab && shape === 'slab' && hit && hit.block) {
    const existingRaw = world.get(...hit.block);
    const existing = parseBlockVal(existingRaw);
    if (existing && existing.id === block.id) {
      const eh = existing.meta.h || 'bottom';
      if ((eh === 'bottom' && hit.normal[1] === 1) || (eh === 'top' && hit.normal[1] === -1)) {
        const mergedMeta = { h: 'double' };
        return {
          pos: [...hit.block],
          val: formatBlockVal(block.id, mergedMeta),
          meta: mergedMeta,
        };
      }
    }
  }

  if (shape === 'slab') {
    const h = state.manualHalf || resolveAutoHalf(hit);
    if (h !== 'bottom') meta.h = h;
  } else if (shape === 'stairs') {
    meta.f = state.manualFacing || getAutoFacingDir(false);
    const h = state.manualHalf || resolveAutoHalf(hit);
    if (h === 'top') meta.h = 'top';
  } else if (shape === 'door' || shape === 'fence_gate' || shape === 'sign' || shape === 'shelf' || shape === 'banner' || shape === 'bed') {
    meta.f = state.manualFacing || getAutoFacingDir(true);
  } else if (shape === 'trapdoor') {
    meta.f = state.manualFacing || getAutoFacingDir(true);
    const h = state.manualHalf || resolveAutoHalf(hit);
    if (h === 'top') meta.h = 'top';
  } else if (shape === 'lantern') {
    const h = state.manualHalf || (hit && hit.normal && hit.normal[1] === -1 ? 'top' : 'bottom');
    if (h === 'top') meta.h = 'top';
  } else if (shape === 'torch' || shape === 'button') {
    const wallDir = normalToDir(hit?.normal);
    if (wallDir) meta.f = wallDir;
  } else if (shape === 'flat_wall') {
    meta.f = normalToDir(hit?.normal) || state.manualFacing || getAutoFacingDir(true);
  } else if (shape === 'pillar') {
    if (state.manualAxis !== 'y') meta.a = state.manualAxis;
  } else if (block.directional) {
    meta.f = state.manualFacing || getAutoFacingDir(true);
  }

  return {
    pos: hit?.place ? [...hit.place] : null,
    val: formatBlockVal(block.id, meta),
    meta,
  };
}

function toggleInteractiveBlock(x, y, z) {
  const raw = world.get(x, y, z);
  if (!raw) return false;
  const parsed = parseBlockVal(raw);
  const block = registry.get(parsed.id);
  if (!block || !block.interactive) return false;

  const nextOpen = parsed.meta.o === '1' ? '0' : '1';
  const nextMeta = { ...parsed.meta };
  if (nextOpen === '1') nextMeta.o = '1';
  else delete nextMeta.o;

  const changes = [{ x, y, z, blockId: formatBlockVal(parsed.id, nextMeta) }];

  if (block.shape === 'door') {
    for (const dy of [-1, 1]) {
      const nbRaw = world.get(x, y + dy, z);
      const nb = parseBlockVal(nbRaw);
      if (nb && nb.id === parsed.id) {
        const nbMeta = { ...nb.meta };
        if (nextOpen === '1') nbMeta.o = '1';
        else delete nbMeta.o;
        changes.push({ x, y: y + dy, z, blockId: formatBlockVal(nb.id, nbMeta) });
      }
    }
  }

  world.applyChanges(changes);
  showToast(`${block.name}を${nextOpen === '1' ? '開けました' : '閉めました'}`);
  return true;
}

function cycleOrientation(shiftKey = false) {
  const b = registry.get(state.selectedBlockId);
  if (!b) return;
  const shape = b.shape || 'cube';

  if (shape === 'pillar') {
    const idx = (AXIS_CYCLE.indexOf(state.manualAxis) + 1) % AXIS_CYCLE.length;
    state.manualAxis = AXIS_CYCLE[idx];
    showToast(`原木・柱の向き: ${AXIS_LABELS[state.manualAxis]}`);
    return;
  }

  if (shape === 'slab' || shape === 'lantern' || (shiftKey && (shape === 'stairs' || shape === 'trapdoor'))) {
    const idx = (HALF_CYCLE.indexOf(state.manualHalf) + 1) % HALF_CYCLE.length;
    state.manualHalf = HALF_CYCLE[idx];
    showToast(`上下配置: ${state.manualHalf ? HALF_LABELS[state.manualHalf] : '自動（クリック位置）'}`);
    return;
  }

  if (
    shape === 'stairs' || shape === 'door' || shape === 'trapdoor' ||
    shape === 'fence_gate' || shape === 'sign' || shape === 'shelf' ||
    shape === 'banner' || shape === 'flat_wall' || b.directional
  ) {
    const idx = (FACING_CYCLE.indexOf(state.manualFacing) + 1) % FACING_CYCLE.length;
    state.manualFacing = FACING_CYCLE[idx];
    showToast(`向き: ${state.manualFacing ? FACING_LABELS[state.manualFacing] : '自動（視点方向）'}`);
    return;
  }

  state.manualFacing = null;
  state.manualHalf = null;
  state.manualAxis = 'y';
  showToast('向き・上下設定: 自動');
}

function getPlacementBadgeText() {
  const b = registry.get(state.selectedBlockId);
  if (!b) return '';
  const parts = [];
  if (b.shape === 'pillar') {
    parts.push(AXIS_LABELS[state.manualAxis]);
  }
  if (b.shape === 'stairs' || b.shape === 'door' || b.shape === 'trapdoor' || b.shape === 'fence_gate' || b.shape === 'sign' || b.shape === 'shelf' || b.directional) {
    parts.push(`向き:${state.manualFacing ? FACING_LABELS[state.manualFacing] : '自動'}`);
  }
  if (b.shape === 'slab' || b.shape === 'stairs' || b.shape === 'trapdoor' || b.shape === 'lantern') {
    parts.push(`位置:${state.manualHalf ? HALF_LABELS[state.manualHalf] : '自動'}`);
  }
  return parts.length > 0 ? ` [${parts.join(' / ')}]` : '';
}

// ---------- 永続化 ----------
function saveToStorage() {
  try {
    const payload = {
      customBlocks: registry.serializeCustom(),
      world: world.serialize(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // 無視
  }
}

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const payload = JSON.parse(raw);
    if (payload.customBlocks) {
      registry.loadCustom(payload.customBlocks);
    }
    if (payload.world && Array.isArray(payload.world.voxels) && payload.world.voxels.length > 0) {
      world.deserialize(payload.world);
      return true;
    }
  } catch {
    // 無視
  }
  return false;
}

// ---------- カテゴリ & 遅延アイコン対応高速パレットUI ----------
let paletteObserver = null;

function ensurePaletteObserver() {
  if (paletteObserver) return paletteObserver;
  paletteObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const img = entry.target;
      const bid = img.dataset.blockId;
      if (bid) {
        const b = registry.get(bid);
        if (b && b.iconUrl) {
          img.src = b.iconUrl;
        }
        delete img.dataset.blockId;
      }
      paletteObserver.unobserve(img);
    }
  }, { root: elPalette, rootMargin: '140px' });
  return paletteObserver;
}

function getActiveBlockList() {
  if (state.searchQuery.trim()) {
    return registry.search(state.searchQuery);
  }
  return registry.getByCategory(state.activeCategory);
}

function setCategory(catId) {
  state.activeCategory = catId;
  if (state.searchQuery) {
    state.searchQuery = '';
    elBlockSearch.value = '';
  }
  renderCategoryTabs();
  renderPalette();
  renderHotbar();
  elCustomForm.classList.toggle('hidden', catId !== 'custom');
}

function selectBlock(blockId, syncCategory = false) {
  const baseId = getBaseBlockId(blockId);
  const b = registry.get(baseId);
  if (!b) return;
  state.selectedBlockId = b.id;
  elSelectedIcon.src = b.iconUrl;
  elSelectedIcon.alt = b.name;
  elSelectedName.textContent = b.name;
  if (syncCategory && b.category && b.category !== state.activeCategory) {
    state.activeCategory = b.category;
    if (state.searchQuery) {
      state.searchQuery = '';
      elBlockSearch.value = '';
    }
    elCustomForm.classList.toggle('hidden', b.category !== 'custom');
    renderCategoryTabs();
  }
  renderPalette();
  renderHotbar();
}

function clearBoxState() {
  state.box = null;
  updateBoxStatusUI();
}

function setTool(tool) {
  state.tool = tool;
  if (tool !== 'box') {
    clearBoxState();
  }
  elToolHint.textContent = TOOL_HINTS[tool] || '';
  for (const btn of elToolList.querySelectorAll('.tool-btn')) {
    btn.classList.toggle('active', btn.dataset.tool === tool);
  }
}

function renderCategoryTabs() {
  elCategoryTabs.innerHTML = '';
  const searching = Boolean(state.searchQuery.trim());
  for (const cat of BLOCK_CATEGORIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cat-tab' + (!searching && cat.id === state.activeCategory ? ' active' : '');
    btn.dataset.category = cat.id;
    btn.title = cat.description;
    btn.textContent = cat.label;
    btn.addEventListener('click', () => setCategory(cat.id));
    elCategoryTabs.appendChild(btn);
  }
}

function renderPalette() {
  if (paletteObserver) paletteObserver.disconnect();
  elPalette.innerHTML = '';
  const items = getActiveBlockList();

  if (items.length === 0) {
    if (state.searchQuery.trim()) {
      elPalette.innerHTML = `<div class="palette-empty">「${escapeHtml(state.searchQuery)}」に一致するブロックがありません。</div>`;
    } else {
      elPalette.innerHTML = `<div class="palette-empty">下のフォームから好きな色ブロックを追加できます。</div>`;
    }
    return;
  }

  const obs = ensurePaletteObserver();
  const frag = document.createDocumentFragment();

  items.forEach((b, index) => {
    const card = document.createElement('div');
    card.className = 'swatch' + (b.id === state.selectedBlockId ? ' active' : '');
    card.title = `${b.name}`;

    const img = document.createElement('img');
    img.className = 'swatch-tex';
    img.alt = b.name;

    // 先頭36件または既にマテリアル化済みのブロックは即座に表示、残りはスクロール表示時に遅延生成
    if (index < 36 || b._materialized) {
      registry.materialize(b);
      img.src = b.iconUrl;
    } else {
      img.dataset.blockId = b.id;
      img.style.backgroundColor = b.color;
      obs.observe(img);
    }

    const label = document.createElement('span');
    label.className = 'swatch-label';
    label.textContent = b.name;

    card.appendChild(img);
    card.appendChild(label);
    card.addEventListener('click', () => selectBlock(b.id));

    if (b.custom) {
      const del = document.createElement('button');
      del.className = 'swatch-del';
      del.type = 'button';
      del.textContent = '×';
      del.title = 'このカスタム色を削除';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        registry.removeCustomBlock(b.id);
        if (state.selectedBlockId === b.id) {
          selectBlock(registry.getAll()[0].id);
        } else {
          renderPalette();
          renderHotbar();
        }
        saveToStorage();
        showToast(`「${b.name}」を削除しました`);
      });
      card.appendChild(del);
    }

    frag.appendChild(card);
  });

  elPalette.appendChild(frag);
}

function renderHotbar() {
  elHotbar.innerHTML = '';
  let items = getActiveBlockList().slice(0, 9);
  if (items.length === 0) {
    items = registry.getAll().slice(0, 9);
  }
  items.forEach((b, idx) => {
    registry.materialize(b);
    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = 'hotbar-slot' + (b.id === state.selectedBlockId ? ' active' : '');
    slot.title = `[${idx + 1}] ${b.name}`;
    slot.innerHTML = `
      <span class="hotbar-num">${idx + 1}</span>
      <img class="hotbar-color" src="${b.iconUrl}" alt="${escapeHtml(b.name)}" />
    `;
    slot.addEventListener('click', () => selectBlock(b.id));
    elHotbar.appendChild(slot);
  });
}

function updateBoxStatusUI() {
  if (!state.box) {
    elBoxStatus.classList.add('hidden');
    elBoxStatus.classList.remove('vertical', 'danger');
    return;
  }

  const { action, stage, start, end } = state.box;
  const w = Math.abs(end[0] - start[0]) + 1;
  const h = Math.abs(end[1] - start[1]) + 1;
  const d = Math.abs(end[2] - start[2]) + 1;
  const count = w * h * d;
  const modeLabel = action === 'erase' ? 'ボックス削除' : 'ボックス配置';

  elBoxStatus.classList.remove('hidden', 'accent', 'vertical', 'danger');
  if (action === 'erase') {
    elBoxStatus.classList.add('danger');
  } else if (stage === 'vertical') {
    elBoxStatus.classList.add('vertical');
  } else {
    elBoxStatus.classList.add('accent');
  }

  if (stage === 'horizontal') {
    elBoxStatus.textContent = `${modeLabel} [横 ${w}×${h}×${d} / ${count}個] — 左クリック: 縦(Y)伸ばし / 右クリック: 横のまま確定`;
  } else {
    elBoxStatus.textContent = `${modeLabel} [縦Y ${w}×${h}×${d} / ${count}個] — 上下移動で高さ調整 / 左クリック: 確定 / 右クリック: 取消`;
  }
}

function renderBlueprint2D() {
  const size = world.size;
  const w = elBlueprintCanvas.width;
  const cell = w / size;
  const y = state.blueprintY;

  bpCtx.fillStyle = '#0d1117';
  bpCtx.fillRect(0, 0, w, w);

  if (y > 0) {
    for (let x = 0; x < size; x++) {
      for (let z = 0; z < size; z++) {
        const below = world.get(x, y - 1, z);
        if (below) {
          const b = registry.get(below);
          bpCtx.fillStyle = b ? b.color : '#888';
          bpCtx.globalAlpha = 0.20;
          bpCtx.fillRect(x * cell, z * cell, cell, cell);
        }
      }
    }
    bpCtx.globalAlpha = 1.0;
  }

  for (let x = 0; x < size; x++) {
    for (let z = 0; z < size; z++) {
      const raw = world.get(x, y, z);
      if (!raw) continue;
      const parsed = parseBlockVal(raw);
      const b = registry.get(parsed.id);
      const col = b ? b.color : '#cc44cc';
      const shape = b ? b.shape : 'cube';
      const cx = x * cell;
      const cz = z * cell;

      bpCtx.fillStyle = col;
      bpCtx.globalAlpha = b && b.transparent ? 0.65 : 1.0;

      if (shape === 'fence' || shape === 'wall' || shape === 'fence_gate') {
        bpCtx.fillRect(cx + cell * 0.25, cz + cell * 0.25, cell * 0.5, cell * 0.5);
      } else if (shape === 'torch' || shape === 'lantern' || shape === 'chain' || shape === 'cross' || shape === 'candle' || shape === 'rod') {
        bpCtx.beginPath();
        bpCtx.arc(cx + cell * 0.5, cz + cell * 0.5, cell * 0.28, 0, Math.PI * 2);
        bpCtx.fill();
      } else if (shape === 'pane' || shape === 'door' || shape === 'flat_wall') {
        bpCtx.fillRect(cx + cell * 0.15, cz + cell * 0.35, cell * 0.7, cell * 0.3);
      } else if (shape === 'slab') {
        bpCtx.fillRect(cx + 0.5, cz + 0.5, cell - 1, cell - 1);
        bpCtx.fillStyle = 'rgba(0,0,0,0.32)';
        bpCtx.fillRect(cx + 0.5, cz + cell * 0.5, cell - 1, cell * 0.5 - 0.5);
      } else if (shape === 'stairs') {
        bpCtx.fillRect(cx + 0.5, cz + 0.5, cell - 1, cell - 1);
        bpCtx.fillStyle = 'rgba(255,255,255,0.45)';
        const f = parsed.meta.f || 'n';
        if (f === 'n') bpCtx.fillRect(cx + 1, cz + 1, cell - 2, cell * 0.38);
        else if (f === 's') bpCtx.fillRect(cx + 1, cz + cell * 0.52, cell - 2, cell * 0.38);
        else if (f === 'e') bpCtx.fillRect(cx + cell * 0.52, cz + 1, cell * 0.38, cell - 2);
        else bpCtx.fillRect(cx + 1, cz + 1, cell * 0.38, cell - 2);
      } else {
        bpCtx.fillRect(cx + 0.5, cz + 0.5, cell - 1, cell - 1);
      }
    }
  }
  bpCtx.globalAlpha = 1.0;

  const majorStep = size >= 64 ? 8 : 4;
  for (let i = 0; i <= size; i++) {
    const pos = i * cell;
    bpCtx.strokeStyle = i === size / 2
      ? 'rgba(56, 189, 248, 0.62)'
      : i % majorStep === 0
        ? 'rgba(148, 163, 184, 0.28)'
        : 'rgba(148, 163, 184, 0.08)';
    bpCtx.lineWidth = i === size / 2 ? 1.2 : 0.6;

    bpCtx.beginPath();
    bpCtx.moveTo(pos, 0);
    bpCtx.lineTo(pos, w);
    bpCtx.stroke();

    bpCtx.beginPath();
    bpCtx.moveTo(0, pos);
    bpCtx.lineTo(w, pos);
    bpCtx.stroke();
  }
}

function renderMaterials() {
  const { counts, total } = world.getMaterialCounts(renderer.maxLayerY);
  elTotalBlocks.textContent = `${total} 個`;

  const dim = world.getDimensions();
  elDimensions.textContent = `サイズ: 幅 ${dim.width} × 高さ ${dim.height} × 奥行 ${dim.depth}`;

  const noUndo = world.undoStack.length === 0;
  btnUndo.disabled = noUndo;
  btnPlayUndo.disabled = noUndo;
  btnRedo.disabled = world.redoStack.length === 0;

  const entries = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  elMaterialList.innerHTML = '';

  if (entries.length === 0) {
    elMaterialList.innerHTML = '<p class="hint-text">まだブロックが配置されていません。</p>';
    return;
  }

  for (const [blockId, count] of entries) {
    const b = registry.get(blockId);
    const name = b ? b.name : blockId;
    const iconHtml = b
      ? `<img class="dot" src="${b.iconUrl}" alt="" />`
      : `<span class="dot" style="background:#999"></span>`;
    const stacks = Math.floor(count / 64);
    const rem = count % 64;
    const stackText = stacks > 0 ? `(${stacks}st${rem > 0 ? `+${rem}` : ''})` : '';

    const row = document.createElement('div');
    row.className = 'material-item';
    row.title = `クリックで「${name}」を選択`;
    row.innerHTML = `
      <div class="material-left">
        ${iconHtml}
        <span class="material-name">${escapeHtml(name)}</span>
      </div>
      <div>
        <span class="material-count">${count}</span>
        ${stackText ? `<span class="material-stacks">${stackText}</span>` : ''}
      </div>
    `;
    row.addEventListener('click', () => {
      if (b) selectBlock(b.id, true);
    });
    elMaterialList.appendChild(row);
  }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

// ---------- モード切替 ----------
function setMode(mode) {
  state.mode = mode;
  clearBoxState();

  if (mode === 'play') {
    document.body.classList.add('play-mode');
    btnModeDesign.classList.remove('active');
    btnModePlay.classList.add('active');
    elPlayHud.classList.remove('hidden');
    elCameraControls.classList.add('hidden');
    renderer.skyColor = [0.48, 0.72, 0.96];
    renderer.maxLayerY = world.height - 1;
    elLayerSlider.value = String(world.height - 1);
    elLayerValue.textContent = String(world.height - 1);
    renderer.dirty = true;
    player.enter();
    updateFlyButton();
    updatePlayLockUI();
    requestPlayPointerLock();
    showToast('テストプレイ開始！マウス移動で視点操作 / Escでカーソル操作へ復帰');
  } else {
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock();
    }
    document.body.classList.remove('play-mode');
    btnModePlay.classList.remove('active');
    btnModeDesign.classList.add('active');
    elPlayHud.classList.add('hidden');
    elPlayLockPrompt.classList.add('hidden');
    elCameraControls.classList.remove('hidden');
    renderer.skyColor = [0.10, 0.12, 0.17];
    player.exit();
  }
}

function updateFlyButton() {
  btnToggleFly.textContent = player.flyMode ? '飛行モード (F)' : '歩行モード (F)';
  btnToggleFly.classList.toggle('accent', player.flyMode);
}

// ---------- 3Dレイキャスト & ボックス更新 ----------
let dragState = null;

function getCurrentMouseRay() {
  if (!state.mousePos.inside || !renderer.invViewProj) return null;
  const rect = canvas.getBoundingClientRect();
  return screenToRay(state.mousePos.x, state.mousePos.y, rect, renderer.invViewProj);
}

function computeHoverHit() {
  if (state.mode === 'play') {
    const cam = player.getCamera();
    return raycastVoxels(cam.eye, cam.dir, world, renderer.maxLayerY, 10);
  }
  const ray = getCurrentMouseRay();
  if (!ray) return null;
  return raycastVoxels(ray.origin, ray.dir, world, renderer.maxLayerY, 320);
}

function updateBoxPreviewFromMouse() {
  if (!state.box) return;
  const ray = getCurrentMouseRay();
  if (!ray) return;

  if (state.box.stage === 'horizontal') {
    const planeY = state.box.start[1] + 0.5;
    const xz = raycastHorizontalPlane(ray.origin, ray.dir, planeY, world.size);
    if (xz) {
      state.box.end = [xz[0], state.box.end[1], xz[1]];
      updateBoxStatusUI();
    }
  } else if (state.box.stage === 'vertical') {
    const y = raycastVerticalAxisY(ray.origin, ray.dir, state.box.end[0], state.box.end[2], world.height);
    if (y !== null) {
      state.box.end = [state.box.end[0], y, state.box.end[2]];
      updateBoxStatusUI();
    }
  }
}

function commitBoxOperation() {
  if (!state.box) return;
  const { action, start, end } = state.box;
  let blockVal = null;
  if (action !== 'erase') {
    blockVal = resolvePlacement(state.selectedBlockId, null, false).val;
  }
  const changed = world.fillBox(start, end, blockVal, renderer.mirrorX, renderer.mirrorZ);
  const w = Math.abs(end[0] - start[0]) + 1;
  const h = Math.abs(end[1] - start[1]) + 1;
  const d = Math.abs(end[2] - start[2]) + 1;
  clearBoxState();
  if (changed) {
    showToast(`${action === 'erase' ? '削除' : '配置'}完了 (${w}×${h}×${d})`);
  }
}

function performDesignClick(button, shiftKey = false) {
  if (button === 1) {
    const hit = computeHoverHit();
    if (hit && hit.block) {
      const raw = world.get(...hit.block);
      const id = getBaseBlockId(raw);
      if (id) {
        selectBlock(id, true);
        showToast(`スポイト: ${registry.get(id)?.name || id}`);
      }
    }
    return;
  }

  if (state.tool === 'box') {
    if (!state.box) {
      const hit = computeHoverHit();
      if (!hit) return;
      if (button === 0 && hit.place) {
        state.box = {
          action: 'place',
          stage: 'horizontal',
          start: [...hit.place],
          end: [...hit.place],
        };
        updateBoxStatusUI();
      } else if (button === 2 && hit.block) {
        state.box = {
          action: 'erase',
          stage: 'horizontal',
          start: [...hit.block],
          end: [...hit.block],
        };
        updateBoxStatusUI();
      }
      return;
    }

    updateBoxPreviewFromMouse();
    if (state.box.stage === 'horizontal') {
      if (button === 0) {
        state.box.stage = 'vertical';
        updateBoxStatusUI();
      } else if (button === 2) {
        commitBoxOperation();
      }
    } else if (state.box.stage === 'vertical') {
      if (button === 0) {
        commitBoxOperation();
      } else if (button === 2) {
        clearBoxState();
        showToast('ボックス選択をキャンセルしました');
      }
    }
    return;
  }

  const hit = computeHoverHit();
  if (!hit) return;

  if (button === 2) {
    if (hit.block) {
      const [x, y, z] = hit.block;
      world.setBlock(x, y, z, null, renderer.mirrorX, renderer.mirrorZ);
    }
    return;
  }

  if (button === 0) {
    if (shiftKey && hit.block && toggleInteractiveBlock(...hit.block)) {
      return;
    }

    if (state.tool === 'place') {
      const placed = resolvePlacement(state.selectedBlockId, hit, true);
      if (placed.pos) {
        world.setBlock(placed.pos[0], placed.pos[1], placed.pos[2], placed.val, renderer.mirrorX, renderer.mirrorZ);
      }
    } else if (state.tool === 'erase') {
      if (hit.block) {
        const [x, y, z] = hit.block;
        world.setBlock(x, y, z, null, renderer.mirrorX, renderer.mirrorZ);
      }
    } else if (state.tool === 'paint') {
      if (hit.block) {
        const [x, y, z] = hit.block;
        const val = resolvePlacement(state.selectedBlockId, hit, false).val;
        world.setBlock(x, y, z, val, renderer.mirrorX, renderer.mirrorZ);
      }
    } else if (state.tool === 'pick') {
      if (hit.block) {
        const raw = world.get(...hit.block);
        const id = getBaseBlockId(raw);
        if (id) {
          selectBlock(id, true);
          setTool('place');
          showToast(`スポイト: ${registry.get(id)?.name || id}`);
        }
      }
    }
  }
}

function performPlayClick(button) {
  const hit = computeHoverHit();
  if (!hit) return;

  if (button === 1 && hit.block) {
    const raw = world.get(...hit.block);
    const id = getBaseBlockId(raw);
    if (id) {
      selectBlock(id, true);
      showToast(`スポイト: ${registry.get(id)?.name || id}`);
    }
    return;
  }

  if (button === 0) {
    const placed = resolvePlacement(state.selectedBlockId, hit, true);
    if (placed.pos) {
      const [x, y, z] = placed.pos;
      const b = registry.get(state.selectedBlockId);
      if ((b && b.walkThrough) || !player.overlapsBlock(x, y, z)) {
        world.setBlock(x, y, z, placed.val, false, false);
      }
    }
  } else if (button === 2 && hit.block) {
    const [x, y, z] = hit.block;
    world.setBlock(x, y, z, null, false, false);
  }
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('mousedown', (e) => {
  state.mousePos = { x: e.clientX, y: e.clientY, inside: true };

  if (state.mode === 'play') {
    if (document.pointerLockElement === canvas) {
      // 視点ロック中：左配置 / 右削除 / 中スポイト
      performPlayClick(e.button);
      return;
    }
    // Esc等でカーソル解放中：3D画面をクリックで即座にポインターロック復帰（誤配置防止のため配置は走らせない）
    if (e.button === 0) {
      requestPlayPointerLock();
    }
    return;
  }

  let type = 'click';
  if (e.button === 2 || (e.button === 0 && e.altKey)) {
    type = e.shiftKey ? 'pan' : 'orbit';
  } else if (e.button === 1) {
    type = 'pan';
  }

  dragState = {
    type,
    button: e.button,
    shiftKey: e.shiftKey,
    startX: e.clientX,
    startY: e.clientY,
    lastX: e.clientX,
    lastY: e.clientY,
    moved: false,
  };
});

window.addEventListener('mousemove', (e) => {
  if (state.mode === 'play' && document.pointerLockElement === canvas) {
    // ドラッグ不要！マウス移動だけで視点操作（感度スライダー連動）
    player.rotate(e.movementX, e.movementY, 0.0026 * state.lookSensitivity);
    return;
  }

  const rect = canvas.getBoundingClientRect();
  state.mousePos = {
    x: e.clientX,
    y: e.clientY,
    inside: (
      e.clientX >= rect.left && e.clientX <= rect.right &&
      e.clientY >= rect.top && e.clientY <= rect.bottom
    ),
  };

  if (state.mode === 'design' && state.box && (!dragState || !dragState.moved)) {
    updateBoxPreviewFromMouse();
  }

  if (!dragState) return;
  const dx = e.clientX - dragState.lastX;
  const dy = e.clientY - dragState.lastY;
  dragState.lastX = e.clientX;
  dragState.lastY = e.clientY;

  if (Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY) > 4) {
    dragState.moved = true;
  }

  if (dragState.type === 'orbit' && dragState.moved) {
    const sens = 0.007 * state.lookSensitivity;
    renderer.cameraYaw -= dx * sens;
    renderer.cameraPitch = Math.max(0.05, Math.min(Math.PI / 2 - 0.04, renderer.cameraPitch + dy * sens));
  } else if (dragState.type === 'pan' && dragState.moved) {
    const panSpeed = renderer.cameraDistance * 0.0014;
    const rightX = Math.cos(renderer.cameraYaw);
    const rightZ = -Math.sin(renderer.cameraYaw);
    const fwdX = -Math.sin(renderer.cameraYaw);
    const fwdZ = -Math.cos(renderer.cameraYaw);
    renderer.cameraTarget[0] -= (rightX * dx - fwdX * dy) * panSpeed;
    renderer.cameraTarget[2] -= (rightZ * dx - fwdZ * dy) * panSpeed;
  }
});

window.addEventListener('mouseup', () => {
  if (!dragState) return;
  const ds = dragState;
  dragState = null;

  if (state.mode === 'play') return;

  if (!ds.moved) {
    performDesignClick(ds.button, ds.shiftKey);
  }
});

canvas.addEventListener('mouseleave', () => {
  state.mousePos.inside = false;
});

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (state.mode === 'play') {
    let items = getActiveBlockList().slice(0, 9);
    if (items.length === 0) items = registry.getAll().slice(0, 9);
    const cur = items.findIndex(b => b.id === state.selectedBlockId);
    const next = (cur + (e.deltaY > 0 ? 1 : -1) + items.length) % items.length;
    selectBlock(items[next].id);
    return;
  }

  if (state.box && (state.box.stage === 'vertical' || e.shiftKey)) {
    const deltaY = e.deltaY < 0 ? 1 : -1;
    const nextY = Math.max(0, Math.min(world.height - 1, state.box.end[1] + deltaY));
    state.box.end = [state.box.end[0], nextY, state.box.end[2]];
    updateBoxStatusUI();
    return;
  }

  const factor = e.deltaY > 0 ? 1.1 : 0.91;
  renderer.cameraDistance = Math.max(6, Math.min(180, renderer.cameraDistance * factor));
}, { passive: false });

// ---------- 2D設計図Canvasの直接編集 ----------
let bpDrawing = null;

function editBlueprintFromEvent(e, isErase) {
  const rect = elBlueprintCanvas.getBoundingClientRect();
  const gx = Math.floor(((e.clientX - rect.left) / rect.width) * world.size);
  const gz = Math.floor(((e.clientY - rect.top) / rect.height) * world.size);
  if (!world.inBounds(gx, state.blueprintY, gz)) return;
  const blockVal = isErase ? null : resolvePlacement(state.selectedBlockId, null, false).val;
  world.setBlock(gx, state.blueprintY, gz, blockVal, renderer.mirrorX, renderer.mirrorZ);
}

elBlueprintCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
elBlueprintCanvas.addEventListener('mousedown', (e) => {
  const isErase = e.button === 2 || state.tool === 'erase';
  bpDrawing = isErase ? 'erase' : 'place';
  editBlueprintFromEvent(e, isErase);
});
elBlueprintCanvas.addEventListener('mousemove', (e) => {
  if (!bpDrawing) return;
  editBlueprintFromEvent(e, bpDrawing === 'erase');
});
window.addEventListener('mouseup', () => {
  bpDrawing = null;
});

// ---------- キーボード操作 ----------
window.addEventListener('keydown', (e) => {
  const activeTag = document.activeElement?.tagName;
  if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
    if (e.code === 'Escape') document.activeElement.blur();
    return;
  }

  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
    e.preventDefault();
    if (e.shiftKey) performRedo();
    else performUndo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') {
    e.preventDefault();
    performRedo();
    return;
  }

  if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    cycleOrientation(e.shiftKey);
    return;
  }

  if (e.code.startsWith('Digit') && !e.ctrlKey && !e.altKey) {
    const idx = Number(e.code.replace('Digit', '')) - 1;
    let items = getActiveBlockList();
    if (items.length === 0) items = registry.getAll();
    if (idx >= 0 && idx < 9 && items[idx]) {
      selectBlock(items[idx].id);
    }
    return;
  }

  if (state.mode === 'play') {
    // テストプレイ中にZキー単押しでも誤削除をすぐ1手戻せる！
    if (e.code === 'KeyZ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      performUndo();
      return;
    }
    if (e.code === 'Escape') {
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock();
      }
      updatePlayLockUI();
      return;
    }
    player.keys.add(e.code);
    if (e.code === 'Space') e.preventDefault();
    if (e.code === 'KeyF') {
      player.flyMode = !player.flyMode;
      player.vel[1] = 0;
      updateFlyButton();
      showToast(player.flyMode ? '飛行モード ON (Space上昇 / C下降)' : '歩行モード ON');
    } else if (e.code === 'KeyE') {
      const hit = computeHoverHit();
      if (hit && hit.block) {
        toggleInteractiveBlock(...hit.block);
      }
    }
    return;
  }

  // 設計モードのショートカット
  if (e.code === 'Escape' && !elTexModal.classList.contains('hidden')) {
    closeTexModal();
    return;
  }
  if (e.code === 'KeyB') setTool('place');
  else if (e.code === 'KeyE') setTool('erase');
  else if (e.code === 'KeyL') setTool('box');
  else if (e.code === 'KeyP') setTool('paint');
  else if (e.code === 'KeyI') setTool('pick');
  else if (e.code === 'Escape') {
    clearBoxState();
  } else if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    state.orbitKeys.add(e.code);
  }
});

window.addEventListener('keyup', (e) => {
  player.keys.delete(e.code);
  state.orbitKeys.delete(e.code);
});

// ---------- ボタン & 検索 & 感度イベント ----------
btnModeDesign.addEventListener('click', () => setMode('design'));
btnModePlay.addEventListener('click', () => setMode('play'));
document.getElementById('btn-exit-play').addEventListener('click', () => setMode('design'));

btnToggleFly.addEventListener('click', () => {
  player.flyMode = !player.flyMode;
  player.vel[1] = 0;
  updateFlyButton();
});

btnUndo.addEventListener('click', performUndo);
btnPlayUndo.addEventListener('click', performUndo);
btnRedo.addEventListener('click', performRedo);

elDesignSensSlider.addEventListener('input', () => setSensitivity(elDesignSensSlider.value));
elPlaySensSlider.addEventListener('input', () => setSensitivity(elPlaySensSlider.value));

elBlockSearch.addEventListener('input', () => {
  state.searchQuery = elBlockSearch.value;
  renderCategoryTabs();
  renderPalette();
  renderHotbar();
  elCustomForm.classList.toggle('hidden', Boolean(state.searchQuery.trim()) || state.activeCategory !== 'custom');
});

elToolList.addEventListener('click', (e) => {
  const btn = e.target.closest('.tool-btn');
  if (btn) setTool(btn.dataset.tool);
});

document.getElementById('btn-mirror-x').addEventListener('click', (e) => {
  renderer.mirrorX = !renderer.mirrorX;
  e.currentTarget.classList.toggle('active', renderer.mirrorX);
  showToast(`X軸対称: ${renderer.mirrorX ? 'ON' : 'OFF'}`);
});

document.getElementById('btn-mirror-z').addEventListener('click', (e) => {
  renderer.mirrorZ = !renderer.mirrorZ;
  e.currentTarget.classList.toggle('active', renderer.mirrorZ);
  showToast(`Z軸対称: ${renderer.mirrorZ ? 'ON' : 'OFF'}`);
});

document.getElementById('btn-edges').addEventListener('click', (e) => {
  renderer.showEdges = !renderer.showEdges;
  e.currentTarget.classList.toggle('active', renderer.showEdges);
});

document.getElementById('btn-grid').addEventListener('click', (e) => {
  renderer.showGrid = !renderer.showGrid;
  e.currentTarget.classList.toggle('active', renderer.showGrid);
});

document.getElementById('btn-sample').addEventListener('click', () => {
  clearBoxState();
  world.loadSampleHouse();
  showToast('マイクラ風サンプル家を読み込みました');
});

document.getElementById('btn-clear').addEventListener('click', () => {
  if (world.blocks.size === 0) return;
  clearBoxState();
  world.clear();
  showToast('すべてのブロックを消去しました (戻すボタン / Ctrl+Z で戻せます)');
});

document.getElementById('btn-export').addEventListener('click', () => {
  const payload = {
    app: 'MC Blueprint Studio',
    exportedAt: new Date().toISOString(),
    customBlocks: registry.serializeCustom(),
    world: world.serialize(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'minecraft-blueprint.json';
  a.click();
  URL.revokeObjectURL(url);
  showToast('設計データ(JSON)を保存しました');
});

const fileInput = document.getElementById('file-import');
document.getElementById('btn-import').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (data.customBlocks) registry.loadCustom(data.customBlocks);
    if (data.world) world.deserialize(data.world);
    else if (data.voxels) world.deserialize(data);
    renderPalette();
    renderHotbar();
    showToast('設計データを読み込みました');
  } catch {
    showToast('JSONの読み込みに失敗しました');
  }
  fileInput.value = '';
});

elCustomForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const colorInput = document.getElementById('custom-color-picker');
  const nameInput = document.getElementById('custom-color-name');
  const added = registry.addCustomColor(nameInput.value, colorInput.value);
  nameInput.value = '';
  selectBlock(added.id, true);
  saveToStorage();
  showToast(`自作ブロック「${added.name}」を追加しました`);
});

document.getElementById('btn-cam-iso').addEventListener('click', () => {
  renderer.cameraTarget = [world.size / 2, 3.0, world.size / 2];
  renderer.cameraYaw = Math.PI * 0.25;
  renderer.cameraPitch = 0.56;
  renderer.cameraDistance = 36;
});

document.getElementById('btn-cam-top').addEventListener('click', () => {
  renderer.cameraTarget = [world.size / 2, 0.0, world.size / 2];
  renderer.cameraYaw = 0;
  renderer.cameraPitch = Math.PI / 2 - 0.05;
  renderer.cameraDistance = 82;
});

document.getElementById('btn-cam-front').addEventListener('click', () => {
  renderer.cameraTarget = [world.size / 2, 5.0, world.size / 2];
  renderer.cameraYaw = 0;
  renderer.cameraPitch = 0.22;
  renderer.cameraDistance = 38;
});

elLayerSlider.addEventListener('input', () => {
  const val = Number(elLayerSlider.value);
  renderer.maxLayerY = val;
  renderer.dirty = true;
  elLayerValue.textContent = String(val);
  state.blueprintY = val;
  elBlueprintSlider.value = String(val);
  elBlueprintValue.textContent = String(val);
  renderBlueprint2D();
  renderMaterials();
});

document.getElementById('btn-layer-all').addEventListener('click', () => {
  renderer.maxLayerY = world.height - 1;
  renderer.dirty = true;
  elLayerSlider.value = String(world.height - 1);
  elLayerValue.textContent = String(world.height - 1);
  renderMaterials();
});

elBlueprintSlider.addEventListener('input', () => {
  state.blueprintY = Number(elBlueprintSlider.value);
  elBlueprintValue.textContent = String(state.blueprintY);
  renderBlueprint2D();
});

world.onChange(() => {
  renderBlueprint2D();
  renderMaterials();
  saveToStorage();
});

// ---------- 本家テクスチャ / リソースパック自動検出＆切替 ----------
let cachedServerTexInfo = null;

function updateTexPackButton() {
  if (registry.officialEnabled) {
    btnTexPack.classList.add('active');
    btnTexPack.textContent = '公式テクスチャ';
    btnTexPack.title = `適用中: ${registry.officialSourceName || '公式テクスチャ'} / クリックで手順＆切替を開く`;
    elTexModalStatus.textContent = `現在: ${registry.officialSourceName || '公式テクスチャ'} を適用中`;
    btnTexReset.classList.remove('hidden');
  } else {
    btnTexPack.classList.remove('active');
    btnTexPack.textContent = 'テクスチャ読込';
    btnTexPack.title = 'マイクラ公式(.jar)やリソースパック(.zip)の読み込み手順・選択を開く';
    elTexModalStatus.textContent = '現在: オリジナルドット絵（標準）';
    btnTexReset.classList.add('hidden');
  }
}

function openTexModal() {
  updateTexPackButton();
  elTexModal.classList.remove('hidden');
}

function closeTexModal() {
  elTexModal.classList.add('hidden');
  elTexDropzone.classList.remove('dragover');
}

async function handleTexPackFile(file) {
  if (!file) return;
  try {
    showToast(`「${file.name}」のテクスチャを読み込み中...`);
    const count = await registry.loadResourcePackFile(file);
    updateTexPackButton();
    closeTexModal();
    showToast(`「${file.name}」から ${count} 枚のブロックテクスチャを読み込みました！`);
  } catch (err) {
    showToast(err?.message || 'テクスチャパックの読み込みに失敗しました');
  }
}

async function autoLoadMinecraftTextures() {
  // ローカル開発サーバー以外（GitHub Pages / Netlify 等の静的公開時）はAPIを呼ばずクリーンに起動
  const host = window.location.hostname;
  if (host !== '127.0.0.1' && host !== 'localhost') return;
  try {
    const res = await fetch('/api/textures/info');
    if (!res.ok) return;
    const info = await res.json();
    cachedServerTexInfo = info;
    if (info.available) {
      const ok = await registry.enableServerOfficialTextures(info);
      updateTexPackButton();
      if (ok) {
        showToast(`${info.sourceName} の公式テクスチャ(${info.count}種)を自動適用しました！`);
      }
    }
  } catch {
    // サーバー未対応時は標準ドット絵のまま動作
  }
}

registry.onTextureUpdate(() => {
  renderer.dirty = true;
  const cur = registry.get(state.selectedBlockId);
  if (cur && cur.iconUrl) {
    elSelectedIcon.src = cur.iconUrl;
  }
  renderPalette();
  renderHotbar();
  renderMaterials();
});

btnTexPack.addEventListener('click', async (e) => {
  if (e.shiftKey) {
    if (registry.officialEnabled) {
      registry.disableOfficialTextures();
      updateTexPackButton();
      showToast('標準プロシージャル・ドット絵に切り替えました');
    } else if (cachedServerTexInfo && cachedServerTexInfo.available) {
      await registry.enableServerOfficialTextures(cachedServerTexInfo);
      updateTexPackButton();
      showToast(`${cachedServerTexInfo.sourceName} の公式テクスチャを再適用しました`);
    }
    return;
  }
  openTexModal();
});

btnTexModalClose.addEventListener('click', closeTexModal);
elTexModal.addEventListener('click', (e) => {
  if (e.target === elTexModal) closeTexModal();
});

btnTexChoose.addEventListener('click', () => fileTexPack.click());

btnTexReset.addEventListener('click', () => {
  registry.disableOfficialTextures();
  updateTexPackButton();
  showToast('標準プロシージャル・ドット絵に戻しました');
});

btnCopyMcPath.addEventListener('click', async () => {
  const pathText = elMcVersionsPath.textContent.trim();
  try {
    await navigator.clipboard.writeText(pathText);
    showToast('フォルダパスをコピーしました！');
  } catch {
    showToast('パスを選択して Ctrl+C でコピーしてください');
  }
});

elTexDropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  elTexDropzone.classList.add('dragover');
});
elTexDropzone.addEventListener('dragleave', () => {
  elTexDropzone.classList.remove('dragover');
});
elTexDropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  elTexDropzone.classList.remove('dragover');
  const file = e.dataTransfer?.files?.[0];
  if (file) handleTexPackFile(file);
});

fileTexPack.addEventListener('change', async () => {
  const file = fileTexPack.files?.[0];
  await handleTexPackFile(file);
  fileTexPack.value = '';
});

// ---------- 初期化 ----------
loadSettings();
setSensitivity(state.lookSensitivity);
if (!loadFromStorage()) {
  world.loadSampleHouse();
}
setCategory('stone');
selectBlock('stone_bricks');
setTool('place');
renderBlueprint2D();
renderMaterials();
updateTexPackButton();
autoLoadMinecraftTextures();

// ---------- メインループ ----------
let lastTime = performance.now();

function buildOverlays(hit) {
  const selected = registry.get(state.selectedBlockId);
  const rgb = selected ? selected.rgb : [0.4, 0.8, 1.0];

  if (state.mode === 'design' && state.tool === 'box' && state.box) {
    return {
      boxStart: state.box.start,
      boxEnd: state.box.end,
      boxAction: state.box.action,
      boxStage: state.box.stage,
      previewColor: rgb,
    };
  }

  if (!hit) return {};

  const ghostBoxes = [];
  const isEraseLike = state.mode === 'design' && state.tool === 'erase';
  const isPaintOrPick = state.mode === 'design' && (state.tool === 'paint' || state.tool === 'pick');

  if (isEraseLike && hit.block) {
    const targets = world.expandSymmetry(
      [{ x: hit.block[0], y: hit.block[1], z: hit.block[2] }],
      renderer.mirrorX,
      renderer.mirrorZ
    );
    for (const t of targets) {
      ghostBoxes.push({
        pos: [t.x, t.y, t.z],
        fill: [0.97, 0.32, 0.32, 0.32],
        line: [1.0, 0.45, 0.45, 0.98],
      });
    }
  } else if (isPaintOrPick && hit.block) {
    ghostBoxes.push({
      pos: hit.block,
      fill: [rgb[0], rgb[1], rgb[2], 0.38],
      line: [1.0, 1.0, 1.0, 0.98],
    });
  } else {
    const placed = resolvePlacement(state.selectedBlockId, hit, true);
    if (placed.pos) {
      const targets = state.mode === 'design'
        ? world.expandSymmetry(
            [{ x: placed.pos[0], y: placed.pos[1], z: placed.pos[2], blockId: placed.val }],
            renderer.mirrorX,
            renderer.mirrorZ
          )
        : [{ x: placed.pos[0], y: placed.pos[1], z: placed.pos[2], blockId: placed.val }];

      for (const t of targets) {
        const parsed = parseBlockVal(t.blockId);
        const subBoxes = getBlockBoxes(selected, parsed.meta, world, t.x, t.y, t.z, registry, renderer.maxLayerY);
        ghostBoxes.push({
          pos: [t.x, t.y, t.z],
          boxes: subBoxes,
          fill: [rgb[0], rgb[1], rgb[2], 0.34],
          line: [1.0, 1.0, 1.0, 0.92],
        });
      }
    }
  }

  return { ghostBoxes };
}

function animate(now) {
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  if (state.mode === 'play') {
    player.update(dt);
    const cam = player.getCamera();
    const hit = computeHoverHit();
    const overlays = buildOverlays(hit);
    renderer.render(cam, overlays);

    const px = player.pos[0].toFixed(1);
    const py = player.pos[1].toFixed(1);
    const pz = player.pos[2].toFixed(1);
    elCoord.textContent = `プレイヤー: X ${px}  Y ${py}  Z ${pz}${getPlacementBadgeText()}`;
  } else {
    if (state.orbitKeys.size > 0) {
      const moveSpeed = 22 * Math.min(dt, 0.05);
      let mf = 0, mr = 0;
      if (state.orbitKeys.has('KeyW') || state.orbitKeys.has('ArrowUp')) mf += 1;
      if (state.orbitKeys.has('KeyS') || state.orbitKeys.has('ArrowDown')) mf -= 1;
      if (state.orbitKeys.has('KeyD') || state.orbitKeys.has('ArrowRight')) mr += 1;
      if (state.orbitKeys.has('KeyA') || state.orbitKeys.has('ArrowLeft')) mr -= 1;

      const fwdX = -Math.sin(renderer.cameraYaw);
      const fwdZ = -Math.cos(renderer.cameraYaw);
      const rightX = Math.cos(renderer.cameraYaw);
      const rightZ = -Math.sin(renderer.cameraYaw);

      renderer.cameraTarget[0] += (fwdX * mf + rightX * mr) * moveSpeed;
      renderer.cameraTarget[2] += (fwdZ * mf + rightZ * mr) * moveSpeed;
    }

    const hit = computeHoverHit();
    const overlays = buildOverlays(hit);
    renderer.render(null, overlays);

    if (state.box) {
      const e = state.box.end;
      elCoord.textContent = `ボックス終点: X ${e[0]}  Y ${e[1]}  Z ${e[2]}`;
    } else if (hit) {
      const p = (state.tool === 'erase' || state.tool === 'paint' || state.tool === 'pick') && hit.block
        ? hit.block
        : (hit.place || hit.block);
      if (p) {
        elCoord.textContent = `座標: X ${p[0]}  Y ${p[1]}  Z ${p[2]}${getPlacementBadgeText()}`;
      }
    } else {
      elCoord.textContent = `座標: --${getPlacementBadgeText()}`;
    }
  }

  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);
