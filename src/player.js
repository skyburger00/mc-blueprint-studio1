/**
 * テストプレイ用 一人称コントローラー (マインクラフト風ウォークスルー)
 * - WASDで歩行、Spaceでジャンプ、Fで飛行切替
 * - ハーフブロック・階段のスムーズな自動段差登り（最大0.52ブロック）
 * - 花・草・松明・カーペット・開いたドア/柵門はすり抜け可能、柵・塀は高さ1.5で飛び越え不可
 */

import { parseBlockVal } from './world.js';
import { getBlockBoxes } from './renderer.js';

export class FirstPersonPlayer {
  constructor(world, registry) {
    this.world = world;
    this.registry = registry;
    this.radius = 0.28;
    this.height = 1.78;
    this.eyeHeight = 1.60;

    this.pos = [world.size / 2, 2.0, world.size - 4];
    this.vel = [0, 0, 0];
    this.yaw = Math.PI;
    this.pitch = -0.06;

    this.onGround = false;
    this.flyMode = false;
    this.active = false;
    this.keys = new Set();
  }

  enter() {
    this.active = true;
    this.flyMode = false;
    const sx = Math.floor(this.world.size / 2) + 0.5;
    const sz = Math.min(this.world.size - 2.5, Math.floor(this.world.size / 2) + 12.5);
    let sy = 0;
    for (let y = this.world.height - 1; y >= 0; y--) {
      const boxes = this.getBlockCollisionBoxes(Math.floor(sx), y, Math.floor(sz));
      if (boxes.length > 0) {
        sy = Math.max(...boxes.map(b => b[4]));
        break;
      }
    }
    this.pos = [sx, sy + 0.02, sz];
    this.vel = [0, 0, 0];
    this.yaw = Math.PI;
    this.pitch = -0.05;
    this.onGround = false;
  }

  exit() {
    this.active = false;
    this.keys.clear();
  }

  rotate(deltaX, deltaY, sensitivity = 0.0032) {
    this.yaw -= deltaX * sensitivity;
    this.pitch -= deltaY * sensitivity;
    const limit = Math.PI / 2 - 0.04;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
  }

  getForwardVector() {
    const cp = Math.cos(this.pitch);
    return [
      Math.sin(this.yaw) * cp,
      Math.sin(this.pitch),
      Math.cos(this.yaw) * cp,
    ];
  }

  getCamera() {
    const eye = [
      this.pos[0],
      this.pos[1] + this.eyeHeight,
      this.pos[2],
    ];
    const fwd = this.getForwardVector();
    return {
      eye,
      target: [eye[0] + fwd[0], eye[1] + fwd[1], eye[2] + fwd[2]],
      dir: fwd,
    };
  }

  getBlockCollisionBoxes(bx, by, bz) {
    if (by < 0) return [[bx, by, bz, bx + 1, by + 1, bz + 1]];
    const raw = this.world.get(bx, by, bz);
    if (!raw) return [];
    const parsed = parseBlockVal(raw);
    const block = this.registry ? this.registry.get(parsed.id) : null;
    if (!block) return [[bx, by, bz, bx + 1, by + 1, bz + 1]];

    if (block.walkThrough) return [];
    if (block.shape === 'fence_gate' && parsed.meta.o === '1') return [];

    const localBoxes = getBlockBoxes(block, parsed.meta, this.world, bx, by, bz, this.registry);
    const isTallBarrier = block.shape === 'fence' || block.shape === 'wall' || (block.shape === 'fence_gate' && parsed.meta.o !== '1');
    return localBoxes.map(b => [
      bx + b[0],
      by + b[1],
      bz + b[2],
      bx + b[3],
      by + (isTallBarrier ? Math.max(b[4], 1.5) : b[4]),
      bz + b[5],
    ]);
  }

