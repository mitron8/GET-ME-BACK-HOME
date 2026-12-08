import * as THREE from "three";
import { getIslandHeight, createEscapeRaft, createPlacedStructure } from "../worldBuilder";

export class InteractionManager {
  constructor({
    scene,
    playerController,
    physicsManager,
    environmentManager,
    lightingManager,
    audioManager,
    nodes,
    rabbits,
    stalkers,
    placedCampfires,
    placedBeds,
    placedFloors,
    doors,
    restRooms,
    occluders,
    callbacksRef,
    stateRef,
    dayNightManager,
  }) {
    this.scene = scene;
    this.playerCtrl = playerController;
    this.physics = physicsManager;
    this.env = environmentManager;
    this.lighting = lightingManager;
    this.audio = audioManager;
    this.nodes = nodes;
    this.rabbits = rabbits;
    this.stalkers = stalkers;
    this.placedCampfires = placedCampfires;
    this.placedBeds = placedBeds;
    this.placedFloors = placedFloors;
    this.doors = doors;
    this.restRooms = restRooms || [];
    this.occluders = occluders;
    this.callbacksRef = callbacksRef;
    this.stateRef = stateRef;
    this.dayNight = dayNightManager;

    this.isEscaping = false;
    this.launchedRaft = null;
  }

  getSnappedBuildTransform(hoverPoint) {
    const player = this.playerCtrl.player;
    const yaw = player.root.rotation.y;
    const rawX = hoverPoint
      ? THREE.MathUtils.clamp(hoverPoint.x, player.root.position.x - 5.5, player.root.position.x + 5.5)
      : player.root.position.x + Math.sin(yaw) * 2.6;
    const rawZ = hoverPoint
      ? THREE.MathUtils.clamp(hoverPoint.z, player.root.position.z - 5.5, player.root.position.z + 5.5)
      : player.root.position.z + Math.cos(yaw) * 2.6;

    const gx = Math.round(rawX / 2.5) * 2.5;
    const gz = Math.round(rawZ / 2.5) * 2.5;
    const rotY = (this.stateRef.current.buildRotation || 0) * (Math.PI / 2);
    const gy = getIslandHeight(gx, gz);
    return { x: gx, y: gy, z: gz, rotY };
  }

  placeSavedStructure(type, x, y, z, rotY) {
    const built = createPlacedStructure(type);
    built.position.set(x, y, z);
    built.rotation.y = rotY;
    this.scene.add(built);

    this.physics.registerStructure(type, x, z, rotY);

    if (type === "wall" || type === "window_wall" || type === "door_wall") {
      const wallObj = {
        x,
        z,
        rotY,
        isDoor: type === "door_wall",
        open: false,
        doorPivot: built.userData.doorPivot || null,
      };
      this.physics.addWallCollider(wallObj);
      if (type === "door_wall") this.doors.push(wallObj);
      this.occluders.push(built);
    } else if (type === "roof") {
      this.occluders.push(built);
    } else if (type === "floor") {
      this.placedFloors.push({ x, z });
    } else if (type === "campfire") {
      this.physics.addStaticCollider(x, z, 0.9, true);
      const cfData = built.userData.campfireData;
      const entry = {
        x,
        y,
        z,
        light: cfData?.fireLight || null,
        flame: cfData?.flame || null,
      };
      this.placedCampfires.push(entry);
      this.lighting.campfires.push(entry);
      this.env.addCampfire(entry);
    } else if (type === "bed") {
      this.placedBeds.push({ x, z });
    }

    if (built.userData.windowMaterial) {
      this.lighting.windowMaterials.push(built.userData.windowMaterial);
    }
    return built;
  }

