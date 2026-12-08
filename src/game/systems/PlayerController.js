import * as THREE from "three";
import { GAME_CONFIG } from "../config";
import { getIslandHeight } from "../worldBuilder";

export class PlayerController {
  constructor({ player, camera, physicsManager, audioManager, initialPos }) {
    this.player = player;
    this.camera = camera;
    this.physics = physicsManager;
    this.audio = audioManager;

    if (initialPos && typeof initialPos.x === "number" && typeof initialPos.z === "number") {
      const y = getIslandHeight(initialPos.x, initialPos.z);
      this.player.root.position.set(initialPos.x, Math.max(0.4, y), initialPos.z);
    }

    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.grounded = true;
    this.squash = 1;
    this.swingTimer = 0;

    this.cameraZoom = GAME_CONFIG.camera.defaultZoom;
    this.cameraZoomTarget = GAME_CONFIG.camera.defaultZoom;
    this.cameraYaw = 0;

    this._camTargetVec = new THREE.Vector3();
    this._raycaster = new THREE.Raycaster();
    this._rayDir = new THREE.Vector3();
    this._fadedMeshes = new Set();
  }

  triggerJump() {
    if (this.grounded) {
      this.vy = GAME_CONFIG.physics.jumpVelocity;
      this.grounded = false;
      this.squash = 0.84;
      this.audio.play("splash");
    }
  }

  triggerSwing() {
    this.swingTimer = 0.28;
  }

  adjustZoom(deltaY) {
    this.cameraZoomTarget = THREE.MathUtils.clamp(
      this.cameraZoomTarget + deltaY * 0.012,
      GAME_CONFIG.camera.minZoom,
      GAME_CONFIG.camera.maxZoom
    );
  }

  detectSurface(x, z, placedFloors = []) {
    for (let i = 0; i < placedFloors.length; i++) {
      const f = placedFloors[i];
      if (Math.abs(x - f.x) < 1.3 && Math.abs(z - f.z) < 1.3) return "wood";
    }
    if (x > 24 && x < 32 && Math.abs(z - 3.5) < 1.6) return "wood";
    const h = getIslandHeight(x, z);
    if (h < 0.78) return "sand";
    if (h > 3.15) return "stone";
    return "grass";
  }

