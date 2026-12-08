import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createContactShadow } from "./worldBuilder";

function createToolSet() {
  const toolMeshes = {};
  const woodHandle = new THREE.MeshStandardMaterial({ color: 0x9c663b, roughness: 0.8 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xd0d9e0, metalness: 0.35, roughness: 0.45 });

  // Survival Recipe Book in hand
  const book = new THREE.Group();
  const bookCover = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.06, 0.28),
    new THREE.MeshStandardMaterial({ color: 0xc87a43, roughness: 0.8 })
  );
  bookCover.position.set(0, 0, 0.12);
  book.add(bookCover);
  toolMeshes.recipe_book = book;

  // Wooden Axe
  const axe = new THREE.Group();
  const axeStick = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.54, 8), woodHandle);
  axeStick.rotation.x = Math.PI * 0.45;
  axeStick.position.z = 0.2;
  const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.17, 0.2), steelMat);
  axeHead.position.set(0, 0.05, 0.42);
  axe.add(axeStick, axeHead);
  axe.visible = false;
  toolMeshes.axe = axe;

  // Stone Breaker (Pickaxe)
  const pickaxe = new THREE.Group();
  const pickStick = axeStick.clone();
  const pickHead = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.075, 0.085), steelMat);
  pickHead.position.set(0, 0.04, 0.42);
  pickaxe.add(pickStick, pickHead);
  pickaxe.visible = false;
  toolMeshes.pickaxe = pickaxe;

  // Builder Hammer
  const hammer = new THREE.Group();
  const hamStick = axeStick.clone();
  const hamHead = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.24, 8), steelMat);
  hamHead.rotation.z = Math.PI * 0.5;
  hamHead.position.set(0, 0.04, 0.42);
  hammer.add(hamStick, hamHead);
  hammer.visible = false;
  toolMeshes.hammer = hammer;

  // Bamboo Fishing Rod
  const rod = new THREE.Group();
  const rodStick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.92, 8), woodHandle);
  rodStick.rotation.x = Math.PI * 0.35;
  rodStick.position.set(0, 0.2, 0.38);
  rod.add(rodStick);
  rod.visible = false;
  toolMeshes.fishing_rod = rod;

  return toolMeshes;
}

/**
 * Multi-joint GPU vertex articulation tailored to CharacterDoll (/models/player.glb):
 * - Height 0.00..0.28, facing +Z, center X around -0.008
 * - Hip split -> Thigh + Knee bend + Foot lift
 * - Shoulder -> Upper arm + Elbow bend + Relaxed natural arm rest
 * - Pelvis lateral sway & roll + Torso counter-twist, lean & chest breathing
 * - Head idle look-around, nod & subtle counter-stabilization during walks
 */
