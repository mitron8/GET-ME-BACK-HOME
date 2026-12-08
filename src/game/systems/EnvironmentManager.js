import * as THREE from "three";
import { getIslandHeight } from "../worldBuilder";

/**
 * Instanced & Optimized Living Island Environment:
 * - GPU-batched InstancedMesh grass tufts (multi-height) & colorful flowers with vertex wind sway
 * - Drifting volumetric pastel clouds
 * - Butterflies near flowers, soaring birds, nighttime fireflies (with subtle bloom), wind leaves & campfire smoke
 */
export class EnvironmentManager {
  constructor({ scene, swayNodes = [], campfires = [], quality = "medium" }) {
    this.scene = scene;
    this.swayNodes = swayNodes;
    this.campfires = campfires;

    this.foliageUniforms = {
      uTime: { value: 0 },
      uWindStrength: { value: 0.45 },
    };

    // 1. Instanced Grass Tufts & Pastel Flowers (2 draw calls total!)
    const maxGrass = 360;
    const grassGeo = new THREE.ConeGeometry(0.11, 0.42, 5);
    grassGeo.translate(0, 0.21, 0);
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0x99ea74,
      roughness: 0.84,
      metalness: 0.02,
    });
    this._attachWindShader(grassMat, 0.14);

    this.grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, maxGrass);
    this.grassMesh.receiveShadow = true;

    const maxFlowers = 120;
    const flowerGeo = new THREE.SphereGeometry(0.09, 7, 6);
    flowerGeo.translate(0, 0.34, 0);
    const flowerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
    });
    this._attachWindShader(flowerMat, 0.16);
    this.flowerMesh = new THREE.InstancedMesh(flowerGeo, flowerMat, maxFlowers);

    const dummy = new THREE.Object3D();
    const grassTint = new THREE.Color();
    const flowerPalette = [0xffb5c2, 0xffe066, 0xfff8ee, 0xd8b4fe];
    const flowerTint = new THREE.Color();
    let gCount = 0;
    let fCount = 0;

    for (let i = 0; i < 480 && gCount < maxGrass; i++) {
      const ang = i * 2.39996;
      const rad = 3.2 + (i % 34) * 0.96;
      const fx = Math.cos(ang) * rad;
      const fz = Math.sin(ang) * rad;
      const fy = getIslandHeight(fx, fz);
      if (fy < 0.88 || fy > 3.15) continue;

      const hScale = 0.68 + (i % 6) * 0.24;
      dummy.position.set(fx, fy - 0.02, fz);
      dummy.rotation.set(0, (i * 1.1) % (Math.PI * 2), 0);
      dummy.scale.set(0.85 + (i % 3) * 0.2, hScale, 0.85 + (i % 3) * 0.2);
      dummy.updateMatrix();
      this.grassMesh.setMatrixAt(gCount, dummy.matrix);

      grassTint.setHex(i % 3 === 0 ? 0xaef285 : i % 2 === 0 ? 0x89dc66 : 0x74c656);
      this.grassMesh.setColorAt(gCount, grassTint);
      gCount++;

      if (i % 3 === 0 && fCount < maxFlowers) {
        dummy.scale.set(1, hScale * 0.92, 1);
        dummy.updateMatrix();
        this.flowerMesh.setMatrixAt(fCount, dummy.matrix);
        flowerTint.setHex(flowerPalette[fCount % flowerPalette.length]);
        this.flowerMesh.setColorAt(fCount, flowerTint);
        fCount++;
      }
    }

    this.grassMesh.count = gCount;
    this.flowerMesh.count = fCount;
    this.grassMesh.instanceMatrix.needsUpdate = true;
    if (this.grassMesh.instanceColor) this.grassMesh.instanceColor.needsUpdate = true;
    this.flowerMesh.instanceMatrix.needsUpdate = true;
    if (this.flowerMesh.instanceColor) this.flowerMesh.instanceColor.needsUpdate = true;

    this.maxGrassCount = gCount;
    this.maxFlowerCount = fCount;
    this.scene.add(this.grassMesh, this.flowerMesh);
    this.setQuality(quality);

    // 2. Drifting Soft Pastel Clouds
    this.clouds = [];
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      transparent: true,
      opacity: 0.84,
    });
    for (let i = 0; i < 10; i++) {
      const cg = new THREE.Group();
      [
        [0, 0, 0, 2.3],
        [1.8, -0.25, 0.3, 1.65],
        [-1.7, -0.2, -0.2, 1.75],
        [0.4, 0.45, -0.3, 1.55],
      ].forEach(([px, py, pz, r]) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 9, 7), this.cloudMat);
        m.position.set(px, py, pz);
        m.scale.set(1.25, 0.62, 1.0);
        cg.add(m);
      });
      const cx = -75 + i * 16 + Math.random() * 5;
      const cz = -58 + (i % 5) * 26 + Math.random() * 6;
      cg.position.set(cx, 25 + (i % 3) * 3.5, cz);
      this.scene.add(cg);
      this.clouds.push({ group: cg, speed: 0.65 + (i % 4) * 0.24 });
    }

    // 3. Butterflies near island flowers (daytime)
    this.butterflies = [];
    const bColors = [0xffb5c2, 0xffe066, 0xa0e7e5, 0xd8b4fe];
    const wingGeo = new THREE.PlaneGeometry(0.16, 0.22);
    for (let i = 0; i < 12; i++) {
      const bg = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({
        color: bColors[i % bColors.length],
        side: THREE.DoubleSide,
      });
      const wL = new THREE.Mesh(wingGeo, mat);
      wL.position.x = -0.08;
      const wR = new THREE.Mesh(wingGeo, mat);
      wR.position.x = 0.08;
      bg.add(wL, wR);
      const ang = i * 1.1;
      const rad = 4 + (i % 5) * 3.2;
      const cx = Math.cos(ang) * rad;
      const cz = Math.sin(ang) * rad;
      bg.position.set(cx, getIslandHeight(cx, cz) + 1.0, cz);
      this.scene.add(bg);
      this.butterflies.push({ group: bg, wL, wR, cx, cz, phase: i * 0.9 });
    }

    // 4. Birds soaring gently in sky (daytime)
    this.birds = [];
    const birdMat = new THREE.MeshBasicMaterial({ color: 0xfff8ee, side: THREE.DoubleSide });
    const bWingGeo = new THREE.BoxGeometry(0.45, 0.04, 0.16);
    for (let i = 0; i < 6; i++) {
      const bird = new THREE.Group();
      const l = new THREE.Mesh(bWingGeo, birdMat);
      l.position.x = -0.22;
      const r = new THREE.Mesh(bWingGeo, birdMat);
      r.position.x = 0.22;
      bird.add(l, r);
      bird.position.set(0, 14 + (i % 3) * 2.5, 0);
      this.scene.add(bird);
      this.birds.push({
        group: bird,
        l,
        r,
        radius: 16 + i * 3.5,
        speed: 0.22 + (i % 3) * 0.05,
        phase: i * 1.25,
        height: 13 + (i % 3) * 2.5,
      });
    }

    // 5. Fireflies at night (bright emissive for soft UnrealBloom glow!)
    this.fireflies = [];
    const ffGeo = new THREE.SphereGeometry(0.065, 6, 6);
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(
        ffGeo,
        new THREE.MeshBasicMaterial({ color: 0xe6ff9e, transparent: true, opacity: 0.9 })
      );
      const ang = i * 2.1;
      const rad = 5 + (i % 10) * 2.2;
      const cx = Math.cos(ang) * rad;
      const cz = Math.sin(ang) * rad;
      m.position.set(cx, getIslandHeight(cx, cz) + 1.2, cz);
      m.visible = false;
      this.scene.add(m);
      this.fireflies.push({ mesh: m, cx, cz, phase: i * 0.7 });
    }

    // 6. Pooled Leaf & Smoke Particles
    this.leafPool = [];
    const leafGeo = new THREE.PlaneGeometry(0.16, 0.1);
    const leafMat = new THREE.MeshBasicMaterial({
      color: 0xa7f382,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(leafGeo, leafMat);
      m.visible = false;
      this.scene.add(m);
      this.leafPool.push({ mesh: m, life: 0, maxLife: 3.5, vx: 0, vy: 0, vz: 0 });
    }

    this.smokePool = [];
    const smokeGeo = new THREE.SphereGeometry(0.16, 6, 6);
    for (let i = 0; i < 22; i++) {
      const m = new THREE.Mesh(
        smokeGeo,
        new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.45 })
      );
      m.visible = false;
      this.scene.add(m);
      this.smokePool.push({ mesh: m, life: 0, maxLife: 1.8 });
    }

    this._leafSpawnTimer = 0;
    this._smokeSpawnTimer = 0;
  }

  _attachWindShader(mat, amp = 0.12) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.foliageUniforms.uTime;
      shader.uniforms.uWindStrength = this.foliageUniforms.uWindStrength;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform float uTime;\nuniform float uWindStrength;"
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float bendMask = clamp(position.y * 2.2, 0.0, 1.0);
          float worldPhase = 0.0;
          #ifdef USE_INSTANCING
            worldPhase = instanceMatrix[3][0] * 0.45 + instanceMatrix[3][2] * 0.38;
          #endif
          float sway = sin(uTime * (2.1 + uWindStrength * 1.4) + worldPhase) * (${amp.toFixed(2)} * (0.4 + uWindStrength));
          transformed.x += sway * bendMask;
          transformed.z += sway * 0.55 * bendMask;`
        );
    };
  }

  setQuality(quality) {
    const scale = quality === "low" ? 0.45 : quality === "medium" ? 0.78 : 1.0;
    this.grassMesh.count = Math.floor(this.maxGrassCount * scale);
    this.flowerMesh.count = Math.floor(this.maxFlowerCount * scale);
  }

  addCampfire(campfireObj) {
    this.campfires.push(campfireObj);
  }

  update(dt, elapsed, dayState, weatherState, playerPos) {
    const wind = weatherState.windStrength;
    const isNight = dayState.isNight;
    const isRainy = weatherState.rainAmount > 0.3;

    this.foliageUniforms.uTime.value = elapsed;
    this.foliageUniforms.uWindStrength.value = wind;

    // 1. Clouds drift & soften at sunset/night
    this.cloudMat.opacity = Math.min(0.94, 0.7 + weatherState.cloudiness * 0.24);
    this.cloudMat.color.copy(dayState.horizonColor).lerp(new THREE.Color(0xffffff), 0.72 - dayState.starVisibility * 0.45);
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.group.position.x += c.speed * (1 + wind * 0.8) * dt;
      if (c.group.position.x > 85) c.group.position.x = -85;
    }

    // 2. Sway harvestable trees, palms & saplings in breeze
    for (let i = 0; i < this.swayNodes.length; i++) {
      const n = this.swayNodes[i];
      if (!n.mesh.visible || n.falling || n.shakeTimer > 0) continue;
      if (n.type === "tree" || n.type === "palm" || n.type === "sapling") {
        const treeSway = Math.sin(elapsed * (1.3 + wind * 0.7) + n.x * 0.4) * (0.02 + wind * 0.035);
        n.mesh.rotation.z = treeSway;
      }
    }

    // 3. Butterflies (day & dry)
    const showButterflies = !isNight && !isRainy;
    for (let i = 0; i < this.butterflies.length; i++) {
      const b = this.butterflies[i];
      b.group.visible = showButterflies;
      if (!showButterflies) continue;
      const t = elapsed * 1.4 + b.phase;
      const bx = b.cx + Math.sin(t) * 1.4;
      const bz = b.cz + Math.cos(t * 0.8) * 1.4;
      b.group.position.set(bx, getIslandHeight(bx, bz) + 0.85 + Math.sin(t * 2.5) * 0.25, bz);
      b.group.rotation.y = Math.atan2(Math.cos(t), -Math.sin(t * 0.8));
      const flap = Math.sin(elapsed * 18 + b.phase) * 0.7;
      b.wL.rotation.y = flap;
      b.wR.rotation.y = -flap;
    }

    // 4. Birds soaring
    const showBirds = !isNight && weatherState.rainAmount < 0.6;
    for (let i = 0; i < this.birds.length; i++) {
      const bd = this.birds[i];
      bd.group.visible = showBirds;
      if (!showBirds) continue;
      const ang = elapsed * bd.speed + bd.phase;
      bd.group.position.set(
        Math.cos(ang) * bd.radius,
        bd.height + Math.sin(elapsed * 1.1 + bd.phase) * 0.7,
        Math.sin(ang) * bd.radius
      );
      bd.group.rotation.y = -ang;
      const flap = Math.sin(elapsed * 8 + bd.phase) * 0.45;
      bd.l.rotation.z = flap;
      bd.r.rotation.z = -flap;
    }

    // 5. Fireflies (night)
    const showFireflies = dayState.starVisibility > 0.25 && !isRainy;
    for (let i = 0; i < this.fireflies.length; i++) {
      const f = this.fireflies[i];
      f.mesh.visible = showFireflies;
      if (!showFireflies) continue;
      const t = elapsed * 0.8 + f.phase;
      const fx = f.cx + Math.sin(t) * 1.6;
      const fz = f.cz + Math.cos(t * 1.2) * 1.6;
      f.mesh.position.set(fx, getIslandHeight(fx, fz) + 0.9 + Math.sin(t * 2.1) * 0.35, fz);
      f.mesh.material.opacity = 0.35 + Math.abs(Math.sin(elapsed * 3.2 + f.phase)) * 0.65;
    }

    // 6. Ambient wind-blown leaves
    this._leafSpawnTimer -= dt * (0.4 + wind);
    if (this._leafSpawnTimer <= 0) {
      this._leafSpawnTimer = 0.42;
      const slot = this.leafPool.find((l) => l.life <= 0);
      if (slot) {
        slot.life = slot.maxLife;
        slot.mesh.visible = true;
        slot.mesh.position.set(
          playerPos.x + (Math.random() - 0.5) * 18,
          playerPos.y + 4.5 + Math.random() * 2.5,
          playerPos.z + (Math.random() - 0.5) * 18
        );
        slot.vx = 0.9 + wind * 2.1;
        slot.vy = -0.8 - Math.random() * 0.5;
        slot.vz = (Math.random() - 0.5) * 0.8;
      }
    }
    for (let i = 0; i < this.leafPool.length; i++) {
      const l = this.leafPool[i];
      if (l.life <= 0) continue;
      l.life -= dt;
      if (l.life <= 0 || l.mesh.position.y < getIslandHeight(l.mesh.position.x, l.mesh.position.z)) {
        l.life = 0;
        l.mesh.visible = false;
        continue;
      }
      l.mesh.position.x += l.vx * dt;
      l.mesh.position.y += l.vy * dt;
      l.mesh.position.z += (l.vz + Math.sin(elapsed * 3 + i) * 0.5) * dt;
      l.mesh.rotation.x += 2.2 * dt;
      l.mesh.rotation.z += 1.8 * dt;
    }

    // 7. Campfire rising smoke puffs
    this._smokeSpawnTimer -= dt;
    if (this._smokeSpawnTimer <= 0 && this.campfires.length > 0) {
      this._smokeSpawnTimer = 0.32;
      const fire = this.campfires[Math.floor(Math.random() * this.campfires.length)];
      const slot = this.smokePool.find((s) => s.life <= 0);
      if (slot && fire) {
        slot.life = slot.maxLife;
        slot.mesh.visible = true;
        slot.mesh.scale.set(0.55, 0.55, 0.55);
        slot.mesh.position.set(
          fire.x + (Math.random() - 0.5) * 0.25,
          fire.y + 1.0,
          fire.z + (Math.random() - 0.5) * 0.25
        );
      }
    }
    for (let i = 0; i < this.smokePool.length; i++) {
      const s = this.smokePool[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        continue;
      }
      const p = 1 - s.life / s.maxLife;
      s.mesh.position.y += 1.25 * dt;
      s.mesh.position.x += wind * 0.6 * dt;
      const sc = 0.55 + p * 1.4;
      s.mesh.scale.set(sc, sc, sc);
      s.mesh.material.opacity = (1 - p) * 0.38;
    }
  }
}
