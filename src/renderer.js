/**
 * WebGL2 ボクセルレンダラー（マインクラフト風 立体形状・自動接続・雲＆太陽対応版）
 * - 16x16 ピクセルアート・テクスチャアトラス (NEARESTフィルタでくっきりドット描画)
 * - フルブロック / ハーフブロック / 階段(角自動接続) / 柵 / 柵門 / 塀 / ガラス板 / ドア / トラップドア / 松明 / ランタン / 鎖 / 花 / カーペット対応
 * - 不透明パス(カットアウト含む) + 半透明パス(ガラス・水・氷)の2パス描画
 * - テストプレイ時のマイクラ風四角い太陽＆流れるブロック雲
 */

import { mat4Perspective, mat4LookAt, mat4Multiply, mat4Invert } from './raycast.js';
import { parseKey, parseBlockVal } from './world.js';

const VOXEL_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aAtlasUv;
layout(location = 3) in vec2 aLocalUv;
layout(location = 4) in float aAo;
layout(location = 5) in float aEmissive;

uniform mat4 uViewProj;

out vec3 vNormal;
out vec2 vAtlasUv;
out vec2 vLocalUv;
out float vAo;
out float vEmissive;
out vec3 vWorldPos;

void main() {
  vNormal = aNormal;
  vAtlasUv = aAtlasUv;
  vLocalUv = aLocalUv;
  vAo = aAo;
  vEmissive = aEmissive;
  vWorldPos = aPosition;
  gl_Position = uViewProj * vec4(aPosition, 1.0);
}
`;

const VOXEL_FS = `#version 300 es
precision highp float;

in vec3 vNormal;
in vec2 vAtlasUv;
in vec2 vLocalUv;
in float vAo;
in float vEmissive;
in vec3 vWorldPos;

uniform sampler2D uAtlas;
uniform float uShowEdges;
uniform vec3 uFogColor;
uniform vec3 uCameraPos;

out vec4 outColor;

void main() {
  vec4 tex = texture(uAtlas, vAtlasUv);
  if (tex.a < 0.08) discard;

  vec3 lightDir = normalize(vec3(0.55, 0.85, 0.42));
  float ndl = max(dot(vNormal, lightDir), 0.0);

  float faceShade = 0.88;
  if (vNormal.y > 0.5) faceShade = 1.04;
  else if (vNormal.y < -0.5) faceShade = 0.64;
  else if (abs(vNormal.x) > 0.5) faceShade = 0.91;
  else faceShade = 0.83;

  float lighting = (0.60 + 0.40 * ndl) * faceShade;
  float aoFactor = mix(0.62, 1.0, vAo);

  float shade = mix(lighting * aoFactor, 1.08, vEmissive);
  vec3 col = tex.rgb * shade;

  // ブロックの1マス境界線（vLocalUv.x >= 0 のフル系パーツのみ適用）
  if (uShowEdges > 0.5 && vLocalUv.x >= 0.0 && tex.a > 0.85) {
    vec2 edgeDist = min(vLocalUv, 1.0 - vLocalUv);
    vec2 fw = fwidth(vLocalUv) * 1.1;
    float border = 1.0 - min(
      smoothstep(0.0, max(fw.x, 0.018), edgeDist.x),
      smoothstep(0.0, max(fw.y, 0.018), edgeDist.y)
    );
    float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
    vec3 lineCol = lum < 0.22 ? vec3(0.45, 0.49, 0.56) : col * 0.72;
    col = mix(col, lineCol, border * 0.24);
  }

  float dist = distance(vWorldPos, uCameraPos);
  float fog = clamp((dist - 125.0) / 165.0, 0.0, 0.42);
  col = mix(col, uFogColor, fog);

  outColor = vec4(col, tex.a);
}
`;

const SIMPLE_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec4 aColor;

uniform mat4 uViewProj;
out vec4 vColor;

void main() {
  vColor = aColor;
  gl_Position = uViewProj * vec4(aPosition, 1.0);
}
`;

const SIMPLE_FS = `#version 300 es
precision highp float;

in vec4 vColor;
out vec4 outColor;

void main() {
  outColor = vColor;
}
`;

// 6面の基本定義
const FACES = [
  {
    key: 'up', slot: 'top', normal: [0, 1, 0],
    verts: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
    uvs: [[0, 1], [1, 1], [1, 0], [0, 0]],
    uAxis: [1, 0, 0], vAxis: [0, 0, -1],
  },
  {
    key: 'down', slot: 'bottom', normal: [0, -1, 0],
    verts: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    uAxis: [1, 0, 0], vAxis: [0, 0, 1],
  },
  {
    key: 'e', slot: 'side', normal: [1, 0, 0],
    verts: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
    uvs: [[0, 1], [1, 1], [1, 0], [0, 0]],
    uAxis: [0, 0, -1], vAxis: [0, 1, 0],
  },
  {
    key: 'w', slot: 'side', normal: [-1, 0, 0],
    verts: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
    uvs: [[0, 1], [1, 1], [1, 0], [0, 0]],
    uAxis: [0, 0, 1], vAxis: [0, 1, 0],
  },
  {
    key: 's', slot: 'side', normal: [0, 0, 1],
    verts: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    uvs: [[0, 1], [1, 1], [1, 0], [0, 0]],
    uAxis: [1, 0, 0], vAxis: [0, 1, 0],
  },
  {
    key: 'n', slot: 'side', normal: [0, 0, -1],
    verts: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
    uvs: [[0, 1], [1, 1], [1, 0], [0, 0]],
    uAxis: [-1, 0, 0], vAxis: [0, 1, 0],
  },
];

const DIR_VEC = {
  n: [0, -1],
  s: [0, 1],
  e: [1, 0],
  w: [-1, 0],
};

function isPerpendicularDir(a, b) {
  return ((a === 'n' || a === 's') && (b === 'e' || b === 'w')) ||
         ((a === 'e' || a === 'w') && (b === 'n' || b === 's'));
}

function halfRectXZ(dir) {
  if (dir === 'n') return [0, 0, 1, 0.5];
  if (dir === 's') return [0, 0.5, 1, 1];
  if (dir === 'e') return [0.5, 0, 1, 1];
  return [0, 0, 0.5, 1]; // 'w'
}

function intersectRectXZ(a, b) {
  return [
    Math.max(a[0], b[0]),
    Math.max(a[1], b[1]),
    Math.min(a[2], b[2]),
    Math.min(a[3], b[3]),
  ];
}

function oppositeDir(dir) {
  if (dir === 'n') return 's';
  if (dir === 's') return 'n';
  if (dir === 'e') return 'w';
  return 'e';
}