function attachGlbProceduralRig(mat, rigUniforms) {
  mat.onBeforeCompile = (shader) => {
    Object.entries(rigUniforms).forEach(([k, v]) => {
      shader.uniforms[k] = v;
    });

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uLegSwingL;
        uniform float uLegSwingR;
        uniform float uKneeBendL;
        uniform float uKneeBendR;
        uniform float uArmSwingL;
        uniform float uArmSwingR;
        uniform float uElbowBendL;
        uniform float uElbowBendR;
        uniform float uPelvisSwayX;
        uniform float uPelvisRoll;
        uniform float uTorsoLean;
        uniform float uTorsoTwist;
        uniform float uHeadYaw;
        uniform float uHeadPitch;
        uniform float uBreath;
        uniform float uJumpPose;

        vec2 rot2D(vec2 p, float a) {
          float s = sin(a);
          float c = cos(a);
          return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
        }`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        // Exact CharacterDoll proportions (height 0.00..0.28, facing +Z)
        // Always ensure edge0 < edge1 in smoothstep() to prevent NaN on DirectX/ANGLE!
        float legMask = 1.0 - smoothstep(0.056, 0.084, position.y);
        float shinMask = 1.0 - smoothstep(0.022, 0.044, position.y);
        float isPlusXLeg = smoothstep(-0.015, 0.001, position.x); // +X leg (char's left leg)

        // 1. Natural Leg Swing (Hip at y = 0.076) + Knee Bend (Knee at y = 0.040)
        if (legMask > 0.001) {
          float hipAngle = mix(uLegSwingR, uLegSwingL, isPlusXLeg) * legMask;
          float kneeAngle = mix(uKneeBendR, uKneeBendL, isPlusXLeg) * shinMask;

          // Knee bend rotates lower leg backward naturally
          if (shinMask > 0.001) {
            vec2 yzK = transformed.yz - vec2(0.040, 0.006);
            yzK = rot2D(yzK, kneeAngle);
            transformed.yz = yzK + vec2(0.040, 0.006);
          }

          // Hip stride swing
          vec2 yzH = transformed.yz - vec2(0.076, 0.006);
          yzH = rot2D(yzH, hipAngle);
          transformed.yz = yzH + vec2(0.076, 0.006);

          // Step ground clearance + jump tuck
          transformed.y += abs(sin(hipAngle)) * 0.009 * legMask + uJumpPose * 0.012 * legMask;
        }

        // 2. Natural Arms & Elbows (Right arm at -X, Left arm at +X, y = 0.088..0.158)
        float armVert = (1.0 - smoothstep(0.136, 0.162, position.y)) * smoothstep(0.082, 0.104, position.y);
        float armMaskRight = (1.0 - smoothstep(-0.042, -0.028, position.x)) * armVert; // -X arm (Right hand)
        float armMaskLeft = smoothstep(0.016, 0.030, position.x) * armVert;           // +X arm (Left hand)
        float forearmMask = 1.0 - smoothstep(0.098, 0.125, position.y);

        if (armMaskRight > 0.001) {
          // Relaxed natural downward arm posture + elbow bend
          vec2 xyR = transformed.xy - vec2(-0.034, 0.144);
          xyR = rot2D(xyR, -0.10 * armMaskRight - uJumpPose * 0.24 * armMaskRight);
          transformed.xy = xyR + vec2(-0.034, 0.144);

          vec2 yzRE = transformed.yz - vec2(0.118, 0.002);
          yzRE = rot2D(yzRE, uElbowBendR * forearmMask * armMaskRight);
          transformed.yz = yzRE + vec2(0.118, 0.002);

          vec2 yzR = transformed.yz - vec2(0.144, 0.002);
          yzR = rot2D(yzR, uArmSwingR * armMaskRight);
          transformed.yz = yzR + vec2(0.144, 0.002);
        }

        if (armMaskLeft > 0.001) {
          vec2 xyL = transformed.xy - vec2(0.024, 0.144);
          xyL = rot2D(xyL, 0.10 * armMaskLeft + uJumpPose * 0.24 * armMaskLeft);
          transformed.xy = xyL + vec2(0.024, 0.144);

          vec2 yzLE = transformed.yz - vec2(0.118, 0.002);
          yzLE = rot2D(yzLE, uElbowBendL * forearmMask * armMaskLeft);
          transformed.yz = yzLE + vec2(0.118, 0.002);

          vec2 yzL = transformed.yz - vec2(0.144, 0.002);
          yzL = rot2D(yzL, uArmSwingL * armMaskLeft);
          transformed.yz = yzL + vec2(0.144, 0.002);
        }

        // 3. Pelvis & Full Upper Body Motion (weight shift, hip roll, spine twist, lean & breathing)
        float hipBlend = smoothstep(0.045, 0.090, position.y);
        if (hipBlend > 0.001) {
          transformed.x += uPelvisSwayX * hipBlend;
          vec2 xyPelvis = transformed.xy - vec2(-0.008, 0.076);
          xyPelvis = rot2D(xyPelvis, uPelvisRoll * hipBlend);
          transformed.xy = xyPelvis + vec2(-0.008, 0.076);
        }

        float upperMask = smoothstep(0.072, 0.112, position.y);
        if (upperMask > 0.001) {
          // Gentle ribcage breath expansion
          float chestBand = smoothstep(0.088, 0.126, position.y) * (1.0 - smoothstep(0.132, 0.165, position.y));
          transformed.z += uBreath * 0.0026 * chestBand;
          transformed.y += uBreath * 0.0016 * upperMask;

          // Spine counter-twist during walk
          vec2 xzT = rot2D(transformed.xz - vec2(-0.008, 0.0), uTorsoTwist * upperMask);
          transformed.xz = xzT + vec2(-0.008, 0.0);

          // Forward lean when walking/sprinting (negative Y->Z angle tilts top toward +Z!)
          vec2 yzT = transformed.yz - vec2(0.080, 0.0);
          yzT = rot2D(yzT, -uTorsoLean * upperMask);
          transformed.yz = yzT + vec2(0.080, 0.0);
        }

        // 4. Expressive Head Idle Look-Around, Micro-Nod & Walk Stabilization (Neck at y = 0.160)
        float headMask = smoothstep(0.150, 0.180, position.y);
        if (headMask > 0.001) {
          vec2 xzH = rot2D(transformed.xz - vec2(-0.008, 0.0), uHeadYaw * headMask);
          transformed.xz = xzH + vec2(-0.008, 0.0);
          vec2 yzH = rot2D(transformed.yz - vec2(0.160, 0.0), uHeadPitch * headMask);
          transformed.yz = yzH + vec2(0.160, 0.0);
        }`
      );
  };
}