  update(dt, elapsed, input, isEscaping, launchedRaft, placedFloors, occluders = []) {
    const { walkSpeed, sprintSpeed, accelRate, decelRate, gravity } = GAME_CONFIG.physics;
    const cosY = Math.cos(this.cameraYaw);
    const sinY = Math.sin(this.cameraYaw);
    const worldMoveX = input.rawX * cosY + input.rawZ * sinY;
    const worldMoveZ = -input.rawX * sinY + input.rawZ * cosY;

    const mag = Math.hypot(worldMoveX, worldMoveZ);
    const targetSpeed = input.isSprinting ? sprintSpeed : walkSpeed;

    if (mag > 0.06 && !isEscaping) {
      const nx = worldMoveX / Math.max(1, mag);
      const nz = worldMoveZ / Math.max(1, mag);
      this.vx = THREE.MathUtils.lerp(this.vx, nx * targetSpeed, accelRate);
      this.vz = THREE.MathUtils.lerp(this.vz, nz * targetSpeed, accelRate);

      const targetAngle = Math.atan2(nx, nz);
      let diff = targetAngle - this.player.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.player.root.rotation.y += diff * 0.22;
    } else {
      this.vx = THREE.MathUtils.lerp(this.vx, 0, decelRate);
      this.vz = THREE.MathUtils.lerp(this.vz, 0, decelRate);
    }

    if (isEscaping && launchedRaft) {
      launchedRaft.position.x += 4.2 * dt;
      this.player.root.position.set(launchedRaft.position.x, 0.7, launchedRaft.position.z);
    } else {
      const candX = THREE.MathUtils.clamp(this.player.root.position.x + this.vx * dt, -42, 42);
      const candZ = THREE.MathUtils.clamp(this.player.root.position.z + this.vz * dt, -42, 42);
      const resolved = this.physics.resolveCollisions(candX, candZ, 0.48);
      const floorY = getIslandHeight(resolved.x, resolved.z);
      const onDock = resolved.x > 24 && resolved.x < 32 && Math.abs(resolved.z - 3.5) < 1.6;

      if (floorY > 0.02 || onDock) {
        this.player.root.position.x = resolved.x;
        this.player.root.position.z = resolved.z;
      } else {
        this.vx = 0;
        this.vz = 0;
      }

      const groundY = onDock ? 0.68 : getIslandHeight(this.player.root.position.x, this.player.root.position.z);
      this.vy -= gravity * dt;
      this.player.root.position.y += this.vy * dt;
      if (this.player.root.position.y <= groundY) {
        if (!this.grounded && this.vy < -4) this.squash = 0.78;
        this.player.root.position.y = groundY;
        this.vy = 0;
        this.grounded = true;
      } else {
        this.grounded = false;
      }
    }

    // Playful squash & limb animation (delegates to GLB GPU rig + fallback limb controller)
    this.squash = THREE.MathUtils.lerp(this.squash, 1, 0.18);
    this.player.bodyGroup.scale.set(2 - this.squash, this.squash, 2 - this.squash);

    const horizSpeed = Math.hypot(this.vx, this.vz);
    if (this.swingTimer > 0) this.swingTimer -= dt;
    this.player.updateAnimation?.(elapsed, horizSpeed, input.isSprinting, this.grounded, this.swingTimer);

    // Surface Footsteps
    const surface = this.detectSurface(this.player.root.position.x, this.player.root.position.z, placedFloors);
    this.audio.updateFootstep(dt, horizSpeed, this.grounded, surface);

    // Smooth Isometric Third-Person Camera + Terrain Collision Clamp
    this.cameraZoom = THREE.MathUtils.lerp(this.cameraZoom, this.cameraZoomTarget, 0.14);
    const camDist = this.cameraZoom * 1.08;
    const targetCamX = this.player.root.position.x + Math.sin(this.cameraYaw) * camDist;
    const targetCamZ = this.player.root.position.z + Math.cos(this.cameraYaw) * camDist;
    const terrainUnderCam = Math.max(0.2, getIslandHeight(targetCamX, targetCamZ));
    const targetCamY = Math.max(terrainUnderCam + 2.6, this.player.root.position.y + this.cameraZoom * 0.96);

    this._camTargetVec.set(targetCamX, targetCamY, targetCamZ);
    this.camera.position.lerp(this._camTargetVec, GAME_CONFIG.camera.followLerp);
    this.camera.lookAt(
      this.player.root.position.x,
      this.player.root.position.y + 0.85,
      this.player.root.position.z
    );

    // Fade any tree canopy or building roof/wall directly occluding the player!
    this._updateOccluderVisibility(occluders);

    return { horizSpeed, surface };
  }

  _updateOccluderVisibility(occluders) {
    // Restore previous frame's faded meshes first
    this._fadedMeshes.forEach((mesh) => {
      if (mesh.userData._origMat) {
        mesh.material = mesh.userData._origMat;
      }
    });
    this._fadedMeshes.clear();

    if (!occluders || occluders.length === 0) return;

    const focusY = this.player.root.position.y + 0.9;
    this._rayDir.set(
      this.player.root.position.x - this.camera.position.x,
      focusY - this.camera.position.y,
      this.player.root.position.z - this.camera.position.z
    );
    const playerDist = this._rayDir.length();
    if (playerDist < 1) return;
    this._rayDir.divideScalar(playerDist);

    this._raycaster.set(this.camera.position, this._rayDir);
    this._raycaster.far = Math.max(0.5, playerDist - 0.65);

    const hits = this._raycaster.intersectObjects(occluders, true);
    for (let i = 0; i < hits.length; i++) {
      const m = hits[i].object;
      if (!m || !m.isMesh || !m.visible) continue;
      if (!m.userData._fadeMat) {
        m.userData._origMat = m.material;
        const faded = m.material.clone();
        faded.transparent = true;
        faded.opacity = 0.28;
        m.userData._fadeMat = faded;
      }
      m.material = m.userData._fadeMat;
      this._fadedMeshes.add(m);
    }
  }
}