function canFenceConnect(neighborBlock, neighborMeta) {
  if (!neighborBlock) return false;
  if (neighborBlock.shape === 'fence' || neighborBlock.shape === 'fence_gate' || neighborBlock.shape === 'wall') return true;
  if (neighborBlock.shape === 'slab' && neighborMeta?.h === 'double') return true;
  return neighborBlock.isFullCube && !neighborBlock.transparent && !neighborBlock.cutout;
}

function canPaneConnect(neighborBlock, neighborMeta) {
  if (!neighborBlock) return false;
  if (neighborBlock.shape === 'pane' || neighborBlock.shape === 'wall' || neighborBlock.shape === 'fence') return true;
  if (neighborBlock.shape === 'slab' && neighborMeta?.h === 'double') return true;
  return neighborBlock.isFullCube;
}

/**
 * ブロックの形状・向き・隣接接続に応じたローカル座標ボックス群 [x0, y0, z0, x1, y1, z1] を返す
 * レンダラー・ゴーストプレビュー・一人称衝突判定で完全共有！
 */
export function getBlockBoxes(block, meta = {}, world = null, x = 0, y = 0, z = 0, registry = null, maxLayerY = 999) {
  if (!block) return [[0, 0, 0, 1, 1, 1]];
  const shape = block.shape || 'cube';
  const f = meta.f || 's';
  const h = meta.h || 'bottom';
  const open = meta.o === '1';

  const getNeighbor = (dx, dy, dz) => {
    if (!world || !registry) return null;
    const ny = y + dy;
    if (ny > maxLayerY) return null;
    const raw = world.get(x + dx, ny, z + dz);
    if (!raw) return null;
    const parsed = parseBlockVal(raw);
    const nb = registry.get(parsed.id);
    return nb ? { block: nb, meta: parsed.meta } : null;
  };

  if (shape === 'cube' || shape === 'pillar') {
    return [[0, 0, 0, 1, 1, 1]];
  }

  if (shape === 'path') {
    return [[0, 0, 0, 1, 15 / 16, 1]];
  }

  if (shape === 'slab') {
    if (h === 'double') return [[0, 0, 0, 1, 1, 1]];
    if (h === 'top') return [[0, 0.5, 0, 1, 1, 1]];
    return [[0, 0, 0, 1, 0.5, 1]];
  }

  if (shape === 'stairs') {
    const facing = meta.f || 'n';
    const isTop = h === 'top';
    const baseBox = isTop ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1];
    const sy0 = isTop ? 0 : 0.5;
    const sy1 = isTop ? 0.5 : 1;
    const mainRect = halfRectXZ(facing);

    // 階段コーナー自動接続（マイクラ準拠）
    if (world && registry) {
      const [dx, dz] = DIR_VEC[facing];
      const frontNb = getNeighbor(dx, 0, dz);
      if (frontNb && frontNb.block.shape === 'stairs' && (frontNb.meta.h || 'bottom') === (isTop ? 'top' : 'bottom')) {
        const nf = frontNb.meta.f || 'n';
        if (isPerpendicularDir(facing, nf)) {
          // 反対側に同じ向きの階段があれば外角化しない
          const [sdx, sdz] = DIR_VEC[oppositeDir(nf)];
          const sideNb = getNeighbor(sdx, 0, sdz);
          const locked = sideNb && sideNb.block.shape === 'stairs' &&
            (sideNb.meta.f || 'n') === facing &&
            (sideNb.meta.h || 'bottom') === (isTop ? 'top' : 'bottom');
          if (!locked) {
            const corner = intersectRectXZ(mainRect, halfRectXZ(nf));
            return [baseBox, [corner[0], sy0, corner[1], corner[2], sy1, corner[3]]];
          }
        }
      }

      const backNb = getNeighbor(-dx, 0, -dz);
      if (backNb && backNb.block.shape === 'stairs' && (backNb.meta.h || 'bottom') === (isTop ? 'top' : 'bottom')) {
        const nf = backNb.meta.f || 'n';
        if (isPerpendicularDir(facing, nf)) {
          const [sdx, sdz] = DIR_VEC[nf];
          const sideNb = getNeighbor(sdx, 0, sdz);
          const locked = sideNb && sideNb.block.shape === 'stairs' &&
            (sideNb.meta.f || 'n') === facing &&
            (sideNb.meta.h || 'bottom') === (isTop ? 'top' : 'bottom');
          if (!locked) {
            const extra = intersectRectXZ(halfRectXZ(oppositeDir(facing)), halfRectXZ(nf));
            return [
              baseBox,
              [mainRect[0], sy0, mainRect[1], mainRect[2], sy1, mainRect[3]],
              [extra[0], sy0, extra[1], extra[2], sy1, extra[3]],
            ];
          }
        }
      }
    }

    return [baseBox, [mainRect[0], sy0, mainRect[1], mainRect[2], sy1, mainRect[3]]];
  }

  if (shape === 'fence') {
    const boxes = [[6 / 16, 0, 6 / 16, 10 / 16, 1, 10 / 16]];
    const nN = getNeighbor(0, 0, -1);
    const nS = getNeighbor(0, 0, 1);
    const nE = getNeighbor(1, 0, 0);
    const nW = getNeighbor(-1, 0, 0);

    if (nN && canFenceConnect(nN.block, nN.meta)) {
      boxes.push([7 / 16, 6 / 16, 0, 9 / 16, 9 / 16, 6 / 16]);
      boxes.push([7 / 16, 12 / 16, 0, 9 / 16, 15 / 16, 6 / 16]);
    }
    if (nS && canFenceConnect(nS.block, nS.meta)) {
      boxes.push([7 / 16, 6 / 16, 10 / 16, 9 / 16, 9 / 16, 1]);
      boxes.push([7 / 16, 12 / 16, 10 / 16, 9 / 16, 15 / 16, 1]);
    }
    if (nE && canFenceConnect(nE.block, nE.meta)) {
      boxes.push([10 / 16, 6 / 16, 7 / 16, 1, 9 / 16, 9 / 16]);
      boxes.push([10 / 16, 12 / 16, 7 / 16, 1, 15 / 16, 9 / 16]);
    }
    if (nW && canFenceConnect(nW.block, nW.meta)) {
      boxes.push([0, 6 / 16, 7 / 16, 6 / 16, 9 / 16, 9 / 16]);
      boxes.push([0, 12 / 16, 7 / 16, 6 / 16, 15 / 16, 9 / 16]);
    }
    return boxes;
  }

  if (shape === 'fence_gate') {
    const alongX = f === 'n' || f === 's';
    if (alongX) {
      const boxes = [
        [0, 5 / 16, 7 / 16, 2 / 16, 1, 9 / 16],
        [14 / 16, 5 / 16, 7 / 16, 1, 1, 9 / 16],
      ];
      if (!open) {
        boxes.push([2 / 16, 6 / 16, 7 / 16, 14 / 16, 9 / 16, 9 / 16]);
        boxes.push([2 / 16, 12 / 16, 7 / 16, 14 / 16, 15 / 16, 9 / 16]);
        boxes.push([6 / 16, 9 / 16, 7 / 16, 10 / 16, 12 / 16, 9 / 16]);
      } else {
        const z0 = f === 's' ? 1 / 16 : 9 / 16;
        const z1 = f === 's' ? 7 / 16 : 15 / 16;
        boxes.push([0, 6 / 16, z0, 2 / 16, 15 / 16, z1]);
        boxes.push([14 / 16, 6 / 16, z0, 1, 15 / 16, z1]);
      }
      return boxes;
    } else {
      const boxes = [
        [7 / 16, 5 / 16, 0, 9 / 16, 1, 2 / 16],
        [7 / 16, 5 / 16, 14 / 16, 9 / 16, 1, 1],
      ];
      if (!open) {
        boxes.push([7 / 16, 6 / 16, 2 / 16, 9 / 16, 9 / 16, 14 / 16]);
        boxes.push([7 / 16, 12 / 16, 2 / 16, 9 / 16, 15 / 16, 14 / 16]);
        boxes.push([7 / 16, 9 / 16, 6 / 16, 9 / 16, 12 / 16, 10 / 16]);
      } else {
        const x0 = f === 'e' ? 1 / 16 : 9 / 16;
        const x1 = f === 'e' ? 7 / 16 : 15 / 16;
        boxes.push([x0, 6 / 16, 0, x1, 15 / 16, 2 / 16]);
        boxes.push([x0, 6 / 16, 14 / 16, x1, 15 / 16, 1]);
      }
      return boxes;
    }
  }

  if (shape === 'wall') {
    const cN = canFenceConnect(getNeighbor(0, 0, -1)?.block, getNeighbor(0, 0, -1)?.meta);
    const cS = canFenceConnect(getNeighbor(0, 0, 1)?.block, getNeighbor(0, 0, 1)?.meta);
    const cE = canFenceConnect(getNeighbor(1, 0, 0)?.block, getNeighbor(1, 0, 0)?.meta);
    const cW = canFenceConnect(getNeighbor(-1, 0, 0)?.block, getNeighbor(-1, 0, 0)?.meta);
    const hasUp = Boolean(getNeighbor(0, 1, 0));

    const straightZ = cN && cS && !cE && !cW && !hasUp;
    const straightX = cE && cW && !cN && !cS && !hasUp;
    if (straightZ) return [[5 / 16, 0, 0, 11 / 16, 14 / 16, 1]];
    if (straightX) return [[0, 0, 5 / 16, 1, 14 / 16, 11 / 16]];

    const boxes = [[4 / 16, 0, 4 / 16, 12 / 16, 1, 12 / 16]];
    if (cN) boxes.push([5 / 16, 0, 0, 11 / 16, 14 / 16, 4 / 16]);
    if (cS) boxes.push([5 / 16, 0, 12 / 16, 11 / 16, 14 / 16, 1]);
    if (cE) boxes.push([12 / 16, 0, 5 / 16, 1, 14 / 16, 11 / 16]);
    if (cW) boxes.push([0, 0, 5 / 16, 4 / 16, 14 / 16, 11 / 16]);
    return boxes;
  }

  if (shape === 'pane') {
    const cN = canPaneConnect(getNeighbor(0, 0, -1)?.block, getNeighbor(0, 0, -1)?.meta);
    const cS = canPaneConnect(getNeighbor(0, 0, 1)?.block, getNeighbor(0, 0, 1)?.meta);
    const cE = canPaneConnect(getNeighbor(1, 0, 0)?.block, getNeighbor(1, 0, 0)?.meta);
    const cW = canPaneConnect(getNeighbor(-1, 0, 0)?.block, getNeighbor(-1, 0, 0)?.meta);

    if (!cN && !cS && !cE && !cW) {
      return [
        [7 / 16, 0, 2 / 16, 9 / 16, 1, 14 / 16],
        [2 / 16, 0, 7 / 16, 14 / 16, 1, 9 / 16],
      ];
    }
    const boxes = [[7 / 16, 0, 7 / 16, 9 / 16, 1, 9 / 16]];
    if (cN) boxes.push([7 / 16, 0, 0, 9 / 16, 1, 7 / 16]);
    if (cS) boxes.push([7 / 16, 0, 9 / 16, 9 / 16, 1, 1]);
    if (cE) boxes.push([9 / 16, 0, 7 / 16, 1, 1, 9 / 16]);
    if (cW) boxes.push([0, 0, 7 / 16, 7 / 16, 1, 9 / 16]);
    return boxes;
  }

  if (shape === 'door') {
    const eff = open
      ? ({ n: 'w', w: 's', s: 'e', e: 'n' }[f] || 'e')
      : f;
    if (eff === 'n') return [[0, 0, 0, 1, 1, 3 / 16]];
    if (eff === 's') return [[0, 0, 13 / 16, 1, 1, 1]];
    if (eff === 'w') return [[0, 0, 0, 3 / 16, 1, 1]];
    return [[13 / 16, 0, 0, 1, 1, 1]];
  }

  if (shape === 'trapdoor') {
    if (!open) {
      return h === 'top'
        ? [[0, 13 / 16, 0, 1, 1, 1]]
        : [[0, 0, 0, 1, 3 / 16, 1]];
    }
    if (f === 'n') return [[0, 0, 0, 1, 1, 3 / 16]];
    if (f === 's') return [[0, 0, 13 / 16, 1, 1, 1]];
    if (f === 'w') return [[0, 0, 0, 3 / 16, 1, 1]];
    return [[13 / 16, 0, 0, 1, 1, 1]];
  }

  if (shape === 'carpet') {
    return [[0, 0, 0, 1, 1 / 16, 1]];
  }

  if (shape === 'pressure_plate') {
    return [[1 / 16, 0, 1 / 16, 15 / 16, 1 / 16, 15 / 16]];
  }

  if (shape === 'button') {
    if (meta.f === 'n') return [[5 / 16, 6 / 16, 0, 11 / 16, 10 / 16, 2 / 16]];
    if (meta.f === 's') return [[5 / 16, 6 / 16, 14 / 16, 11 / 16, 10 / 16, 1]];
    if (meta.f === 'w') return [[0, 6 / 16, 5 / 16, 2 / 16, 10 / 16, 11 / 16]];
    if (meta.f === 'e') return [[14 / 16, 6 / 16, 5 / 16, 1, 10 / 16, 11 / 16]];
    return [[5 / 16, 0, 6 / 16, 11 / 16, 2 / 16, 10 / 16]];
  }

  if (shape === 'sign') {
    const alongX = f === 'n' || f === 's';
    if (alongX) {
      return [
        [7 / 16, 0, 7 / 16, 9 / 16, 9 / 16, 9 / 16],
        [1 / 16, 9 / 16, 7 / 16, 15 / 16, 16 / 16, 9 / 16],
      ];
    }
    return [
      [7 / 16, 0, 7 / 16, 9 / 16, 9 / 16, 9 / 16],
      [7 / 16, 9 / 16, 1 / 16, 9 / 16, 16 / 16, 15 / 16],
    ];
  }

  if (shape === 'shelf') {
    if (f === 'n') return [[0, 0, 0, 1, 1, 6 / 16]];
    if (f === 's') return [[0, 0, 10 / 16, 1, 1, 1]];
    if (f === 'w') return [[0, 0, 0, 6 / 16, 1, 1]];
    return [[10 / 16, 0, 0, 1, 1, 1]];
  }

  if (shape === 'bed') {
    return [
      [0, 3 / 16, 0, 1, 9 / 16, 1],
      [0, 0, 0, 3 / 16, 3 / 16, 3 / 16],
      [13 / 16, 0, 0, 1, 3 / 16, 3 / 16],
      [0, 0, 13 / 16, 3 / 16, 3 / 16, 1],
      [13 / 16, 0, 13 / 16, 1, 3 / 16, 1],
    ];
  }

  if (shape === 'banner') {
    const alongX = f === 'n' || f === 's';
    if (alongX) {
      return [
        [7 / 16, 0, 7 / 16, 9 / 16, 1, 9 / 16],
        [2 / 16, 2 / 16, 6 / 16, 14 / 16, 1, 7.5 / 16],
      ];
    }
    return [
      [7 / 16, 0, 7 / 16, 9 / 16, 1, 9 / 16],
      [6 / 16, 2 / 16, 2 / 16, 7.5 / 16, 1, 14 / 16],
    ];
  }

  if (shape === 'candle') {
    return [[6.5 / 16, 0, 6.5 / 16, 9.5 / 16, 7 / 16, 9.5 / 16]];
  }

  if (shape === 'head') {
    return [[4 / 16, 0, 4 / 16, 12 / 16, 8 / 16, 12 / 16]];
  }

  if (shape === 'flat_wall') {
    if (f === 'n') return [[0, 0, 0, 1, 1, 1.5 / 16]];
    if (f === 's') return [[0, 0, 14.5 / 16, 1, 1, 1]];
    if (f === 'w') return [[0, 0, 0, 1.5 / 16, 1, 1]];
    return [[14.5 / 16, 0, 0, 1, 1, 1]];
  }

  if (shape === 'rod') {
    return [[6.5 / 16, 0, 6.5 / 16, 9.5 / 16, 1, 9.5 / 16]];
  }

  if (shape === 'torch') {
    if (meta.f === 'n') return [[7 / 16, 3 / 16, 1 / 16, 9 / 16, 13 / 16, 3 / 16]];
    if (meta.f === 's') return [[7 / 16, 3 / 16, 13 / 16, 9 / 16, 13 / 16, 15 / 16]];
    if (meta.f === 'w') return [[1 / 16, 3 / 16, 7 / 16, 3 / 16, 13 / 16, 9 / 16]];
    if (meta.f === 'e') return [[13 / 16, 3 / 16, 7 / 16, 15 / 16, 13 / 16, 9 / 16]];
    return [[7 / 16, 0, 7 / 16, 9 / 16, 10 / 16, 9 / 16]];
  }

  if (shape === 'lantern') {
    const dy = h === 'top' ? 1 / 16 : 0;
    const boxes = [
      [5 / 16, dy, 5 / 16, 11 / 16, dy + 7 / 16, 11 / 16],
      [6 / 16, dy + 7 / 16, 6 / 16, 10 / 16, dy + 9 / 16, 10 / 16],
    ];
    if (h === 'top') {
      boxes.push([7 / 16, dy + 9 / 16, 7 / 16, 9 / 16, 1, 9 / 16]);
    }
    return boxes;
  }

  if (shape === 'chain') {
    return [[6.5 / 16, 0, 6.5 / 16, 9.5 / 16, 1, 9.5 / 16]];
  }

  if (shape === 'cross') {
    return [[3 / 16, 0, 3 / 16, 13 / 16, 12 / 16, 13 / 16]];
  }

  return [[0, 0, 0, 1, 1, 1]];
}