export function createChibiPlayer() {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfbe0c8, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x3a261e, roughness: 0.85 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xfff8ee, roughness: 0.8 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0x3b322c, roughness: 0.85 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1414 });
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  // Lightweight fallback chibi shown briefly until /models/player.glb loads
  const fallbackGroup = new THREE.Group();
  bodyGroup.add(fallbackGroup);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.14, 0.28, 0);
  const legGeo = new THREE.CapsuleGeometry(0.09, 0.16, 4, 8);
  const lLegMesh = new THREE.Mesh(legGeo, skinMat);
  lLegMesh.position.y = -0.1;
  leftLeg.add(lLegMesh);

  const rightLeg = leftLeg.clone();
  rightLeg.position.set(0.14, 0.28, 0);
  fallbackGroup.add(leftLeg, rightLeg);

  const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.24, 12), shortsMat);
  shorts.position.y = 0.38;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.42, 12), shirtMat);
  torso.position.y = 0.66;
  fallbackGroup.add(shorts, torso);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.29, 0.78, 0);
  const armGeo = new THREE.CapsuleGeometry(0.075, 0.22, 4, 8);
  const lArmMesh = new THREE.Mesh(armGeo, skinMat);
  lArmMesh.position.y = -0.14;
  leftArm.add(lArmMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.29, 0.78, 0);
  const rArmMesh = new THREE.Mesh(armGeo, skinMat);
  rArmMesh.position.y = -0.14;
  rightArm.add(rArmMesh);
  fallbackGroup.add(leftArm, rightArm);

  const headGroup = new THREE.Group();
  headGroup.position.y = 1.2;
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 14), skinMat);
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.41, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
  eyeL.position.set(-0.14, 0, 0.34);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.14;
  const shine = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), shineMat);
  shine.position.set(-0.12, 0.02, 0.38);
  headGroup.add(headMesh, hairCap, eyeL, eyeR, shine);
  fallbackGroup.add(headGroup);

  // Right-Hand Tool Pivot anchored cleanly to CharacterDoll's -X right shoulder/hand
  const toolShoulderPivot = new THREE.Group();
  toolShoulderPivot.position.set(-0.24, 0.80, 0.03);
  bodyGroup.add(toolShoulderPivot);

  const toolMount = new THREE.Group();
  toolMount.position.set(-0.04, -0.26, 0.06);
  toolShoulderPivot.add(toolMount);

  const toolMeshes = createToolSet();
  Object.values(toolMeshes).forEach((m) => toolMount.add(m));

  // Shared GPU Animation Uniforms
  const rigUniforms = {
    uLegSwingL: { value: 0 },
    uLegSwingR: { value: 0 },
    uKneeBendL: { value: 0 },
    uKneeBendR: { value: 0 },
    uArmSwingL: { value: 0 },
    uArmSwingR: { value: 0 },
    uElbowBendL: { value: 0 },
    uElbowBendR: { value: 0 },
    uPelvisSwayX: { value: 0 },
    uPelvisRoll: { value: 0 },
    uTorsoLean: { value: 0 },
    uTorsoTwist: { value: 0 },
    uHeadYaw: { value: 0 },
    uHeadPitch: { value: 0 },
    uBreath: { value: 0 },
    uJumpPose: { value: 0 },
  };

  let glbLoaded = false;

  // Load CharacterDoll (/models/player.glb) facing +Z
  const loader = new GLTFLoader();
  loader.load(
    "/models/player.glb",
    (gltf) => {
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scaleFactor = 1.58 / Math.max(0.01, size.y);
      model.scale.setScalar(scaleFactor);
      model.position.set(-center.x * scaleFactor, -box.min.y * scaleFactor, -center.z * scaleFactor);

      // CharacterDoll toes/front already face +Z
      const glbWrapper = new THREE.Group();
      glbWrapper.add(model);

      model.traverse((child) => {
        if (!child.isMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material) {
          child.material = child.material.clone();
          if (child.material.map) {
            child.material.map.colorSpace = THREE.SRGBColorSpace;
            child.material.map.needsUpdate = true;
          }
          child.material.roughness = 0.78;
          child.material.metalness = 0.04;
          attachGlbProceduralRig(child.material, rigUniforms);
          child.material.needsUpdate = true;
        }
      });

      fallbackGroup.visible = false;
      bodyGroup.add(glbWrapper);
      glbLoaded = true;
    },
    undefined,
    () => {
      glbLoaded = false;
    }
  );

  root.add(createContactShadow(0.48, 0.72));

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    setTool(toolId) {
      Object.entries(toolMeshes).forEach(([k, mesh]) => {
        mesh.visible = k === toolId;
      });
    },
    updateAnimation(elapsed, horizSpeed, isSprinting, grounded, swingTimer) {
      const isMoving = horizSpeed > 0.32 && grounded;
      const speedRatio = THREE.MathUtils.clamp(horizSpeed / 6.0, 0, 1.35);
      const strideFreq = isSprinting ? 12.6 : 8.4;
      const cycle = elapsed * strideFreq;

      // Target Walk / Idle Curves
      const targetLegAmp = isMoving ? 0.56 * Math.min(1.15, speedRatio) : 0;
      const legL = isMoving ? Math.sin(cycle) * targetLegAmp : 0;
      const legR = isMoving ? -Math.sin(cycle) * targetLegAmp : 0;

      // Natural knee bend occurs during backswing & recovery lift
      const kneeL = isMoving ? Math.max(0, Math.cos(cycle - 0.5)) * 0.58 * Math.min(1.1, speedRatio) : 0;
      const kneeR = isMoving ? Math.max(0, -Math.cos(cycle - 0.5)) * 0.58 * Math.min(1.1, speedRatio) : 0;

      // Arms counter-swing opposite legs + subtle relaxed idle sway
      const idleArmSway = Math.sin(elapsed * 2.0) * 0.05;
      const armL = isMoving ? -Math.sin(cycle) * targetLegAmp * 0.85 : idleArmSway;
      let armR = isMoving ? Math.sin(cycle) * targetLegAmp * 0.85 : -idleArmSway;

      // Natural slight elbow bend (forward swinging arm bends slightly upward)
      const elbowL = isMoving ? -0.18 - Math.max(0, Math.sin(cycle)) * 0.34 : -0.14;
      let elbowR = isMoving ? -0.18 - Math.max(0, -Math.sin(cycle)) * 0.34 : -0.14;

      // Tool swing overrides Right Arm cleanly (-X side)
      if (swingTimer > 0) {
        const swingWave = Math.sin((swingTimer / 0.28) * Math.PI);
        armR = -0.95 - swingWave * 0.95;
        elbowR = -0.45;
        toolShoulderPivot.rotation.x = -1.25 - swingWave * 1.1;
      } else {
        toolShoulderPivot.rotation.x = THREE.MathUtils.lerp(toolShoulderPivot.rotation.x, armR * 0.85, 0.25);
      }

      // Smoothly interpolate all GPU rig uniforms (prevents abrupt snapping when starting/stopping!)
      const blend = 0.2;
      rigUniforms.uLegSwingL.value = THREE.MathUtils.lerp(rigUniforms.uLegSwingL.value, legL, blend);
      rigUniforms.uLegSwingR.value = THREE.MathUtils.lerp(rigUniforms.uLegSwingR.value, legR, blend);
      rigUniforms.uKneeBendL.value = THREE.MathUtils.lerp(rigUniforms.uKneeBendL.value, kneeL, blend);
      rigUniforms.uKneeBendR.value = THREE.MathUtils.lerp(rigUniforms.uKneeBendR.value, kneeR, blend);
      rigUniforms.uArmSwingL.value = THREE.MathUtils.lerp(rigUniforms.uArmSwingL.value, armL, blend);
      rigUniforms.uArmSwingR.value = THREE.MathUtils.lerp(rigUniforms.uArmSwingR.value, armR, blend);
      rigUniforms.uElbowBendL.value = THREE.MathUtils.lerp(rigUniforms.uElbowBendL.value, elbowL, blend);
      rigUniforms.uElbowBendR.value = THREE.MathUtils.lerp(rigUniforms.uElbowBendR.value, elbowR, blend);

      // Pelvis & Body Motion: lateral weight shift + hip roll + torso counter-twist + sprint lean
      const targetSwayX = isMoving
        ? Math.sin(cycle) * 0.004
        : Math.sin(elapsed * 1.05) * 0.0028; // Subtle idle weight shift!
      const targetPelvisRoll = isMoving
        ? Math.sin(cycle) * 0.065
        : Math.sin(elapsed * 1.05) * 0.025;
      const targetTwist = isMoving
        ? Math.sin(cycle) * 0.11
        : Math.sin(elapsed * 0.72) * 0.035;
      const targetLean = isMoving
        ? (isSprinting ? 0.15 : 0.07)
        : Math.sin(elapsed * 1.9) * 0.015;

      rigUniforms.uPelvisSwayX.value = THREE.MathUtils.lerp(rigUniforms.uPelvisSwayX.value, targetSwayX, 0.16);
      rigUniforms.uPelvisRoll.value = THREE.MathUtils.lerp(rigUniforms.uPelvisRoll.value, targetPelvisRoll, 0.16);
      rigUniforms.uTorsoTwist.value = THREE.MathUtils.lerp(rigUniforms.uTorsoTwist.value, targetTwist, 0.18);
      rigUniforms.uTorsoLean.value = THREE.MathUtils.lerp(rigUniforms.uTorsoLean.value, targetLean, 0.16);
      rigUniforms.uBreath.value = Math.sin(elapsed * 2.2);

      // Expressive Head Animation: curious dual-sine look-around when idle, stabilized subtle nod when walking
      const targetHeadYaw = isMoving
        ? -Math.sin(cycle) * 0.05
        : Math.sin(elapsed * 0.75) * 0.13 + Math.sin(elapsed * 0.33) * 0.07;
      const targetHeadPitch = isMoving
        ? Math.sin(cycle * 2) * 0.04 + 0.03
        : Math.sin(elapsed * 1.45) * 0.05;

      rigUniforms.uHeadYaw.value = THREE.MathUtils.lerp(rigUniforms.uHeadYaw.value, targetHeadYaw, 0.12);
      rigUniforms.uHeadPitch.value = THREE.MathUtils.lerp(rigUniforms.uHeadPitch.value, targetHeadPitch, 0.14);
      rigUniforms.uJumpPose.value = THREE.MathUtils.lerp(rigUniforms.uJumpPose.value, grounded ? 0 : 1, 0.22);

      // Double-frequency vertical walk bob (realistic stride bounce) + gentle idle breath rise
      const targetBob = isMoving
        ? Math.abs(Math.sin(cycle)) * (isSprinting ? 0.095 : 0.055)
        : (Math.sin(elapsed * 2.2) * 0.5 + 0.5) * 0.018;
      bodyGroup.position.y = THREE.MathUtils.lerp(bodyGroup.position.y, targetBob, 0.25);

      if (!glbLoaded) {
        leftLeg.rotation.x = legL;
        rightLeg.rotation.x = legR;
        leftArm.rotation.x = armL;
        rightArm.rotation.x = swingTimer > 0 ? toolShoulderPivot.rotation.x : armR;
      }
    },
  };
}