  getCollidingBoxes(px, py, pz) {
    const r = this.radius;
    const pMinX = px - r, pMaxX = px + r;
    const pMinY = py, pMaxY = py + this.height - 0.001;
    const pMinZ = pz - r, pMaxZ = pz + r;

    const minX = Math.floor(pMinX);
    const maxX = Math.floor(pMaxX);
    const minY = Math.floor(pMinY - 0.6); // 柵の高さ1.5を考慮
    const maxY = Math.floor(pMaxY);
    const minZ = Math.floor(pMinZ);
    const maxZ = Math.floor(pMaxZ);

    const hits = [];
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          const boxes = this.getBlockCollisionBoxes(x, y, z);
          for (const b of boxes) {
            if (
              pMaxX > b[0] && pMinX < b[3] &&
              pMaxY > b[1] && pMinY < b[4] &&
              pMaxZ > b[2] && pMinZ < b[5]
            ) {
              hits.push(b);
            }
          }
        }
      }
    }
    return hits;
  }

  collidesAt(px, py, pz) {
    return this.getCollidingBoxes(px, py, pz).length > 0;
  }

  overlapsBlock(bx, by, bz) {
    const r = this.radius;
    const px = this.pos[0], py = this.pos[1], pz = this.pos[2];
    return (
      px + r > bx && px - r < bx + 1 &&
      py + this.height > by && py < by + 1 &&
      pz + r > bz && pz - r < bz + 1
    );
  }

  tryHorizontalMove(nextX, nextZ) {
    const hits = this.getCollidingBoxes(nextX, this.pos[1], nextZ);
    if (hits.length === 0) {
      this.pos[0] = nextX;
      this.pos[2] = nextZ;
      return true;
    }

    // 歩行中にハーフブロックや階段の0.5段差ならスムーズに自動ステップアップ
    if (!this.flyMode && this.onGround) {
      let maxTop = -Infinity;
      for (const b of hits) {
        if (b[4] > maxTop) maxTop = b[4];
      }
      const stepHeight = maxTop - this.pos[1];
      if (stepHeight > 0 && stepHeight <= 0.56) {
        const stepY = maxTop + 0.002;
        if (!this.collidesAt(nextX, stepY, nextZ)) {
          this.pos[0] = nextX;
          this.pos[1] = stepY;
          this.pos[2] = nextZ;
          return true;
        }
      }
    }
    return false;
  }

  update(dt) {
    if (!this.active) return;
    const clampedDt = Math.min(dt, 0.05);

    let moveFwd = 0;
    let moveRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveFwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const rightX = -Math.cos(this.yaw);
    const rightZ = Math.sin(this.yaw);

    let dirX = fwdX * moveFwd + rightX * moveRight;
    let dirZ = fwdZ * moveFwd + rightZ * moveRight;
    const len = Math.hypot(dirX, dirZ);
    if (len > 0) {
      dirX /= len;
      dirZ /= len;
    }

    const speed = this.flyMode ? 8.5 : (this.keys.has('ShiftLeft') ? 6.8 : 4.8);
    this.vel[0] = dirX * speed;
    this.vel[2] = dirZ * speed;

    if (this.flyMode) {
      let vy = 0;
      if (this.keys.has('Space')) vy += 6.5;
      if (this.keys.has('KeyC') || this.keys.has('ControlLeft')) vy -= 6.5;
      this.vel[1] = vy;
    } else {
      this.vel[1] -= 24.0 * clampedDt;
      if (this.onGround && this.keys.has('Space')) {
        this.vel[1] = 8.4;
        this.onGround = false;
      }
    }

    // X軸移動
    const nextX = this.pos[0] + this.vel[0] * clampedDt;
    if (!this.tryHorizontalMove(nextX, this.pos[2])) {
      this.vel[0] = 0;
    }

    // Z軸移動
    const nextZ = this.pos[2] + this.vel[2] * clampedDt;
    if (!this.tryHorizontalMove(this.pos[0], nextZ)) {
      this.vel[2] = 0;
    }

    // Y軸移動と着地判定（ハーフや階段上面へ正確にスナップ）
    const nextY = this.pos[1] + this.vel[1] * clampedDt;
    const yHits = this.getCollidingBoxes(this.pos[0], nextY, this.pos[2]);
    if (yHits.length === 0) {
      this.pos[1] = nextY;
      this.onGround = false;
    } else {
      if (this.vel[1] < 0) {
        let highestTop = 0;
        for (const b of yHits) {
          if (b[4] > highestTop) highestTop = b[4];
        }
        this.pos[1] = highestTop + 0.0005;
        this.onGround = true;
      } else if (this.vel[1] > 0) {
        let lowestBottom = Infinity;
        for (const b of yHits) {
          if (b[1] < lowestBottom) lowestBottom = b[1];
        }
        if (Number.isFinite(lowestBottom)) {
          this.pos[1] = Math.min(this.pos[1], lowestBottom - this.height - 0.001);
        }
      }
      this.vel[1] = 0;
    }

    const margin = 4;
    this.pos[0] = Math.max(-margin, Math.min(this.world.size + margin, this.pos[0]));
    this.pos[2] = Math.max(-margin, Math.min(this.world.size + margin, this.pos[2]));
    if (this.pos[1] < 0) {
      this.pos[1] = 0;
      this.vel[1] = 0;
      this.onGround = true;
    }
  }
}