function compileShader(gl, type, src) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader compile error: ${log}`);
  }
  return shader;
}

function createProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`Program link error: ${log}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return prog;
}

export class VoxelRenderer {
  constructor(canvas, world, registry) {
    this.canvas = canvas;
    this.world = world;
    this.registry = registry;

    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!gl) {
      throw new Error('お使いのブラウザは WebGL2 に対応していません。');
    }
    this.gl = gl;

    this.voxelProg = createProgram(gl, VOXEL_VS, VOXEL_FS);
    this.simpleProg = createProgram(gl, SIMPLE_VS, SIMPLE_FS);

    this.uVoxelViewProj = gl.getUniformLocation(this.voxelProg, 'uViewProj');
    this.uAtlas = gl.getUniformLocation(this.voxelProg, 'uAtlas');
    this.uShowEdges = gl.getUniformLocation(this.voxelProg, 'uShowEdges');
    this.uFogColor = gl.getUniformLocation(this.voxelProg, 'uFogColor');
    this.uCameraPos = gl.getUniformLocation(this.voxelProg, 'uCameraPos');
    this.uSimpleViewProj = gl.getUniformLocation(this.simpleProg, 'uViewProj');

    // テクスチャアトラス用 WebGL テクスチャ
    this.atlasTex = gl.createTexture();
    this.uploadedAtlasVersion = -1;
    this.syncAtlasTexture();