/**
 * Detailed cute anime-style Island Rabbit with fluffy body, cotton tail,
 * long pink-lined ears, glossy eyes with catchlights, pink nose & paws.
 */
export function createDetailedRabbit() {
  const group = new THREE.Group();
  const furCream = new THREE.MeshStandardMaterial({ color: 0xfff8f0, roughness: 0.85 });
  const furSpot = new THREE.MeshStandardMaterial({ color: 0xe6c3a1, roughness: 0.86 });
  const earPink = new THREE.MeshStandardMaterial({ color: 0xffa6b8, roughness: 0.78 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1414 });
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), furCream);
  torso.scale.set(0.95, 0.88, 1.25);
  torso.position.set(0, 0.26, 0);
  torso.castShadow = true;

  const spot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), furSpot);
  spot.position.set(0.06, 0.32, -0.04);
  spot.scale.set(0.95, 0.75, 1.1);
  group.add(torso, spot);

  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), furCream);
  tail.position.set(0, 0.28, -0.34);
  tail.castShadow = true;
  group.add(tail);

  [[-0.14, 0.08, 0.18], [0.14, 0.08, 0.18], [-0.16, 0.09, -0.16], [0.16, 0.09, -0.16]].forEach(
    ([px, py, pz]) => {
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), furCream);
      paw.scale.set(0.9, 0.7, 1.2);
      paw.position.set(px, py, pz);
      group.add(paw);
    }
  );

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), furCream);
  head.position.set(0, 0.45, 0.24);
  head.scale.set(1.06, 0.96, 1.0);
  head.castShadow = true;
  group.add(head);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), earPink);
  nose.position.set(0, 0.44, 0.455);
  group.add(nose);

  [-0.09, 0.09].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
    eye.position.set(ex, 0.48, 0.42);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), shineMat);
    shine.position.set(ex + 0.01, 0.495, 0.448);
    group.add(eye, shine);
  });

  [-0.09, 0.09].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.25, 4, 8), furCream);
    ear.position.set(ex, 0.72, 0.2);
    ear.rotation.z = ex < 0 ? 0.18 : -0.18;
    ear.rotation.x = -0.12;
    ear.castShadow = true;

    const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.17, 4, 6), earPink);
    inner.position.set(ex, 0.72, 0.225);
    inner.rotation.z = ear.rotation.z;
    inner.rotation.x = ear.rotation.x;
    group.add(ear, inner);
  });

  group.add(createContactShadow(0.38, 0.65));
  return group;
}

