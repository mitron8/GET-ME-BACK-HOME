"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  createChibiPlayer,
  createDetailedRabbit,
  createNightPirate,
  createCrab,
} from "@/game/chibiBuilder";
import {
  getIslandHeight,
  getWorldMaterials,
  createSkyDome,
  createIslandTerrain,
  createFlippedSchoolBoat,
  createCrashedPirateShip,
  createRestRoomHouse,
  createEscapeDock,
  createHarvestableNode,
  createCoastalCave,
} from "@/game/worldBuilder";
import { GAME_CONFIG } from "@/game/config";
import { DayNightManager } from "@/game/systems/DayNightManager";
import { LightingManager } from "@/game/systems/LightingManager";
import { WeatherManager } from "@/game/systems/WeatherManager";
import { EnvironmentManager } from "@/game/systems/EnvironmentManager";
import { PhysicsManager } from "@/game/systems/PhysicsManager";
import { PlayerController } from "@/game/systems/PlayerController";
import { InteractionManager } from "@/game/systems/InteractionManager";
import { WaterSystem } from "@/game/systems/WaterSystem";
import { PostProcessingManager } from "@/game/systems/PostProcessingManager";
import { audioManager } from "@/game/systems/AudioManager";

export default function GameCanvas({
  activeTool,
  buildMode,
  buildRotation,
  hasRaftKit,
  graphicsQuality = "medium",
  initialTimeWeather,
  initialBuildings,
  initialPlayerPos,
  joystickRef,
  sprintRef,
  jumpTriggerRef,
  actionTriggerRef,
  interactTriggerRef,
  rotateBuildTriggerRef,
  weatherCycleTriggerRef,
  dayNightToggleTriggerRef,
  onCollectResource,
  onUpdateVitals,
  onUpdateTimeWeather,
  onUpdatePlayerPos,
  onDiscoverLocation,
  onPlaceBuilding,
  onSleepNight,
  onRestHeal,
  onEscapeVictory,
  onDamagePlayer,
  onToast,
}) {
  const mountRef = useRef(null);
  const stateRef = useRef({ activeTool, buildMode, buildRotation, hasRaftKit, graphicsQuality });
  const qualityApplyRef = useRef(null);
  const initDataRef = useRef({ initialTimeWeather, initialBuildings, initialPlayerPos, graphicsQuality });
  const callbacksRef = useRef({
    onCollectResource,
    onUpdateVitals,
    onUpdateTimeWeather,
    onUpdatePlayerPos,
    onDiscoverLocation,
    onPlaceBuilding,
    onSleepNight,
    onRestHeal,
    onEscapeVictory,
    onDamagePlayer,
    onToast,
  });

  const lastAppliedQualityRef = useRef(graphicsQuality);

  useEffect(() => {
    stateRef.current = { activeTool, buildMode, buildRotation, hasRaftKit, graphicsQuality };
    if (lastAppliedQualityRef.current !== graphicsQuality) {
      lastAppliedQualityRef.current = graphicsQuality;
      qualityApplyRef.current?.(graphicsQuality);
    }
  }, [activeTool, buildMode, buildRotation, hasRaftKit, graphicsQuality]);

  useEffect(() => {
    callbacksRef.current = {
      onCollectResource,
      onUpdateVitals,
      onUpdateTimeWeather,
      onUpdatePlayerPos,
      onDiscoverLocation,
      onPlaceBuilding,
      onSleepNight,
      onRestHeal,
      onEscapeVictory,
      onDamagePlayer,
      onToast,
    };
  }, [
    onCollectResource,
    onUpdateVitals,
    onUpdateTimeWeather,
    onUpdatePlayerPos,
    onDiscoverLocation,
    onPlaceBuilding,
    onSleepNight,
    onRestHeal,
    onEscapeVictory,
    onDamagePlayer,
    onToast,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initQuality = initDataRef.current.graphicsQuality || "medium";
    const initPreset = GAME_CONFIG.graphicsPresets[initQuality] || GAME_CONFIG.graphicsPresets.medium;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xdcf3f7, 0.0082);

    const camera = new THREE.PerspectiveCamera(
      GAME_CONFIG.camera.fov,
      container.clientWidth / container.clientHeight,
      0.1,
      320
    );

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, initPreset.maxPixelRatio));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    container.appendChild(renderer.domElement);

    // Atmospheric Sky Dome & Stylized Tropical Ocean System (with Depth, Fresnel & Reflections)
    const sky = createSkyDome();
    scene.add(sky.mesh);

    const waterSystem = new WaterSystem(initQuality);
    scene.add(waterSystem.mesh);

    // Balanced Pastel Sky/Ground Hemisphere + Crisp Sun/Moon Shadows
    const hemiLight = new THREE.HemisphereLight(0xfff5e4, 0x8ad68a, GAME_CONFIG.lighting.dayHemiIntensity);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1d6, GAME_CONFIG.lighting.daySunIntensity);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(initPreset.shadowMapSize, initPreset.shadowMapSize);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 115;
    const d = GAME_CONFIG.lighting.shadowRadius;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.025;
    sunLight.shadow.radius = 2.0;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // Terrain & Procedural Materials
    const worldMats = getWorldMaterials();
    const terrain = createIslandTerrain();
    scene.add(terrain);

    // Post-Processing EffectComposer (GTAO + Subtle Bloom + SMAA + OutputPass)
    const postFX = new PostProcessingManager({
      renderer,
      scene,
      camera,
      width: container.clientWidth,
      height: container.clientHeight,
      quality: initQuality,
    });

    // Core PhysicsManager (Colliders, Pooled Bursts, Physical Drops with Contact Shadows)
    const physicsManager = new PhysicsManager({
      scene,
      onPickupItem: (gains, itemId, qty) => {
        audioManager.play("pickup");
        callbacksRef.current.onCollectResource?.(gains, `+${qty} ${itemId.replace("_", " ")}`);
      },
    });

    // Flipped School-Trip Boat Wreck
    const shipwreck = createFlippedSchoolBoat();
    shipwreck.position.set(11.5, getIslandHeight(11.5, 24.5) - 0.1, 24.5);
    shipwreck.rotation.y = -0.5;
    scene.add(shipwreck);
    physicsManager.addStaticCollider(11.5, 24.5, 2.0, true);

    const occluders = [];

    // Crashed Pirate Boat in North-East Island Corner
    const pirateShip = createCrashedPirateShip();
    const shipX = 24.5;
    const shipZ = -21.5;
    pirateShip.position.set(shipX, getIslandHeight(shipX, shipZ) - 0.15, shipZ);
    pirateShip.rotation.y = -0.78;
    scene.add(pirateShip);
    occluders.push(pirateShip);
    // Hull colliders along the ship's -0.78 rad diagonal
    physicsManager.addStaticCollider(shipX, shipZ, 2.5, true);
    physicsManager.addStaticCollider(shipX - 2.3, shipZ + 2.3, 1.9, true);
    physicsManager.addStaticCollider(shipX + 2.3, shipZ - 2.3, 1.9, true);

    // East Shore Escape Dock
    const escapeDock = createEscapeDock();
    escapeDock.position.set(26.5, 0.25, 3.5);
    escapeDock.rotation.y = 0.05;
    scene.add(escapeDock);

    // Western Coastal Cave
    const cave = createCoastalCave();
    cave.position.set(-25, getIslandHeight(-25, -4) - 0.3, -4);
    cave.rotation.y = 0.9;
    scene.add(cave);
    physicsManager.addStaticCollider(-25, -4, 2.8, true);

    // Harvestable World Nodes & Occluders
    const nodes = [];
    const spawnNode = (type, x, z, seed = 0) => {
      const y = getIslandHeight(x, z);
      if (y < 0.28) return;
      const mesh = createHarvestableNode(type, seed);
      mesh.position.set(x, y - 0.05, z);
      mesh.rotation.y = (x * 1.3 + z * 0.7) % (Math.PI * 2);
      scene.add(mesh);

      if (type === "tree" || type === "palm") {
        occluders.push(mesh);
      }

      const hasCollision = type === "tree" || type === "palm" || type === "rock" || type === "crystal";
      const collider = physicsManager.addStaticCollider(
        x,
        z,
        type === "tree" ? 0.65 : type === "palm" ? 0.5 : 0.9,
        hasCollision
      );

      nodes.push({
        type,
        mesh,
        collider,
        x,
        z,
        hp: type === "sapling" || type === "pebble" || type === "berry" ? 1 : type === "rock" || type === "crystal" ? 3 : 2,
        maxHp: type === "sapling" || type === "pebble" || type === "berry" ? 1 : type === "rock" || type === "crystal" ? 3 : 2,
        respawnTimer: 0,
        shakeTimer: 0,
        falling: false,
        fallProgress: 0,
      });
    };

    [
      [7, 17], [12, 16], [4, 15], [-3, 16], [15, 11], [2, 10], [-6, 9], [8, 6],
    ].forEach(([x, z], idx) => spawnNode("sapling", x, z, idx));
    [
      [8, 21], [14, 19], [4, 21], [-2, 22], [18, 12], [20, 6],
    ].forEach(([x, z], idx) => spawnNode("pebble", x, z, idx));
    [
      [-12, -10], [-16, 4], [-10, 12], [9, -12], [14, -7], [-3, -15],
      [7, -18], [-18, -14], [18, -13], [-19, 9], [-6, -22], [5, -24],
    ].forEach(([x, z], idx) => spawnNode("tree", x, z, idx));
    [[16, 17], [22, 10], [23, -5], [-16, 20], [-22, 14]].forEach(([x, z], idx) =>
      spawnNode("palm", x, z, idx)
    );
    [
      [-9, -6], [11, -5], [-15, -8], [6, -21], [-5, -21], [17, 5], [-14, 12],
    ].forEach(([x, z], idx) => spawnNode("rock", x, z, idx));
    [[-21, -2], [-22, -6], [-20, -7], [-23, -1]].forEach(([x, z], idx) =>
      spawnNode("crystal", x, z, idx)
    );
    [
      [1, 13], [6, 9], [-7, 6], [11, -1], [-8, -12], [3, -9], [-12, 16],
    ].forEach(([x, z], idx) => spawnNode("berry", x, z, idx));

    // Detailed Wildlife (Rabbits + Crab) & Nighttime Shadow Stalkers
    const rabbits = [
      { cx: -6, cz: 5, x: -6, z: 5, hp: 2, respawn: 0, mesh: createDetailedRabbit(), phase: 0 },
      { cx: 6, cz: -6, x: 6, z: -6, hp: 2, respawn: 0, mesh: createDetailedRabbit(), phase: 1.7 },
      { cx: -11, cz: -3, x: -11, z: -3, hp: 2, respawn: 0, mesh: createDetailedRabbit(), phase: 3.1 },
      { cx: 12, cz: 3, x: 12, z: 3, hp: 2, respawn: 0, mesh: createDetailedRabbit(), phase: 4.5 },
    ];
    rabbits.forEach((r) => {
      r.mesh.position.set(r.x, getIslandHeight(r.x, r.z), r.z);
      scene.add(r.mesh);
    });

    const crab = createCrab();
    crab.position.set(17, getIslandHeight(17, 14), 14);
    scene.add(crab);

    const stalkers = [
      [19.0, -18.0],
      [20.5, -24.0],
      [-15.0, -15.0],
      [-16.0, 14.0],
    ].map(([hx, hz]) => {
      const ctrl = createNightPirate();
      ctrl.root.visible = false;
      scene.add(ctrl.root);
      return {
        homeX: hx,
        homeZ: hz,
        x: hx,
        z: hz,
        hp: 10,
        maxHp: 10,
        active: false,
        atkCd: 0,
        atkAnim: 0,
        pendingStrike: false,
        hitFlash: 0,
        respawnTimer: 0,
        ctrl,
        mesh: ctrl.root,
      };
    });

    // Player & Modular Managers
    const player = createChibiPlayer();
    const spawnPos = initDataRef.current.initialPlayerPos || { x: 8.5, z: 21.5 };
    player.root.position.set(spawnPos.x, getIslandHeight(spawnPos.x, spawnPos.z), spawnPos.z);
    scene.add(player.root);

    const placedCampfires = [];
    const placedBeds = [];
    const placedFloors = [];
    const doors = [];
    const restRooms = [];
    const windowMaterials = [];

    // Enterable Cozy Mushroom Rest Room on Central Meadow (-4.0, -2.5)
    const restX = -4.0;
    const restZ = -2.5;
    const restRoom = createRestRoomHouse((shellMesh) => occluders.push(shellMesh));
    restRoom.group.position.set(restX, getIslandHeight(restX, restZ) - 0.05, restZ);
    scene.add(restRoom.group);
    restRooms.push({ x: restX, z: restZ });
    placedFloors.push({ x: restX, z: restZ });

    // Curved wall colliders around Rest Room leaving a clear front +Z doorway gap!
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const wx = Math.sin(ang) * 1.98;
      const wz = Math.cos(ang) * 1.98;
      if (wz > 0.8 && Math.abs(wx) < 0.72) continue; // Front doorway entrance!
      physicsManager.addStaticCollider(restX + wx, restZ + wz, 0.56, true);
    }

    // Interactive hinged door blocker (blocks Pirates & player when closed; openable with E!)
    const restDoorCollider = physicsManager.addStaticCollider(restX, restZ + 1.56, 0.62, true);
    doors.push({
      x: restX,
      z: restZ + 1.56,
      rotY: 0,
      isDoor: false,
      open: false,
      openAngle: -1.48,
      doorPivot: restRoom.doorPivot,
      collider: restDoorCollider,
    });

    const dayNightManager = new DayNightManager(initDataRef.current.initialTimeWeather || {});
    const weatherManager = new WeatherManager({
      scene,
      initialWeather: initDataRef.current.initialTimeWeather?.weather || "sunny",
      onThunder: () => audioManager.playThunder(),
      onWeatherChange: (_key, label) => {
        callbacksRef.current.onToast?.(`Weather shifting: ${label}`);
      },
    });
    const lightingManager = new LightingManager({
      scene,
      sunLight,
      hemiLight,
      sky,
      waterSystem,
      terrainUniforms: worldMats.terrainUniforms,
      windowMaterials,
      campfires: [],
    });
    const environmentManager = new EnvironmentManager({
      scene,
      swayNodes: nodes,
      campfires: [],
      quality: initQuality,
    });
    const playerController = new PlayerController({
      player,
      camera,
      physicsManager,
      audioManager,
      initialPos: spawnPos,
    });
    const interactionManager = new InteractionManager({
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
    });

    // Dynamic Quality Preset Updater (LOW / MEDIUM / HIGH)
    qualityApplyRef.current = (q) => {
      const cfg = GAME_CONFIG.graphicsPresets[q] || GAME_CONFIG.graphicsPresets.medium;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.maxPixelRatio));
      if (sunLight.shadow.mapSize.x !== cfg.shadowMapSize) {
        sunLight.shadow.mapSize.set(cfg.shadowMapSize, cfg.shadowMapSize);
        if (sunLight.shadow.map) {
          sunLight.shadow.map.dispose();
          sunLight.shadow.map = null;
        }
      }
      waterSystem.setQuality(q);
      environmentManager.setQuality(q);
      postFX.setQuality(q);
    };

    // Restore any previously saved custom shelter structures
    const savedBuildings = initDataRef.current.initialBuildings || [];
    savedBuildings.forEach((b) => {
      if (b && b.type && typeof b.x === "number" && typeof b.z === "number") {
        interactionManager.placeSavedStructure(
          b.type,
          b.x,
          typeof b.y === "number" ? b.y : getIslandHeight(b.x, b.z),
          b.z,
          b.rotY || 0
        );
      }
    });

    // Hover Target Ring & Snap-Grid Blueprint Ghost
    const targetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.56, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
    );
    targetRing.rotation.x = -Math.PI / 2;
    targetRing.visible = false;
    scene.add(targetRing);

    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.45,
    });
    const ghostMesh = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.1, 0.3), ghostMat);
    ghostMesh.visible = false;
    scene.add(ghostMesh);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(0, 0);
    let hoverPoint = null;
    let isOrbiting = false;
    let lastMouseX = 0;

    const updatePointer = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(terrain);
      if (hits.length > 0) {
        hoverPoint = hits[0].point;
        targetRing.visible = !stateRef.current.buildMode;
        targetRing.position.set(hoverPoint.x, hoverPoint.y + 0.08, hoverPoint.z);
      }
    };

    const keys = {};
    if (actionTriggerRef) actionTriggerRef.current = () => interactionManager.performPrimaryAction(hoverPoint, false);
    if (interactTriggerRef) interactTriggerRef.current = () => interactionManager.performInteractAction(hoverPoint);
    if (jumpTriggerRef) jumpTriggerRef.current = () => playerController.triggerJump();
    if (weatherCycleTriggerRef) {
      weatherCycleTriggerRef.current = () => {
        const order = ["sunny", "cloudy", "light_rain", "heavy_rain", "thunderstorm", "foggy", "windy"];
        const idx = order.indexOf(weatherManager.currentWeather);
        weatherManager.setWeather(order[(idx + 1) % order.length]);
      };
    }
    if (dayNightToggleTriggerRef) {
      dayNightToggleTriggerRef.current = () => {
        const nowNight = dayNightManager.toggleDayNight();
        audioManager.play("chime");
        callbacksRef.current.onToast?.(
          nowNight
            ? "Switched to Night — Watch out for Night Pirates! Enter Rest Room to sleep!"
            : "Switched to Day — Bright island morning!"
        );
      };
    }

    const onKeyDown = (e) => {
      keys[e.code] = true;
      if (e.code === "Space") {
        e.preventDefault();
        playerController.triggerJump();
      }
      if (e.code === "KeyF") interactionManager.performPrimaryAction(hoverPoint, false);
      if (e.code === "KeyE") interactionManager.performInteractAction(hoverPoint);
      if (e.code === "KeyR") {
        if (stateRef.current.buildMode) rotateBuildTriggerRef?.current?.();
        else playerController.cameraYaw = 0;
      }
    };
    const onKeyUp = (e) => {
      keys[e.code] = false;
    };
    const onWheel = (e) => playerController.adjustZoom(e.deltaY);
    const onMouseMove = (e) => {
      if (isOrbiting) {
        playerController.cameraYaw -= (e.clientX - lastMouseX) * 0.008;
        lastMouseX = e.clientX;
      }
      updatePointer(e.clientX, e.clientY);
    };
    const onMouseDown = (e) => {
      if (e.button === 2 || e.button === 1) {
        isOrbiting = true;
        lastMouseX = e.clientX;
      } else if (e.button === 0) {
        updatePointer(e.clientX, e.clientY);
        interactionManager.performPrimaryAction(hoverPoint, true);
      }
    };
    const onMouseUp = () => {
      isOrbiting = false;
    };
    const onContextMenu = (e) => e.preventDefault();

    const dom = renderer.domElement;
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    dom.addEventListener("wheel", onWheel, { passive: true });
    dom.addEventListener("mousemove", onMouseMove);
    dom.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    dom.addEventListener("contextmenu", onContextMenu);

    let lastTime = performance.now();
    let rafId = null;
    let vitalTimer = 0;
    let hudSyncTimer = 0;
    const discoveredLocs = new Set();

    const animate = (now) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = now / 1000;

      player.setTool(stateRef.current.activeTool);

      // 1. Update Time & Weather
      dayNightManager.update(dt);
      const dayState = dayNightManager.getInterpolatedState();
      weatherManager.update(dt, dayState, player.root.position);
      const weatherState = weatherManager.getState();

      // 2. Player Movement, Surface Footsteps & Camera Occluders
      let rawX = joystickRef?.current?.x || 0;
      let rawZ = joystickRef?.current?.y || 0;
      if (keys.KeyW || keys.ArrowUp) rawZ -= 1;
      if (keys.KeyS || keys.ArrowDown) rawZ += 1;
      if (keys.KeyA || keys.ArrowLeft) rawX -= 1;
      if (keys.KeyD || keys.ArrowRight) rawX += 1;
      if (keys.KeyQ) playerController.cameraYaw += 1.6 * dt;

      const isSprinting = Boolean(keys.ShiftLeft || keys.ShiftRight || sprintRef?.current);
      const { horizSpeed } = playerController.update(
        dt,
        elapsed,
        { rawX, rawZ, isSprinting },
        interactionManager.isEscaping,
        interactionManager.launchedRaft,
        placedFloors,
        occluders
      );

      // 3. Snap-Grid Blueprint Ghost (teal if valid, coral-red if blocked/overlapping)
      if (stateRef.current.buildMode) {
        const snap = interactionManager.getSnappedBuildTransform(hoverPoint);
        const valid =
          snap.y >= 0.35 &&
          physicsManager.canPlaceStructure(stateRef.current.buildMode, snap.x, snap.z, snap.rotY);
        ghostMat.color.setHex(valid ? 0x5eead4 : 0xfb7185);
        ghostMesh.visible = true;
        const isFlat = stateRef.current.buildMode === "floor" || stateRef.current.buildMode === "roof";
        ghostMesh.scale.set(1, isFlat ? 0.15 : 1, isFlat ? 8 : 1);
        ghostMesh.position.set(
          snap.x,
          snap.y + (stateRef.current.buildMode === "roof" ? 2.4 : isFlat ? 0.12 : 1.05),
          snap.z
        );
        ghostMesh.rotation.y = snap.rotY;
      } else {
        ghostMesh.visible = false;
      }

      // 4. Lighting, Living Environment, Physics Drops & Interactive Nodes/Doors
      lightingManager.update(dayState, weatherState, player.root.position, elapsed);
      environmentManager.update(dt, elapsed, dayState, weatherState, player.root.position);
      physicsManager.update(dt, elapsed, player.root.position);
      interactionManager.updateNodes(dt, elapsed);

      // 5. Ambient Environmental Audio Crossfades
      let nearestFireDist = 99;
      for (let i = 0; i < placedCampfires.length; i++) {
        const f = placedCampfires[i];
        const fd = Math.hypot(player.root.position.x - f.x, player.root.position.z - f.z);
        if (fd < nearestFireDist) nearestFireDist = fd;
      }
      audioManager.updateEnvironment(dt, dayState, weatherState, nearestFireDist);

      // 6. Rabbits & Shore Crab
      crab.position.x = 17 + Math.sin(elapsed * 0.9) * 1.4;
      crab.position.y = getIslandHeight(crab.position.x, 14) + 0.08;
      rabbits.forEach((r) => {
        if (r.respawn > 0) {
          r.respawn -= dt;
          if (r.respawn <= 0) {
            r.hp = 2;
            r.x = r.cx;
            r.z = r.cz;
            r.mesh.visible = true;
          }
          return;
        }
        const dist = Math.hypot(player.root.position.x - r.x, player.root.position.z - r.z);
        if (dist < 4.5 && dist > 1.2) {
          const awayX = (r.x - player.root.position.x) / dist;
          const awayZ = (r.z - player.root.position.z) / dist;
          const step = physicsManager.resolveCollisions(r.x + awayX * 2.1 * dt, r.z + awayZ * 2.1 * dt, 0.35);
          if (getIslandHeight(step.x, step.z) > 0.6) {
            r.x = step.x;
            r.z = step.z;
            r.mesh.rotation.y = Math.atan2(awayX, awayZ);
          }
        } else {
          const ang = elapsed * 0.55 + r.phase;
          r.x = r.cx + Math.cos(ang) * 2.2;
          r.z = r.cz + Math.sin(ang) * 2.2;
          r.mesh.rotation.y = -ang;
        }
        r.mesh.position.set(r.x, getIslandHeight(r.x, r.z) + Math.abs(Math.sin(elapsed * 5 + r.phase)) * 0.16, r.z);
      });

      // 7. Tough Night Raider Pirates (slash with blade; lose sight & patrol island when player is inside Rest Room!)
      const playerInsideRestRoom =
        Math.hypot(player.root.position.x - restX, player.root.position.z - restZ) < 1.98;

      stalkers.forEach((s, idx) => {
        if (dayState.isNight && !interactionManager.isEscaping) {
          if (!s.active) {
            if (s.respawnTimer > 0) {
              s.respawnTimer -= dt;
              return;
            }
            s.active = true;
            s.hp = s.maxHp;
            s.x = s.homeX;
            s.z = s.homeZ;
            s.pendingStrike = false;
            s.mesh.visible = true;
          }
          if (s.active) {
            if (s.hitFlash > 0) s.hitFlash -= dt;
            if (s.atkCd > 0) s.atkCd -= dt;
            if (s.atkAnim > 0) s.atkAnim -= dt;

            let moveTargetX = player.root.position.x;
            let moveTargetZ = player.root.position.z;
            let speed = 3.35;

            if (playerInsideRestRoom) {
              // Player is safe inside Rest Room -> Pirates wander the island searching for you!
              s.pendingStrike = false;
              const patrolAng = elapsed * 0.36 + idx * 1.65;
              const patrolRad = 15 + (idx % 2) * 5;
              moveTargetX = Math.cos(patrolAng) * patrolRad;
              moveTargetZ = Math.sin(patrolAng) * patrolRad;
              speed = 2.6;
            }

            const dx = moveTargetX - s.x;
            const dz = moveTargetZ - s.z;
            const distToTarget = Math.hypot(dx, dz);
            const distToPlayer = Math.hypot(
              player.root.position.x - s.x,
              player.root.position.z - s.z
            );

            // Keep stepping/circling during chase or search; lunge slightly mid-slash
            const stopDist = playerInsideRestRoom ? 0.5 : 1.35;
            const moving = distToTarget > stopDist;
            if (moving) {
              const lungeBoost = s.atkAnim > 0.15 && s.atkAnim < 0.36 ? 1.55 : 1.0;
              let candX = s.x + (dx / distToTarget) * speed * lungeBoost * dt;
              let candZ = s.z + (dz / distToTarget) * speed * lungeBoost * dt;

              // Never allow Pirates inside the Rest Room sanctuary
              const dRest = Math.hypot(candX - restX, candZ - restZ);
              if (dRest < 2.65 && dRest > 0.01) {
                candX = restX + ((candX - restX) / dRest) * 2.65;
                candZ = restZ + ((candZ - restZ) / dRest) * 2.65;
              }

              const step = physicsManager.resolveCollisions(candX, candZ, 0.55);
              s.x = step.x;
              s.z = step.z;
            }

            s.mesh.position.set(s.x, getIslandHeight(s.x, s.z), s.z);
            if (distToTarget > 0.1) {
              s.mesh.rotation.y = Math.atan2(dx, dz);
            }
            s.ctrl.setHpRatio(s.hp / s.maxHp, camera);
            s.ctrl.updateAnimation(elapsed, moving, s.atkAnim, s.hitFlash, !playerInsideRestRoom && distToPlayer < 2.6);

            // Trigger blade slash attack wind-up when in reach outside Rest Room
            if (!playerInsideRestRoom && distToPlayer < 2.25 && s.atkCd <= 0) {
              s.atkCd = 1.35;
              s.atkAnim = 0.55;
              s.pendingStrike = true;
            }

            // Land blade damage right at the forward slash cleave frame
            if (s.pendingStrike && s.atkAnim <= 0.28) {
              s.pendingStrike = false;
              if (!playerInsideRestRoom && distToPlayer < 2.45) {
                audioManager.play("chop");
                physicsManager.spawnBurst(
                  player.root.position.x,
                  player.root.position.y + 0.85,
                  player.root.position.z,
                  0xffe066,
                  9
                );
                callbacksRef.current.onDamagePlayer?.(14, "Pirate slashed you with his blade! (-14 HP)");
              }
            }
          }
        } else {
          s.active = false;
          s.hp = s.maxHp;
          s.respawnTimer = 0;
          s.hitFlash = 0;
          s.atkAnim = 0;
          s.pendingStrike = false;
          s.mesh.visible = false;
        }
      });

      if (!discoveredLocs.has("cave") && Math.hypot(player.root.position.x + 25, player.root.position.z + 4) < 6) {
        discoveredLocs.add("cave");
        callbacksRef.current.onDiscoverLocation?.("Coastal Cave — Mine glowing Cave Crystals!");
      }
      if (!discoveredLocs.has("pirate_ship") && Math.hypot(player.root.position.x - 24.5, player.root.position.z + 21.5) < 8.5) {
        discoveredLocs.add("pirate_ship");
        callbacksRef.current.onDiscoverLocation?.("Crashed Pirate Ship — Pirates raid from here at night!");
      }
      if (!discoveredLocs.has("rest_room") && Math.hypot(player.root.position.x - restX, player.root.position.z - restZ) < 4.5) {
        discoveredLocs.add("rest_room");
        callbacksRef.current.onDiscoverLocation?.("Rest Room — Press E at the door to open, walk inside & press E to Rest/Skip Night!");
      }

      vitalTimer += dt;
      if (vitalTimer >= 1.6) {
        vitalTimer = 0;
        callbacksRef.current.onUpdateVitals?.({
          hungerDelta: -0.5,
          thirstDelta: -0.6,
          energyDelta: isSprinting && horizSpeed > 0.5 ? -3.0 : 2.8,
        });
      }

      hudSyncTimer += dt;
      if (hudSyncTimer >= 0.25) {
        hudSyncTimer = 0;
        callbacksRef.current.onUpdatePlayerPos?.(player.root.position.x, player.root.position.z, player.root.rotation.y);
        callbacksRef.current.onUpdateTimeWeather?.({
          minutes: dayState.minutes,
          day: dayState.day,
          phase: dayState.phase,
          isNight: dayState.isNight,
          weather: weatherState.weather,
          weatherLabel: weatherState.label,
        });
      }

      // 8. Planar Water Reflection Pass (frequency-throttled) + EffectComposer Output
      waterSystem.updateReflection(renderer, scene, camera);
      postFX.render();

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      postFX.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("resize", onResize);
      dom.removeEventListener("wheel", onWheel);
      dom.removeEventListener("mousemove", onMouseMove);
      dom.removeEventListener("mousedown", onMouseDown);
      dom.removeEventListener("contextmenu", onContextMenu);
      waterSystem.dispose();
      postFX.dispose();
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
    };
  }, [actionTriggerRef, dayNightToggleTriggerRef, interactTriggerRef, joystickRef, jumpTriggerRef, rotateBuildTriggerRef, sprintRef, weatherCycleTriggerRef]);

  return <div ref={mountRef} className="fixed inset-0 h-screen w-screen cursor-crosshair overflow-hidden" />;
}