    // 不透明・半透明ボクセルバッファ
    this.opaqueVao = gl.createVertexArray();
    this.opaqueVbo = gl.createBuffer();
    this.opaqueVertexCount = 0;

    this.transVao = gl.createVertexArray();
    this.transVbo = gl.createBuffer();
    this.transVertexCount = 0;

    // 静的グリッド・床バッファ
    this.gridLineVao = gl.createVertexArray();
    this.gridLineVbo = gl.createBuffer();
    this.gridLineCount = 0;

    this.floorVao = gl.createVertexArray();
    this.floorVbo = gl.createBuffer();
    this.floorVertexCount = 0;

    // 動的オーバーレイ＆空
    this.overlayTriVao = gl.createVertexArray();
    this.overlayTriVbo = gl.createBuffer();
    this.overlayLineVao = gl.createVertexArray();
    this.overlayLineVbo = gl.createBuffer();

    this.setupVAOs();
    this.buildGridAndFloor();

    this.showEdges = true;
    this.showGrid = true;
    this.maxLayerY = world.height - 1;
    this.mirrorX = false;
    this.mirrorZ = false;
    this.skyColor = [0.10, 0.12, 0.17];
    this.startTime = performance.now();

    // テストプレイ用のマイクラ風ブロック雲の配置（64x64の広い空対応）
    this.clouds = [
      [-20, 56, -16, 18, 2.2, 10],
      [12, 58, -24, 22, 2.2, 12],
      [44, 57, -8, 16, 2.2, 9],
      [-28, 59, 24, 20, 2.2, 11],
      [18, 56, 30, 18, 2.2, 10],
      [56, 58, 38, 24, 2.2, 11],
      [0, 57, 68, 18, 2.2, 10],
      [48, 59, 76, 20, 2.2, 10],
    ];