/**
 * Multi-joint GPU vertex articulation for Night Pirate (/models/pirate.glb, MushroomNinja):
 * - Height 0.00..0.25, facing -Z (rotated Math.PI in wrapper to face +Z)
 * - Leg center split around x = 0.014, knee bend, arm swing, menacing lean & slash attack!
 */
function attachPirateProceduralRig(mat, rigUniforms) {
  mat.onBeforeCompile = (shader) => {
    Object.entries(rigUniforms).forEach(([k, v]) => {
      shader.uniforms[k] = v;
    });

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uLegSwingL;
        uniform float uLegSwingR;
        uniform float uKneeBendL;
        uniform float uKneeBendR;
        uniform float uArmSwingL;
        uniform float uArmSwingR;
        uniform float uSlashRoll;
        uniform float uTorsoLean;
        uniform float uTorsoTwist;
        uniform float uHitFlash;

        vec2 rot2DPirate(vec2 p, float a) {
          float s = sin(a);
          float c = cos(a);
          return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
        }`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        // Safe smoothsteps (edge0 < edge1) for MushroomNinja (0..0.25)
        float legMask = 1.0 - smoothstep(0.052, 0.078, position.y);
        float shinMask = 1.0 - smoothstep(0.020, 0.042, position.y);
        float isRightFoot = smoothstep(0.005, 0.022, position.x);

        if (legMask > 0.001) {
          float hipAngle = mix(uLegSwingL, uLegSwingR, isRightFoot) * legMask;
          float kneeAngle = mix(uKneeBendL, uKneeBendR, isRightFoot) * shinMask;
          if (shinMask > 0.001) {
            vec2 yzK = transformed.yz - vec2(0.038, -0.006);
            yzK = rot2DPirate(yzK, kneeAngle);
            transformed.yz = yzK + vec2(0.038, -0.006);
          }
          vec2 yzH = transformed.yz - vec2(0.074, -0.006);
          yzH = rot2DPirate(yzH, hipAngle);
          transformed.yz = yzH + vec2(0.074, -0.006);
          transformed.y += abs(sin(hipAngle)) * 0.008 * legMask;
        }

        // Left arm (no blade: y = 0.068..0.155) & Right Blade Arm (+X side down to y = 0.020 so whole blade swings!)
        float armVertL = (1.0 - smoothstep(0.132, 0.155, position.y)) * smoothstep(0.068, 0.092, position.y);
        float armVertR = (1.0 - smoothstep(0.136, 0.160, position.y)) * smoothstep(0.020, 0.045, position.y);
        float armMaskL = (1.0 - smoothstep(-0.046, -0.026, position.x)) * armVertL;
        float armMaskR = smoothstep(0.042, 0.062, position.x) * armVertR;

        if (armMaskL > 0.001) {
          vec2 yzL = transformed.yz - vec2(0.132, -0.005);
          yzL = rot2DPirate(yzL, uArmSwingL * armMaskL);
          transformed.yz = yzL + vec2(0.132, -0.005);
        }
        if (armMaskR > 0.001) {
          // Diagonal slash roll + heavy forward/downward blade cleave around +X shoulder!
          vec2 xyR = transformed.xy - vec2(0.056, 0.132);
          xyR = rot2DPirate(xyR, uSlashRoll * armMaskR);
          transformed.xy = xyR + vec2(0.056, 0.132);

          vec2 yzR = transformed.yz - vec2(0.132, -0.005);
          yzR = rot2DPirate(yzR, uArmSwingR * armMaskR);
          transformed.yz = yzR + vec2(0.132, -0.005);
        }

        // Menacing stalker body lean & twist
        float upperMask = smoothstep(0.068, 0.105, position.y);
        if (upperMask > 0.001) {
          vec2 xzT = rot2DPirate(transformed.xz - vec2(0.014, 0.0), uTorsoTwist * upperMask);
          transformed.xz = xzT + vec2(0.014, 0.0);
          vec2 yzT = transformed.yz - vec2(0.074, 0.0);
          yzT = rot2DPirate(yzT, -uTorsoLean * upperMask);
          transformed.yz = yzT + vec2(0.074, 0.0);
        }`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(0.95, 0.18, 0.22) * uHitFlash;`
      );
  };
}

let cachedPirateGltf = null;
let pirateLoadPromise = null;

function getPirateTemplate() {
  if (cachedPirateGltf) return Promise.resolve(cachedPirateGltf);
  if (!pirateLoadPromise) {
    pirateLoadPromise = new Promise((resolve) => {
      const loader = new GLTFLoader();
      loader.load(
        "/models/pirate.glb",
        (gltf) => {
          cachedPirateGltf = gltf;
          resolve(gltf);
        },
        undefined,
        () => resolve(null)
      );
    });
  }
  return pirateLoadPromise;
}

/**
 * Night Raider Pirate (/models/pirate.glb) — tough enemy with overhead HP bar,
 * red danger aura ring, GPU stalking/slash animation & Boat Escape loot drops!
 */
export function createNightPirate() {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Subtle crimson raid ring around Pirate feet so players spot them cleanly at night
  const raidRing = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.72, 20),
    new THREE.MeshBasicMaterial({ color: 0xff3b5c, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
  );
  raidRing.rotation.x = -Math.PI / 2;
  raidRing.position.y = 0.07;
  root.add(raidRing);

  // Floating 3D Overhead Health Bar (shows Pirate toughness!)
  const hpGroup = new THREE.Group();
  hpGroup.position.set(0, 2.05, 0);
  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x1e1418, side: THREE.DoubleSide })
  );
  const hpFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.89, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xff3b5c, side: THREE.DoubleSide })
  );
  hpFill.position.z = 0.01;
  hpGroup.add(hpBg, hpFill);
  root.add(hpGroup);

  // Lightweight fallback mesh until GLB finishes loading
  const fallback = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.32, 0.75, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0x3b1e2d, roughness: 0.8 })
  );
  fallback.position.y = 0.7;
  fallback.castShadow = true;
  bodyGroup.add(fallback);

  const rigUniforms = {
    uLegSwingL: { value: 0 },
    uLegSwingR: { value: 0 },
    uKneeBendL: { value: 0 },
    uKneeBendR: { value: 0 },
    uArmSwingL: { value: 0 },
    uArmSwingR: { value: 0 },
    uSlashRoll: { value: 0 },
    uTorsoLean: { value: 0 },
    uTorsoTwist: { value: 0 },
    uHitFlash: { value: 0 },
  };

  getPirateTemplate().then((gltf) => {
    if (!gltf) return;
    const model = gltf.scene.clone(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const scaleFactor = 1.78 / Math.max(0.01, size.y);
    model.scale.setScalar(scaleFactor);
    model.position.set(-center.x * scaleFactor, -box.min.y * scaleFactor, -center.z * scaleFactor);

    // Pirate toes face -Z; rotate 180° around Y so he faces +Z toward the player!
    const glbWrapper = new THREE.Group();
    glbWrapper.rotation.y = Math.PI;
    glbWrapper.add(model);

    model.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.material) {
        child.material = child.material.clone();
        if (child.material.map) {
          child.material.map.colorSpace = THREE.SRGBColorSpace;
          child.material.map.needsUpdate = true;
        }
        child.material.roughness = 0.78;
        child.material.metalness = 0.08;
        attachPirateProceduralRig(child.material, rigUniforms);
        child.material.needsUpdate = true;
      }
    });

    fallback.visible = false;
    bodyGroup.add(glbWrapper);
  });

  root.add(createContactShadow(0.68, 0.76));

  return {
    root,
    setHpRatio(ratio, camera) {
      const clamped = THREE.MathUtils.clamp(ratio, 0, 1);
      hpFill.scale.x = Math.max(0.001, clamped);
      hpFill.position.x = -0.445 * (1 - clamped);
      if (camera) hpGroup.quaternion.copy(camera.quaternion);
    },
    updateAnimation(elapsed, isMoving, attackTimer, hitFlashTimer, inCombat = false) {
      const cycle = elapsed * 9.5;
      const amp = isMoving ? 0.56 : 0;
      const legL = isMoving ? Math.sin(cycle) * amp : 0;
      const legR = isMoving ? -Math.sin(cycle) * amp : 0;
      const kneeL = isMoving ? Math.max(0, Math.cos(cycle - 0.5)) * 0.48 : (inCombat ? 0.16 : 0);
      const kneeR = isMoving ? Math.max(0, -Math.cos(cycle - 0.5)) * 0.48 : (inCombat ? 0.16 : 0);

      // Combat ready guard when close vs walking stride
      let armL = isMoving ? -Math.sin(cycle) * amp * 0.85 : Math.sin(elapsed * 3.8) * 0.16;
      let armR = isMoving ? 0.35 + Math.sin(cycle) * 0.25 : 0.48 + Math.sin(elapsed * 4.2) * 0.18;
      let slashRoll = 0.08;
      let torsoTwist = isMoving ? Math.sin(cycle) * 0.11 : Math.sin(elapsed * 3.4) * 0.08;
      let torsoLean = isMoving ? 0.15 : inCombat ? 0.12 : 0.03;

      // Full 3-phase Blade Slash Combat Animation (windup -> fast cleave -> follow-through)!
      if (attackTimer > 0) {
        const p = 1 - Math.min(1, attackTimer / 0.55); // 0 -> 1
        if (p < 0.36) {
          // Wind up blade high & coiled back
          const t = p / 0.36;
          armR = THREE.MathUtils.lerp(0.45, -1.15, t);
          armL = -0.35 * t;
          slashRoll = THREE.MathUtils.lerp(0.1, -0.35, t);
          torsoTwist = THREE.MathUtils.lerp(0, -0.38, t);
          torsoLean = 0.02;
        } else if (p < 0.72) {
          // Explosive forward diagonal blade slash!
          const t = (p - 0.36) / 0.36;
          armR = THREE.MathUtils.lerp(-1.15, 2.05, t);
          armL = THREE.MathUtils.lerp(-0.35, 0.45, t);
          slashRoll = THREE.MathUtils.lerp(-0.35, 0.58, t);
          torsoTwist = THREE.MathUtils.lerp(-0.38, 0.44, t);
          torsoLean = THREE.MathUtils.lerp(0.05, 0.34, t);
        } else {
          // Follow-through recovery
          const t = (p - 0.72) / 0.28;
          armR = THREE.MathUtils.lerp(2.05, 0.45, t);
          armL = THREE.MathUtils.lerp(0.45, 0.0, t);
          slashRoll = THREE.MathUtils.lerp(0.58, 0.08, t);
          torsoTwist = THREE.MathUtils.lerp(0.44, 0.0, t);
          torsoLean = THREE.MathUtils.lerp(0.34, 0.12, t);
        }
      }

      const blend = attackTimer > 0 ? 0.48 : 0.22;
      rigUniforms.uLegSwingL.value = THREE.MathUtils.lerp(rigUniforms.uLegSwingL.value, legL, 0.22);
      rigUniforms.uLegSwingR.value = THREE.MathUtils.lerp(rigUniforms.uLegSwingR.value, legR, 0.22);
      rigUniforms.uKneeBendL.value = THREE.MathUtils.lerp(rigUniforms.uKneeBendL.value, kneeL, 0.22);
      rigUniforms.uKneeBendR.value = THREE.MathUtils.lerp(rigUniforms.uKneeBendR.value, kneeR, 0.22);
      rigUniforms.uArmSwingL.value = THREE.MathUtils.lerp(rigUniforms.uArmSwingL.value, armL, blend);
      rigUniforms.uArmSwingR.value = THREE.MathUtils.lerp(rigUniforms.uArmSwingR.value, armR, blend);
      rigUniforms.uSlashRoll.value = THREE.MathUtils.lerp(rigUniforms.uSlashRoll.value, slashRoll, blend);
      rigUniforms.uTorsoLean.value = THREE.MathUtils.lerp(rigUniforms.uTorsoLean.value, torsoLean, 0.24);
      rigUniforms.uTorsoTwist.value = THREE.MathUtils.lerp(rigUniforms.uTorsoTwist.value, torsoTwist, blend);
      rigUniforms.uHitFlash.value = hitFlashTimer > 0 ? 1.0 : 0.0;

      bodyGroup.position.y = isMoving
        ? Math.abs(Math.sin(cycle)) * 0.075
        : Math.abs(Math.sin(elapsed * 4.2)) * (inCombat ? 0.045 : 0.02);
    },
  };
}

export const createShadowStalker = createNightPirate;

export function createCrab() {
  const group = new THREE.Group();
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xf07167, roughness: 0.7 })
  );
  shell.scale.set(1.2, 0.6, 1);
  shell.position.y = 0.14;
  shell.castShadow = true;
  group.add(shell, createContactShadow(0.28, 0.6));
  return group;
}
