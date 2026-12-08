import * as THREE from "three";
import { GAME_CONFIG } from "../config";
import { createContactShadow, getIslandHeight } from "../worldBuilder";

const DROP_COLORS = {
  wood: 0xb0723b,
  stone: 0x94a3b8,
  berry: 0xf24b6a,
  coconut: 0x8d5b34,
  raw_meat: 0xfb7185,
  crystal: 0x5eead4,
  sail_cloth: 0xf8fafc,
  boat_hull: 0x92400e,
};

export class PhysicsManager {
  constructor({ scene, onPickupItem }) {
    this.scene = scene;
    this.onPickupItem = onPickupItem;

    this.colliders = []; // { x, z, r, active }
    this.wallSegments = []; // { x, z, rotY, isDoor, open, meshGroup }
    this.placedCells = new Map(); // cellKey -> Set<layerType>

    // Object Pool for Burst Particles (rock chips, wood splinters, splash)
    this.particlePool = [];
    const pGeo = new THREE.DodecahedronGeometry(0.11, 0);
    for (let i = 0; i < 64; i++) {
      const m = new THREE.Mesh(
        pGeo,
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })
      );
      m.visible = false;
      this.scene.add(m);
      this.particlePool.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.65 });
    }

    // Object Pool for Physical 3D Collectible Drops (fall, bounce, settle, magnet pickup)
    this.dropPool = [];
    const dropGeo = new THREE.DodecahedronGeometry(0.24, 0);
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(
        dropGeo,
        new THREE.MeshStandardMaterial({ color: 0xb0723b, roughness: 0.72, flatShading: true })
      );
      m.castShadow = true;
      m.visible = false;
      const sh = createContactShadow(0.32, 0.55);
      sh.visible = false;
      this.scene.add(m, sh);
      this.dropPool.push({
        mesh: m,
        shadow: sh,
        active: false,
        itemId: null,
        qty: 1,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        settled: false,
      });
    }
  }

  addStaticCollider(x, z, r, active = true) {
    const c = { x, z, r, active };
    this.colliders.push(c);
    return c;
  }

  addWallCollider(wallObj) {
    this.wallSegments.push(wallObj);
  }

  /**
   * Prevents overlapping structures in the same 2.5m grid cell + layer!
   * Layers: "floor", "roof", "bed", "campfire", "wall_N", where wall_N uses rotY % PI so perpendicular walls share a cell cleanly!
   */
  canPlaceStructure(type, gx, gz, rotY) {
    const orient = Math.round(rotY / (Math.PI / 2)) % 2;
    const layer =
      type === "floor"
        ? "floor"
        : type === "roof"
        ? "roof"
        : type === "bed" || type === "campfire"
        ? "prop"
        : `wall_${orient}`;
    const key = `${gx.toFixed(1)},${gz.toFixed(1)}`;
    const set = this.placedCells.get(key);
    return !(set && set.has(layer));
  }

  registerStructure(type, gx, gz, rotY) {
    const orient = Math.round(rotY / (Math.PI / 2)) % 2;
    const layer =
      type === "floor"
        ? "floor"
        : type === "roof"
        ? "roof"
        : type === "bed" || type === "campfire"
        ? "prop"
        : `wall_${orient}`;
    const key = `${gx.toFixed(1)},${gz.toFixed(1)}`;
    if (!this.placedCells.has(key)) this.placedCells.set(key, new Set());
    this.placedCells.get(key).add(layer);
  }

  resolveCollisions(x, z, radius = 0.48) {
    let rx = x;
    let rz = z;

    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (!c.active) continue;
      const dx = rx - c.x;
      const dz = rz - c.z;
      const minD = radius + c.r;
      const dLen = Math.hypot(dx, dz);
      if (dLen > 0.001 && dLen < minD) {
        rx += (dx / dLen) * (minD - dLen);
        rz += (dz / dLen) * (minD - dLen);
      }
    }

    for (let i = 0; i < this.wallSegments.length; i++) {
      const w = this.wallSegments[i];
      const cosR = Math.cos(-w.rotY);
      const sinR = Math.sin(-w.rotY);
      const lx = (rx - w.x) * cosR - (rz - w.z) * sinR;
      const lz = (rx - w.x) * sinR + (rz - w.z) * cosR;

      // Door walls allow walking through the center gap ONLY when open!
      if (w.isDoor && w.open && Math.abs(lx) < 0.42) continue;

      const halfW = 1.25;
      const halfD = 0.18 + radius;
      if (Math.abs(lx) < halfW && Math.abs(lz) < halfD) {
        const pushZ = lz >= 0 ? halfD - lz : -halfD - lz;
        rx += -pushZ * Math.sin(w.rotY);
        rz += pushZ * Math.cos(w.rotY);
      }
    }

    return { x: rx, z: rz };
  }

  spawnBurst(x, y, z, colorHex, count = 8) {
    let spawned = 0;
    for (let i = 0; i < this.particlePool.length && spawned < count; i++) {
      const p = this.particlePool[i];
      if (p.life > 0) continue;
      p.life = p.maxLife;
      p.mesh.visible = true;
      p.mesh.material.color.setHex(colorHex);
      p.mesh.material.opacity = 0.9;
      p.mesh.position.set(x, y + 0.55, z);
      p.vx = (Math.random() - 0.5) * 3.8;
      p.vy = 2.2 + Math.random() * 2.6;
      p.vz = (Math.random() - 0.5) * 3.8;
      spawned++;
    }
  }

  spawnDrop(itemId, qty, x, y, z) {
    const slot = this.dropPool.find((d) => !d.active);
    if (!slot) {
      this.onPickupItem?.({ [itemId]: qty }, itemId);
      return;
    }
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.5 + Math.random() * 1.4;
    slot.active = true;
    slot.itemId = itemId;
    slot.qty = qty;
    slot.age = 0;
    slot.settled = false;
    slot.vx = Math.cos(angle) * speed;
    slot.vz = Math.sin(angle) * speed;
    slot.vy = 4.4 + Math.random() * 1.6;

    const col = DROP_COLORS[itemId] || 0xfbbf24;
    slot.mesh.material.color.setHex(col);
    slot.mesh.scale.set(
      itemId === "wood" ? 1.4 : 1,
      itemId === "wood" ? 0.75 : 1,
      itemId === "wood" ? 0.75 : 1
    );
    slot.mesh.position.set(x, y + 0.65, z);
    slot.mesh.visible = true;
    slot.shadow.position.set(x, Math.max(0.12, y) + 0.05, z);
    slot.shadow.visible = true;
  }

  update(dt, elapsed, playerPos) {
    // 1. Update pooled burst particles
    for (let i = 0; i < this.particlePool.length; i++) {
      const p = this.particlePool[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy -= 10.5 * dt;
      const gy = getIslandHeight(p.mesh.position.x, p.mesh.position.z);
      if (p.mesh.position.y < gy + 0.06) {
        p.mesh.position.y = gy + 0.06;
        p.vy = Math.abs(p.vy) * 0.35;
      }
      p.mesh.material.opacity = (p.life / p.maxLife) * 0.85;
    }

    // 2. Update physical collectible drops (gravity, terrain + building collision, bounce, magnet pickup)
    const { dropGravity, dropBounce, pickupMagnetRadius } = GAME_CONFIG.physics;
    for (let i = 0; i < this.dropPool.length; i++) {
      const d = this.dropPool[i];
      if (!d.active) continue;
      d.age += dt;

      if (!d.settled) {
        d.vy -= dropGravity * dt;
        const candX = d.mesh.position.x + d.vx * dt;
        const candZ = d.mesh.position.z + d.vz * dt;
        const res = this.resolveCollisions(candX, candZ, 0.25);
        d.mesh.position.x = res.x;
        d.mesh.position.z = res.z;
        d.mesh.position.y += d.vy * dt;
        d.mesh.rotation.y += 2.5 * dt;

        const floorY = Math.max(0.15, getIslandHeight(d.mesh.position.x, d.mesh.position.z)) + 0.22;
        if (d.mesh.position.y <= floorY) {
          d.mesh.position.y = floorY;
          if (Math.abs(d.vy) > 1.2) {
            d.vy = -d.vy * dropBounce;
            d.vx *= 0.65;
            d.vz *= 0.65;
          } else {
            d.vy = 0;
            d.vx = 0;
            d.vz = 0;
            d.settled = true;
          }
        }
      } else {
        const baseY = Math.max(0.15, getIslandHeight(d.mesh.position.x, d.mesh.position.z)) + 0.24;
        d.mesh.position.y = baseY + Math.sin(elapsed * 3.4 + i) * 0.07;
        d.mesh.rotation.y += 1.6 * dt;
      }

      const groundFloor = Math.max(0.15, getIslandHeight(d.mesh.position.x, d.mesh.position.z));
      d.shadow.position.set(d.mesh.position.x, groundFloor + 0.05, d.mesh.position.z);
      const heightFade = THREE.MathUtils.clamp(1 - (d.mesh.position.y - groundFloor) * 0.25, 0.35, 1);
      d.shadow.scale.set(0.64 * heightFade, 1, 0.64 * heightFade);

      // Smooth magnet pickup pull after brief scatter delay (0.35s)
      if (d.age > 0.35) {
        const dx = playerPos.x - d.mesh.position.x;
        const dz = playerPos.z - d.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < pickupMagnetRadius) {
          const pullSpeed = 9.5;
          d.settled = true;
          d.mesh.position.x += (dx / Math.max(0.05, dist)) * pullSpeed * dt;
          d.mesh.position.z += (dz / Math.max(0.05, dist)) * pullSpeed * dt;
          d.mesh.position.y = THREE.MathUtils.lerp(d.mesh.position.y, playerPos.y + 0.7, 0.25);

          if (dist < 0.72) {
            d.active = false;
            d.mesh.visible = false;
            d.shadow.visible = false;
            this.onPickupItem?.({ [d.itemId]: d.qty }, d.itemId, d.qty);
          }
        }
      }
    }
  }
}