  performPrimaryAction(hoverPoint, fromMouse = false) {
    const { buildMode: bMode, activeTool: tool } = this.stateRef.current;
    const player = this.playerCtrl.player;

    // 1. Fortnite-Style Snap-Grid Placement with Overlap Validation
    if (bMode) {
      const snap = this.getSnappedBuildTransform(hoverPoint);
      if (snap.y < 0.35) {
        this.callbacksRef.current.onToast?.("Cannot build in deep water!");
        return;
      }
      if (!this.physics.canPlaceStructure(bMode, snap.x, snap.z, snap.rotY)) {
        this.callbacksRef.current.onToast?.("A structure already occupies that grid spot!");
        return;
      }
      const ok = this.callbacksRef.current.onPlaceBuilding?.(bMode, {
        type: bMode,
        x: snap.x,
        y: snap.y,
        z: snap.z,
        rotY: snap.rotY,
      });
      if (ok) {
        this.placeSavedStructure(bMode, snap.x, snap.y, snap.z, snap.rotY);
        this.audio.play("chop");
        this.physics.spawnBurst(snap.x, snap.y, snap.z, 0xffe082, 8);
      }
      return;
    }

    if (fromMouse && hoverPoint) {
      player.root.rotation.y = Math.atan2(
        hoverPoint.x - player.root.position.x,
        hoverPoint.z - player.root.position.z
      );
    }

    this.playerCtrl.triggerSwing();

    // 2. Attack Tough Night Pirates -> Drops Escape Boat Materials (Sail Cloth & Boat Timber)!
    for (const s of this.stalkers) {
      if (!s.active) continue;
      const distP = Math.hypot(player.root.position.x - s.x, player.root.position.z - s.z);
      if (distP < 3.1) {
        const dmg = tool === "pickaxe" || tool === "hammer" ? 3 : tool === "axe" ? 2 : 1;
        s.hp = Math.max(0, s.hp - dmg);
        s.hitFlash = 0.24;

        // Knockback away from player
        if (distP > 0.05) {
          const kx = ((s.x - player.root.position.x) / distP) * 0.95;
          const kz = ((s.z - player.root.position.z) / distP) * 0.95;
          const pushed = this.physics.resolveCollisions(s.x + kx, s.z + kz, 0.55);
          s.x = pushed.x;
          s.z = pushed.z;
        }

        this.audio.play("chop");
        this.physics.spawnBurst(s.x, s.mesh.position.y + 0.6, s.z, 0xff4d6d, 12);

        if (s.hp <= 0) {
          s.active = false;
          s.mesh.visible = false;
          s.respawnTimer = 42;
          const dropY = getIslandHeight(s.x, s.z);
          this.physics.spawnDrop("sail_cloth", 1, s.x, dropY, s.z);
          this.physics.spawnDrop("boat_hull", 1, s.x, dropY, s.z);
          this.physics.spawnDrop("wood", 2, s.x, dropY, s.z);
          this.physics.spawnDrop("berry", 1, s.x, dropY, s.z);
          this.callbacksRef.current.onToast?.(
            "Defeated Night Pirate! Dropped Sail Cloth, Boat Timber & supplies!"
          );
        } else {
          this.callbacksRef.current.onToast?.(
            `Hit Night Pirate! (${s.hp}/${s.maxHp} HP) — Tough foe!`
          );
        }
        return;
      }
    }

    // 3. Hunt Detailed Rabbits -> Drops physical Raw Rabbit meat!
    for (const r of this.rabbits) {
      if (r.respawn > 0) continue;
      if (Math.hypot(player.root.position.x - r.x, player.root.position.z - r.z) < 3.0) {
        r.hp -= tool === "axe" || tool === "pickaxe" ? 2 : 1;
        this.audio.play("chop");
        this.physics.spawnBurst(r.x, r.mesh.position.y, r.z, 0xfff0f3, 8);
        if (r.hp <= 0) {
          r.mesh.visible = false;
          r.respawn = 32;
          this.physics.spawnDrop("raw_meat", 1, r.x, getIslandHeight(r.x, r.z), r.z);
          this.callbacksRef.current.onToast?.("Hunted Rabbit! Pick up Raw Rabbit & cook at Campfire!");
        }
        return;
      }
    }

    // 4. Fishing
    if (tool === "fishing_rod") {
      const nearShore = getIslandHeight(player.root.position.x, player.root.position.z) < 0.85;
      const nearDock = Math.hypot(player.root.position.x - 28, player.root.position.z - 3.5) < 6;
      if (nearShore || nearDock) {
        this.audio.play("splash");
        this.physics.spawnBurst(player.root.position.x, player.root.position.y, player.root.position.z, 0x80ffdb, 10);
        this.callbacksRef.current.onCollectResource?.({ fish: 1 }, "Caught +1 Island Fish!");
        return;
      }
    }

    // 5. Gather Nearest Resource Node (Trees shake + fall! Rocks chip + drop physical stones!)
    let nearest = null;
    let bestDist = 3.5;
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (n.respawnTimer > 0 || n.falling) continue;
      const distP = Math.hypot(player.root.position.x - n.x, player.root.position.z - n.z);
      if (distP < bestDist) {
        bestDist = distP;
        nearest = n;
      }
    }