    // オービットカメラ
    this.cameraTarget = [world.size / 2, 3.0, world.size / 2];
    this.cameraYaw = Math.PI * 0.25;
    this.cameraPitch = 0.56;
    this.cameraDistance = 36;

    this.viewProj = new Float32Array(16);
    this.invViewProj = new Float32Array(16);
    this.lastCameraPos = [0, 0, 0];

    this.dirty = true;
    this.world.onChange(() => {
      this.dirty = true;
    });
  }

  syncAtlasTexture() {
    const atlas = this.registry.atlas;
    if (this.uploadedAtlasVersion === atlas.version) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.uploadedAtlasVersion = atlas.version;
  }

  setupVAOs() {
    const gl = this.gl;

    const bindVoxel = (vao, vbo) => {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      const stride = 12 * 4;
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 6 * 4);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, 8 * 4);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 10 * 4);
      gl.enableVertexAttribArray(5);
      gl.vertexAttribPointer(5, 1, gl.FLOAT, false, stride, 11 * 4);
    };

    bindVoxel(this.opaqueVao, this.opaqueVbo);
    bindVoxel(this.transVao, this.transVbo);

    const bindSimple = (vao, vbo) => {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      const s = 7 * 4;
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, s, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, s, 3 * 4);
    };

    bindSimple(this.gridLineVao, this.gridLineVbo);
    bindSimple(this.floorVao, this.floorVbo);
    bindSimple(this.overlayTriVao, this.overlayTriVbo);
    bindSimple(this.overlayLineVao, this.overlayLineVbo);

    gl.bindVertexArray(null);
  }

  buildGridAndFloor() {
    const gl = this.gl;
    const S = this.world.size;

    const floorCol = [0.14, 0.16, 0.21, 1.0];
    const floorVerts = new Float32Array([
      0, -0.006, 0, ...floorCol,
      0, -0.006, S, ...floorCol,
      S, -0.006, S, ...floorCol,
      0, -0.006, 0, ...floorCol,
      S, -0.006, S, ...floorCol,
      S, -0.006, 0, ...floorCol,
    ]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.floorVbo);
    gl.bufferData(gl.ARRAY_BUFFER, floorVerts, gl.STATIC_DRAW);
    this.floorVertexCount = 6;

    const lines = [];
    const pushLine = (x1, y1, z1, x2, y2, z2, r, g, b, a) => {
      lines.push(x1, y1, z1, r, g, b, a, x2, y2, z2, r, g, b, a);
    };

    const y = 0.002;
    const majorStep = S >= 64 ? 8 : 4;
    for (let i = 0; i <= S; i++) {
      const isOuter = i === 0 || i === S;
      const isCenter = i === S / 2;
      const isMajor = i % majorStep === 0;
      let col = [0.24, 0.28, 0.36, 0.42];
      if (isMajor) col = [0.34, 0.40, 0.50, 0.72];
      if (isCenter) col = [0.46, 0.58, 0.78, 0.88];
      if (isOuter) col = [0.55, 0.65, 0.80, 0.95];

      pushLine(i, y, 0, i, y, S, ...col);
      pushLine(0, y, i, S, y, i, ...col);
    }

    pushLine(-0.2, 0.02, -0.2, 3.0, 0.02, -0.2, 0.95, 0.35, 0.35, 1.0);
    pushLine(-0.2, 0.02, -0.2, -0.2, 3.0, -0.2, 0.35, 0.92, 0.45, 1.0);
    pushLine(-0.2, 0.02, -0.2, -0.2, 0.02, 3.0, 0.35, 0.62, 0.98, 1.0);

    const lineArr = new Float32Array(lines);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.gridLineVbo);
    gl.bufferData(gl.ARRAY_BUFFER, lineArr, gl.STATIC_DRAW);
    this.gridLineCount = lines.length / 7;
  }

  /**
   * 隣接面の隠面カリング＆AOに使う「完全不透明な1x1x1キューブか？」判定
   */
  isFullOpaqueAt(x, y, z) {
    if (y > this.maxLayerY) return false;
    if (y < 0) return true;
    const raw = this.world.get(x, y, z);
    if (!raw) return false;
    const parsed = parseBlockVal(raw);
    const b = this.registry.get(parsed.id);
    if (!b || b.transparent || b.cutout) return false;
    if (b.shape === 'slab') return parsed.meta.h === 'double';
    return b.isFullCube;
  }

  computeVertexAO(bx, by, bz, face, uSign, vSign) {
    const [nx, ny, nz] = face.normal;
    const [ux, uy, uz] = face.uAxis;
    const [vx, vy, vz] = face.vAxis;

    const s1 = this.isFullOpaqueAt(bx + nx + ux * uSign, by + ny + uy * uSign, bz + nz + uz * uSign) ? 1 : 0;
    const s2 = this.isFullOpaqueAt(bx + nx + vx * vSign, by + ny + vy * vSign, bz + nz + vz * vSign) ? 1 : 0;
    const corner = this.isFullOpaqueAt(
      bx + nx + ux * uSign + vx * vSign,
      by + ny + uy * uSign + vy * vSign,
      bz + nz + uz * uSign + vz * vSign
    ) ? 1 : 0;

    const occ = (s1 && s2) ? 3 : (s1 + s2 + corner);
    return 1.0 - occ * 0.25;
  }

  getTileForFace(block, meta, faceKey) {
    const tiles = block.faceTiles;
    // 原木・柱の軸回転
    if (block.shape === 'pillar') {
      const axis = meta.a || 'y';
      if (axis === 'x') {
        return (faceKey === 'e' || faceKey === 'w') ? tiles.top : tiles.side;
      }
      if (axis === 'z') {
        return (faceKey === 'n' || faceKey === 's') ? tiles.top : tiles.side;
      }
    }
    // かまど・チェスト・ジャックオランタン等の正面テクスチャ
    if (block.directional) {
      const frontDir = meta.f || 's';
      if (faceKey === frontDir) return tiles.front || tiles.side;
    }
    if (faceKey === 'up') return tiles.top;
    if (faceKey === 'down') return tiles.bottom;
    return tiles.side;
  }

  /**
   * 任意サイズの部分ボックス (x0..x1, y0..y1, z0..z1) をUV自動クロップ付きで出力
   */
  emitSubBox(targetArr, bx, by, bz, box, block, meta, emissive, showEdge = false, stretchUv = false) {
    const [x0, y0, z0, x1, y1, z1] = box;
    const sx = x1 - x0;
    const sy = y1 - y0;
    const sz = z1 - z0;
    if (sx <= 0 || sy <= 0 || sz <= 0) return;

    const emitQuad = (faceKey, nx, ny, nz, p0, p1, p2, p3, uMin, vMin, uMax, vMax) => {
      const tile = this.getTileForFace(block, meta, faceKey);
      const du = tile.u1 - tile.u0;
      const dv = tile.v1 - tile.v0;
      const au0 = tile.u0 + du * (stretchUv ? 0 : uMin);
      const av0 = tile.v0 + dv * (stretchUv ? 0 : vMin);
      const au1 = tile.u0 + du * (stretchUv ? 1 : uMax);
      const av1 = tile.v0 + dv * (stretchUv ? 1 : vMax);

      // localUv: 境界線表示対象なら 0..1、細かいパーツは -1 で抑制
      const lu0 = showEdge ? 0 : -1;
      const lu1 = showEdge ? 1 : -1;
      const ao = 0.96;

      const push = (p, au, av, lu, lv) => {
        targetArr.push(
          bx + p[0], by + p[1], bz + p[2],
          nx, ny, nz,
          au, av,
          lu, lv,
          ao,
          emissive
        );
      };

      push(p0, au0, av1, lu0, lu1);
      push(p1, au1, av1, lu1, lu1);
      push(p2, au1, av0, lu1, lu0);

      push(p0, au0, av1, lu0, lu1);
      push(p2, au1, av0, lu1, lu0);
      push(p3, au0, av0, lu0, lu0);
    };

    // 上面 (+Y)
    emitQuad('up', 0, 1, 0,
      [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0],
      x0, z0, x1, z1);
    // 底面 (-Y)
    emitQuad('down', 0, -1, 0,
      [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
      x0, z0, x1, z1);
    // +X (East)
    emitQuad('e', 1, 0, 0,
      [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1],
      1 - z1, 1 - y1, 1 - z0, 1 - y0);
    // -X (West)
    emitQuad('w', -1, 0, 0,
      [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0],
      z0, 1 - y1, z1, 1 - y0);
    // +Z (South)
    emitQuad('s', 0, 0, 1,
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
      x0, 1 - y1, x1, 1 - y0);
    // -Z (North)
    emitQuad('n', 0, 0, -1,
      [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0],
      1 - x1, 1 - y1, 1 - x0, 1 - y0);
  }

  /**
   * X字クロス形状（花・草・鎖）を両面描画で出力
   */
  emitCross(targetArr, bx, by, bz, block, emissive, inset = 0.14) {
    const tile = block.faceTiles.side;
    const a = inset;
    const b = 1 - inset;
    const quads = [
      // 対角1 表・裏
      [[a, 0, a], [b, 0, b], [b, 1, b], [a, 1, a], [0.7, 0.3, -0.7]],
      [[b, 0, b], [a, 0, a], [a, 1, a], [b, 1, b], [-0.7, 0.3, 0.7]],
      // 対角2 表・裏
      [[a, 0, b], [b, 0, a], [b, 1, a], [a, 1, b], [0.7, 0.3, 0.7]],
      [[b, 0, a], [a, 0, b], [a, 1, b], [b, 1, a], [-0.7, 0.3, -0.7]],
    ];

    for (const [p0, p1, p2, p3, n] of quads) {
      const push = (p, u, v) => {
        targetArr.push(
          bx + p[0], by + p[1], bz + p[2],
          n[0], n[1], n[2],
          u, v,
          -1, -1,
          1.0,
          emissive
        );
      };
      push(p0, tile.u0, tile.v1);
      push(p1, tile.u1, tile.v1);
      push(p2, tile.u1, tile.v0);
      push(p0, tile.u0, tile.v1);
      push(p2, tile.u1, tile.v0);
      push(p3, tile.u0, tile.v0);
    }
  }

  rebuildMesh() {
    this.syncAtlasTexture();
    const gl = this.gl;
    const opaqueData = [];
    const transData = [];
    const world = this.world;
    const maxY = this.maxLayerY;
    const fallbackBlock = this.registry.get('white') || this.registry.getAll()[0];

    for (const [k, rawVal] of world.blocks) {
      const [x, y, z] = parseKey(k);
      if (y > maxY) continue;

      const parsed = parseBlockVal(rawVal);
      if (!parsed) continue;
      const block = this.registry.get(parsed.id) || fallbackBlock;
      const meta = parsed.meta;
      const isTrans = block.transparent;
      const emissive = block.emissive ? 1.0 : 0.0;
      const targetArr = isTrans ? transData : opaqueData;
      const shape = block.shape || 'cube';

      // 1. クロス植物・鎖
      if (shape === 'cross' || shape === 'chain') {
        const inset = shape === 'chain' ? 0.32 : 0.14;
        this.emitCross(targetArr, x, y, z, block, emissive, inset);
        continue;
      }

      // 2. フルキューブ（通常ブロック / 原木 / ダブルハーフ）: 隠面カリング + Vertex AO
      const isFullNow = block.isFullCube || (shape === 'slab' && meta.h === 'double');
      if (isFullNow) {
        for (const face of FACES) {
          const [nx, ny, nz] = face.normal;
          const nbx = x + nx, nby = y + ny, nbz = z + nz;

          if (nby <= maxY) {
            const nbRaw = world.get(nbx, nby, nbz);
            if (nbRaw) {
              const nbParsed = parseBlockVal(nbRaw);
              const neighbor = this.registry.get(nbParsed.id);
              const nbFullOpaque = this.isFullOpaqueAt(nbx, nby, nbz);
              if (!isTrans) {
                if (nbFullOpaque) continue;
              } else {
                if (nbParsed.id === parsed.id || nbFullOpaque) continue;
              }
            }
          }

          const tile = this.getTileForFace(block, meta, face.key);
          const aos = isTrans
            ? [1.0, 1.0, 1.0, 1.0]
            : [
                this.computeVertexAO(x, y, z, face, -1, -1),
                this.computeVertexAO(x, y, z, face, 1, -1),
                this.computeVertexAO(x, y, z, face, 1, 1),
                this.computeVertexAO(x, y, z, face, -1, 1),
              ];

          const pushVert = (idx) => {
            const v = face.verts[idx];
            const luv = face.uvs[idx];
            const au = luv[0] === 0 ? tile.u0 : tile.u1;
            const av = luv[1] === 0 ? tile.v0 : tile.v1;
            targetArr.push(
              x + v[0], y + v[1], z + v[2],
              nx, ny, nz,
              au, av,
              luv[0], luv[1],
              aos[idx],
              emissive
            );
          };

          if (aos[0] + aos[2] > aos[1] + aos[3]) {
            pushVert(0); pushVert(1); pushVert(2);
            pushVert(0); pushVert(2); pushVert(3);
          } else {
            pushVert(1); pushVert(2); pushVert(3);
            pushVert(1); pushVert(3); pushVert(0);
          }
        }
        continue;
      }

      // 3. 非フルブロック（ハーフ・階段・柵・塀・ガラス板・ドア・トラップドア・松明・ランタン・カーペット・道など）
      const boxes = getBlockBoxes(block, meta, world, x, y, z, this.registry, maxY);
      const stretchUv =
        shape === 'door' || shape === 'trapdoor' || shape === 'torch' ||
        shape === 'lantern' || shape === 'candle' || shape === 'head' ||
        shape === 'flat_wall' || shape === 'bed' || shape === 'banner';
      const showEdge = shape === 'slab' || shape === 'stairs' || shape === 'path' || shape === 'shelf';
      for (const box of boxes) {
        this.emitSubBox(targetArr, x, y, z, box, block, meta, emissive, showEdge, stretchUv);
      }
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, this.opaqueVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(opaqueData), gl.DYNAMIC_DRAW);
    this.opaqueVertexCount = opaqueData.length / 12;

    gl.bindBuffer(gl.ARRAY_BUFFER, this.transVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(transData), gl.DYNAMIC_DRAW);
    this.transVertexCount = transData.length / 12;

    this.dirty = false;
  }

  getOrbitCameraPos() {
    const cp = Math.cos(this.cameraPitch);
    const sp = Math.sin(this.cameraPitch);
    const cy = Math.cos(this.cameraYaw);
    const sy = Math.sin(this.cameraYaw);
    return [
      this.cameraTarget[0] + this.cameraDistance * cp * sy,
      this.cameraTarget[1] + this.cameraDistance * sp,
      this.cameraTarget[2] + this.cameraDistance * cp * cy,
    ];
  }

  resizeIfNeeded() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(this.canvas.clientWidth * dpr);
    const h = Math.floor(this.canvas.clientHeight * dpr);
    if (w > 0 && h > 0 && (this.canvas.width !== w || this.canvas.height !== h)) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  appendBoxOverlay(triList, lineList, minX, minY, minZ, maxX, maxY, maxZ, fillRgba, lineRgba, eps = 0.012) {
    const x0 = minX - eps, y0 = minY - eps, z0 = minZ - eps;
    const x1 = maxX + eps, y1 = maxY + eps, z1 = maxZ + eps;

    if (fillRgba) {
      const [r, g, b, a] = fillRgba;
      const quad = (p0, p1, p2, p3) => {
        triList.push(
          ...p0, r, g, b, a, ...p1, r, g, b, a, ...p2, r, g, b, a,
          ...p0, r, g, b, a, ...p2, r, g, b, a, ...p3, r, g, b, a
        );
      };
      quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
      quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
      quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
      quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
      quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    }

    if (lineRgba) {
      const [r, g, b, a] = lineRgba;
      const seg = (p0, p1) => {
        lineList.push(...p0, r, g, b, a, ...p1, r, g, b, a);
      };
      seg([x0, y0, z0], [x1, y0, z0]);
      seg([x1, y0, z0], [x1, y0, z1]);
      seg([x1, y0, z1], [x0, y0, z1]);
      seg([x0, y0, z1], [x0, y0, z0]);
      seg([x0, y1, z0], [x1, y1, z0]);
      seg([x1, y1, z0], [x1, y1, z1]);
      seg([x1, y1, z1], [x0, y1, z1]);
      seg([x0, y1, z1], [x0, y1, z0]);
      seg([x0, y0, z0], [x0, y1, z0]);
      seg([x1, y0, z0], [x1, y1, z0]);
      seg([x1, y0, z1], [x1, y1, z1]);
      seg([x0, y0, z1], [x0, y1, z1]);
    }
  }

  renderMinecraftSky(gl) {
    const triList = [];
    const elapsed = (performance.now() - this.startTime) / 1000;
    const drift = (elapsed * 0.75) % 140;

    // マインクラフト風の四角い太陽
    this.appendBoxOverlay(triList, null, 88, 108, 48, 104, 124, 64, [1.0, 0.96, 0.72, 0.96], null, 0);

    // ゆっくり流れる四角いブロック雲
    for (const [cx, cy, cz, cw, ch, cd] of this.clouds) {
      let x = cx + drift;
      if (x > 96) x -= 140;
      this.appendBoxOverlay(triList, null, x, cy, cz, x + cw, cy + ch, cz + cd, [0.97, 0.99, 1.0, 0.78], null, 0);
    }

    gl.useProgram(this.simpleProg);
    gl.uniformMatrix4fv(this.uSimpleViewProj, false, this.viewProj);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    const arr = new Float32Array(triList);
    gl.bindVertexArray(this.overlayTriVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.overlayTriVbo);
    gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, triList.length / 7);

    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  render(cameraOverride = null, overlays = {}) {
    this.resizeIfNeeded();
    if (this.dirty) {
      this.rebuildMesh();
    } else {
      this.syncAtlasTexture();
    }

    const gl = this.gl;
    const width = this.canvas.width;
    const height = this.canvas.height;
    if (width === 0 || height === 0) return;

    gl.viewport(0, 0, width, height);
    gl.clearColor(this.skyColor[0], this.skyColor[1], this.skyColor[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const aspect = width / height;
    const fov = cameraOverride ? (72 * Math.PI / 180) : (48 * Math.PI / 180);
    const proj = mat4Perspective(fov, aspect, 0.1, 500.0);

    const eye = cameraOverride ? cameraOverride.eye : this.getOrbitCameraPos();
    const target = cameraOverride ? cameraOverride.target : this.cameraTarget;
    const view = mat4LookAt(eye, target, [0, 1, 0]);

    this.viewProj = mat4Multiply(proj, view);
    this.invViewProj = mat4Invert(this.viewProj);
    this.lastCameraPos = eye;

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // テストプレイ時はマイクラ風の四角い太陽＆雲を描画
    if (cameraOverride) {
      this.renderMinecraftSky(gl);
    }

    // 1. 床プレート & グリッド
    gl.useProgram(this.simpleProg);
    gl.uniformMatrix4fv(this.uSimpleViewProj, false, this.viewProj);

    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.floorVao);
    gl.drawArrays(gl.TRIANGLES, 0, this.floorVertexCount);

    if (this.showGrid) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(this.gridLineVao);
      gl.drawArrays(gl.LINES, 0, this.gridLineCount);
      gl.disable(gl.BLEND);
    }

    // 2. 不透明ボクセル本体（カットアウト含む）
    if (this.opaqueVertexCount > 0 || this.transVertexCount > 0) {
      gl.useProgram(this.voxelProg);
      gl.uniformMatrix4fv(this.uVoxelViewProj, false, this.viewProj);
      gl.uniform1f(this.uShowEdges, this.showEdges ? 1.0 : 0.0);
      gl.uniform3fv(this.uFogColor, this.skyColor);
      gl.uniform3fv(this.uCameraPos, eye);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
      gl.uniform1i(this.uAtlas, 0);

      if (this.opaqueVertexCount > 0) {
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        gl.bindVertexArray(this.opaqueVao);
        gl.drawArrays(gl.TRIANGLES, 0, this.opaqueVertexCount);
      }

      // 3. 半透明ボクセル（ガラス・水・氷）
      if (this.transVertexCount > 0) {
        gl.disable(gl.CULL_FACE);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.bindVertexArray(this.transVao);
        gl.drawArrays(gl.TRIANGLES, 0, this.transVertexCount);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    }

    // 4. 動的オーバーレイ（対称ライン、ボックス範囲、形状付きゴーストプレビュー）
    const triList = [];
    const lineList = [];
    const S = this.world.size;

    if (this.mirrorX) {
      const mx = S / 2;
      lineList.push(mx, 0.03, 0, 0.22, 0.85, 0.96, 0.95, mx, 0.03, S, 0.22, 0.85, 0.96, 0.95);
      lineList.push(mx, 0.03, 0, 0.22, 0.85, 0.96, 0.35, mx, 12, 0, 0.22, 0.85, 0.96, 0.35);
      lineList.push(mx, 0.03, S, 0.22, 0.85, 0.96, 0.35, mx, 12, S, 0.22, 0.85, 0.96, 0.35);
    }
    if (this.mirrorZ) {
      const mz = S / 2;
      lineList.push(0, 0.03, mz, 0.96, 0.42, 0.78, 0.95, S, 0.03, mz, 0.96, 0.42, 0.78, 0.95);
      lineList.push(0, 0.03, mz, 0.96, 0.42, 0.78, 0.35, 0, 12, mz, 0.96, 0.42, 0.78, 0.35);
      lineList.push(S, 0.03, mz, 0.96, 0.42, 0.78, 0.35, S, 12, mz, 0.96, 0.42, 0.78, 0.35);
    }

    if (overlays.boxStart && overlays.boxEnd) {
      const minX = Math.min(overlays.boxStart[0], overlays.boxEnd[0]);
      const maxX = Math.max(overlays.boxStart[0], overlays.boxEnd[0]) + 1;
      const minY = Math.min(overlays.boxStart[1], overlays.boxEnd[1]);
      const maxY = Math.max(overlays.boxStart[1], overlays.boxEnd[1]) + 1;
      const minZ = Math.min(overlays.boxStart[2], overlays.boxEnd[2]);
      const maxZ = Math.max(overlays.boxStart[2], overlays.boxEnd[2]) + 1;

      const isDelete = overlays.boxAction === 'erase';
      const isVertical = overlays.boxStage === 'vertical';
      const fill = isDelete
        ? [0.97, 0.28, 0.28, isVertical ? 0.36 : 0.28]
        : (overlays.previewColor
            ? [overlays.previewColor[0], overlays.previewColor[1], overlays.previewColor[2], isVertical ? 0.38 : 0.30]
            : [0.30, 0.78, 1.0, 0.32]);
      const line = isDelete
        ? [1.0, 0.38, 0.38, 1.0]
        : (isVertical ? [1.0, 0.88, 0.32, 1.0] : [0.45, 0.88, 1.0, 1.0]);

      this.appendBoxOverlay(triList, lineList, minX, minY, minZ, maxX, maxY, maxZ, fill, line);
    } else if (overlays.ghostBoxes && overlays.ghostBoxes.length > 0) {
      for (const gb of overlays.ghostBoxes) {
        const [x, y, z] = gb.pos;
        const subBoxes = gb.boxes || [[0, 0, 0, 1, 1, 1]];
        for (const sb of subBoxes) {
          this.appendBoxOverlay(
            triList, lineList,
            x + sb[0], y + sb[1], z + sb[2],
            x + sb[3], y + sb[4], z + sb[5],
            gb.fill,
            gb.line,
            0.008
          );
        }
      }
    }

    if (triList.length > 0 || lineList.length > 0) {
      gl.useProgram(this.simpleProg);
      gl.uniformMatrix4fv(this.uSimpleViewProj, false, this.viewProj);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);

      if (triList.length > 0) {
        const arr = new Float32Array(triList);
        gl.bindVertexArray(this.overlayTriVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.overlayTriVbo);
        gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, triList.length / 7);
      }

      if (lineList.length > 0) {
        const arr = new Float32Array(lineList);
        gl.bindVertexArray(this.overlayLineVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.overlayLineVbo);
        gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.LINES, 0, lineList.length / 7);
      }

      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    gl.bindVertexArray(null);
  }
}