    if (nearest) {
      if ((nearest.type === "tree" || nearest.type === "palm") && tool !== "axe") {
        this.callbacksRef.current.onToast?.("Too thick for bare hands! Craft a Wooden Axe in Recipe Book (📖).");
        return;
      }
      if ((nearest.type === "rock" || nearest.type === "crystal") && tool !== "pickaxe") {
        this.callbacksRef.current.onToast?.("Needs a Stone Breaker (⛏️)! Craft it in your Recipe Book (📖).");
        return;
      }

      player.root.rotation.y = Math.atan2(
        nearest.x - player.root.position.x,
        nearest.z - player.root.position.z
      );
      nearest.hp -= 1;
      nearest.shakeTimer = 0.26;

      if (nearest.type === "tree" || nearest.type === "palm" || nearest.type === "sapling") {
        this.audio.play("chop");
        this.physics.spawnBurst(nearest.x, nearest.mesh.position.y + 1.2, nearest.z, 0x9ef07a, 8);
      } else if (nearest.type === "rock" || nearest.type === "crystal" || nearest.type === "pebble") {
        this.audio.play("mine");
        this.physics.spawnBurst(nearest.x, nearest.mesh.position.y + 0.5, nearest.z, nearest.type === "crystal" ? 0x72efdd : 0xcbd5e1, 10);
      } else {
        this.audio.play("splash");
        this.physics.spawnBurst(nearest.x, nearest.mesh.position.y + 0.4, nearest.z, 0xf24b6a, 6);
      }

      if (nearest.hp <= 0) {
        nearest.collider.active = false;
        const groundY = getIslandHeight(nearest.x, nearest.z);
        if (nearest.type === "tree" || nearest.type === "palm") {
          // Trigger controlled timber fall animation!
          nearest.falling = true;
          nearest.fallProgress = 0;
          nearest.fallDir = Math.atan2(
            nearest.x - player.root.position.x,
            nearest.z - player.root.position.z
          );
        } else {
          nearest.mesh.visible = false;
          nearest.respawnTimer = 24;
          if (nearest.type === "sapling") {
            this.physics.spawnDrop("wood", 2, nearest.x, groundY, nearest.z);
          } else if (nearest.type === "pebble") {
            this.physics.spawnDrop("stone", 2, nearest.x, groundY, nearest.z);
          } else if (nearest.type === "rock") {
            this.physics.spawnDrop("stone", 3, nearest.x, groundY, nearest.z);
          } else if (nearest.type === "crystal") {
            this.physics.spawnDrop("crystal", 1, nearest.x, groundY, nearest.z);
            this.physics.spawnDrop("stone", 1, nearest.x, groundY, nearest.z);
          } else {
            this.physics.spawnDrop("berry", 3, nearest.x, groundY, nearest.z);
          }
        }
      }
    }
  }

  performInteractAction(hoverPoint) {
    const px = this.playerCtrl.player.root.position.x;
    const pz = this.playerCtrl.player.root.position.z;

    // 1. Escape Dock Launch
    if (!this.isEscaping && Math.hypot(px - 26.5, pz - 3.5) < 5.5) {
      if (this.stateRef.current.hasRaftKit) {
        this.isEscaping = true;
        this.launchedRaft = createEscapeRaft();
        this.launchedRaft.position.set(32, 0.15, 3.5);
        this.scene.add(this.launchedRaft);
        this.audio.play("chime");
        this.callbacksRef.current.onEscapeVictory?.();
      } else {
        this.callbacksRef.current.onToast?.(
          "Escape Dock! Craft the Escape Boat Kit (📖) using Wood, Stone, Pirate Sail Cloth, Boat Timber & 1 Crystal."
        );
      }
      return;
    }

    // 2. Rest Room Bed / Deep Interior -> Heal & Skip Night!
    const nearRestBed = this.restRooms.some(
      (r) => Math.hypot(px - (r.x - 0.4), pz - (r.z - 0.35)) < 1.35 || (Math.hypot(px - r.x, pz - r.z) < 1.4 && pz < r.z - 0.05)
    );
    const nearBed = this.placedBeds.some((b) => Math.hypot(px - b.x, pz - b.z) < 3.2);
    if (nearRestBed || nearBed) {
      const hour = this.dayNight.getHour();
      if (hour >= 17.5 || hour < 5.5) {
        this.dayNight.skipNightToDawn();
        this.stalkers.forEach((s) => {
          s.active = false;
          s.hp = s.maxHp;
          s.respawnTimer = 0;
          s.mesh.visible = false;
        });
        this.audio.play("chime");
        this.callbacksRef.current.onSleepNight?.(this.dayNight.day);
      } else {
        this.audio.play("chime");
        this.callbacksRef.current.onRestHeal?.();
      }
      return;
    }

    // 3. Open / Close Hinged Cabin & Rest Room Doors!
    const nearestDoor = this.doors.find((d) => Math.hypot(px - d.x, pz - d.z) < 2.2);
    if (nearestDoor) {
      nearestDoor.open = !nearestDoor.open;
      if (nearestDoor.collider) nearestDoor.collider.active = !nearestDoor.open;
      this.audio.play("door");
      this.callbacksRef.current.onToast?.(
        nearestDoor.open ? "Door Opened — Walk inside!" : "Door Closed — Pirates blocked!"
      );
      return;
    }

    // 4. Campfire check
    const nearFire = this.placedCampfires.some((f) => Math.hypot(px - f.x, pz - f.z) < 3.4);
    if (nearFire) {
      this.callbacksRef.current.onToast?.("Warm Campfire! Open Recipe Book (📖) to cook Roasted Rabbit!");
      return;
    }

    this.performPrimaryAction(hoverPoint, false);
  }

  updateNodes(dt, elapsed) {
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];

      // Hit shake feedback
      if (n.shakeTimer > 0) {
        n.shakeTimer -= dt;
        const wob = Math.sin(elapsed * 55) * 0.12 * (n.shakeTimer / 0.26);
        n.mesh.rotation.z = wob;
        n.mesh.rotation.x = wob * 0.6;
        if (n.shakeTimer <= 0) {
          n.mesh.rotation.z = 0;
          n.mesh.rotation.x = 0;
        }
      }

      // Controlled tree falling animation when chopped down!
      if (n.falling) {
        n.fallProgress += dt * 1.65;
        const tilt = THREE.MathUtils.smoothstep(Math.min(1, n.fallProgress), 0, 1) * (Math.PI * 0.46);
        n.mesh.rotation.z = tilt;
        if (n.fallProgress >= 1.0) {
          n.falling = false;
          n.mesh.rotation.z = 0;
          n.mesh.visible = false;
          n.respawnTimer = 26;
          const groundY = getIslandHeight(n.x, n.z);
          this.physics.spawnBurst(n.x, groundY + 0.8, n.z, 0xb7f598, 12);
          if (n.type === "tree") {
            this.physics.spawnDrop("wood", 4, n.x, groundY, n.z);
          } else if (n.type === "palm") {
            this.physics.spawnDrop("wood", 3, n.x, groundY, n.z);
            this.physics.spawnDrop("coconut", 1, n.x, groundY, n.z);
          }
        }
      }

      // Respawn timer
      if (n.respawnTimer > 0) {
        n.respawnTimer -= dt;
        if (n.respawnTimer <= 0) {
          n.hp = n.maxHp;
          n.mesh.visible = true;
          n.mesh.rotation.z = 0;
          n.collider.active = n.type === "tree" || n.type === "palm" || n.type === "rock" || n.type === "crystal";
        }
      }
    }

    // Smooth door swing animations
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      if (!d.doorPivot) continue;
      const targetRot = d.open ? (d.openAngle ?? -1.42) : 0;
      d.doorPivot.rotation.y = THREE.MathUtils.lerp(d.doorPivot.rotation.y, targetRot, 0.16);
    }
  }
}
