import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  createTerrainDetailTextures,
  createWoodTextures,
  createRoofTextures,
  createStoneTextures,
  createBarkTextures,
  createFoliageTextures,
  createContactShadowTexture,
} from "./textures";

let sharedMaterials = null;
let sharedContactShadowMat = null;
const sharedContactShadowGeo = new THREE.PlaneGeometry(1, 1);
sharedContactShadowGeo.rotateX(-Math.PI / 2);

export function createContactShadow(radius = 0.7, opacity = 0.72) {
  if (!sharedContactShadowMat) {
    sharedContactShadowMat = new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
  }
  const mat = opacity === 0.75 ? sharedContactShadowMat : sharedContactShadowMat.clone();
  if (opacity !== 0.75) mat.opacity = opacity;
  const decal = new THREE.Mesh(sharedContactShadowGeo, mat);
  decal.scale.set(radius * 2, 1, radius * 2);
  decal.position.y = 0.055;
  decal.renderOrder = 1;
  return decal;
}

export function getWorldMaterials() {
  if (sharedMaterials) return sharedMaterials;

  const terrainTex = createTerrainDetailTextures();
  const woodTex = createWoodTextures("#C98B54", "#B57642");
  const darkWoodTex = createWoodTextures("#8F5A34", "#7C4C2A");
  const roofTex = createRoofTextures();
  const stoneTex = createStoneTextures();
  const barkTex = createBarkTextures();
  const leafTex = createFoliageTextures();

  const terrainUniforms = {
    uRainWetness: { value: 0.0 },
  };

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: terrainTex.map,
    bumpMap: terrainTex.bumpMap,
    bumpScale: 0.04,
    roughness: 0.92,
    metalness: 0.02,
  });

  // World-space FBM grass/sand variation (eliminates tile repetition!) + rain wetness sheen
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uRainWetness = terrainUniforms.uRainWetness;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWorldPosTerrain;")
      .replace(
        "#include <worldpos_vertex>",
        "#include <worldpos_vertex>\nvWorldPosTerrain = (modelMatrix * vec4(transformed, 1.0)).xyz;"
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uRainWetness;\nvarying vec3 vWorldPosTerrain;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float patchA = sin(vWorldPosTerrain.x * 0.14 + cos(vWorldPosTerrain.z * 0.11)) * 0.5 + 0.5;
        float patchB = cos(vWorldPosTerrain.x * 0.07 - vWorldPosTerrain.z * 0.09) * 0.5 + 0.5;
        float meadowMod = mix(0.93, 1.08, patchA * 0.6 + patchB * 0.4);
        diffuseColor.rgb *= meadowMod;
        // Wet shore & rain darkening (always edge0 < edge1 for WebGL2/DirectX safety!)
        float wetShore = 1.0 - smoothstep(0.15, 0.65, vWorldPosTerrain.y);
        float wetAmt = clamp(max(wetShore * 0.45, uRainWetness * 0.55), 0.0, 0.65);
        diffuseColor.rgb *= mix(1.0, 0.84, wetAmt);`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        float shoreRough = 1.0 - smoothstep(0.15, 0.65, vWorldPosTerrain.y);
        float wetSmooth = clamp(max(shoreRough * 0.35, uRainWetness * 0.55), 0.0, 0.6);
        roughnessFactor = mix(roughnessFactor, 0.34, wetSmooth);`
      );
  };
  terrainMat.userData.uniforms = terrainUniforms;

  sharedMaterials = {
    terrain: terrainMat,
    terrainUniforms,
    wood: new THREE.MeshStandardMaterial({
      map: woodTex.map,
      bumpMap: woodTex.bumpMap,
      bumpScale: 0.07,
      roughness: 0.82,
      metalness: 0.03,
    }),
    darkWood: new THREE.MeshStandardMaterial({
      map: darkWoodTex.map,
      bumpMap: darkWoodTex.bumpMap,
      bumpScale: 0.07,
      roughness: 0.86,
      metalness: 0.03,
    }),
    roof: new THREE.MeshStandardMaterial({
      map: roofTex.map,
      bumpMap: roofTex.bumpMap,
      bumpScale: 0.1,
      roughness: 0.7,
      metalness: 0.04,
    }),
    stone: new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.1,
      roughness: 0.9,
      metalness: 0.04,
      flatShading: true,
    }),
    stoneWarm: new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.1,
      color: 0xd8cfc2,
      roughness: 0.88,
      metalness: 0.04,
      flatShading: true,
    }),
    bark: new THREE.MeshStandardMaterial({
      map: barkTex.map,
      bumpMap: barkTex.bumpMap,
      bumpScale: 0.09,
      roughness: 0.9,
      metalness: 0.02,
    }),
    leafMain: new THREE.MeshStandardMaterial({
      map: leafTex.map,
      bumpMap: leafTex.bumpMap,
      bumpScale: 0.06,
      color: 0x97ea76,
      roughness: 0.78,
      metalness: 0.02,
    }),
    leafHighlight: new THREE.MeshStandardMaterial({
      map: leafTex.map,
      bumpMap: leafTex.bumpMap,
      bumpScale: 0.05,
      color: 0xbef59c,
      roughness: 0.72,
      metalness: 0.02,
    }),
    leafShadow: new THREE.MeshStandardMaterial({
      map: leafTex.map,
      bumpMap: leafTex.bumpMap,
      bumpScale: 0.07,
      color: 0x6ec355,
      roughness: 0.84,
      metalness: 0.02,
    }),
  };

  return sharedMaterials;
}

/**
 * Tropical Survival Island Heightmap (140x140 span, island radius ~42m).
 */
export function getIslandHeight(x, z) {
  const distCenter = Math.hypot(x * 0.94, z * 0.94);
  let h = 3.2 - distCenter * 0.082;
  h += Math.sin(x * 0.11) * Math.cos(z * 0.11) * 0.25;

  // Wide flat meadow for player's custom house around (0, 0)
  const meadowDist = Math.hypot(x, z);
  if (meadowDist < 15) {
    const blend = Math.max(0, 1 - meadowDist / 15);
    h = THREE.MathUtils.lerp(h, 1.65, blend * 0.88);
  }

  // Northern ridge
  const mtnDist = Math.hypot(x, z + 27);
  if (mtnDist < 14) {
    h += Math.pow(1 - mtnDist / 14, 1.4) * 3.8;
  }

  // Western cave cliff
  const caveDist = Math.hypot(x + 25, z + 4);
  if (caveDist < 10) {
    h += Math.pow(1 - caveDist / 10, 1.5) * 2.5;
  }

  return h;
}

/**
 * Atmospheric Sky Dome Shader with smooth gradients, procedural drifting pastel FBM clouds,
 * horizon haze, glowing Sun/Moon disc, and twinkling night stars.
 */
export function createSkyDome() {
  const uniforms = {
    uTopColor: { value: new THREE.Color(0x7ccdf2) },
    uHorizonColor: { value: new THREE.Color(0xffe7cb) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
    uStarVisibility: { value: 0.0 },
    uCloudiness: { value: 0.15 },
    uTime: { value: 0.0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform float uStarVisibility;
      uniform float uCloudiness;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float hash2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash2(i + vec2(0.0, 0.0)), hash2(i + vec2(1.0, 0.0)), u.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float t = clamp(dir.y * 1.35, 0.0001, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(t, 0.72));

        // Warm horizon atmospheric haze around sun direction
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0001);
        vec3 discColor = mix(vec3(1.0, 0.96, 0.85), vec3(0.86, 0.93, 1.0), uStarVisibility);
        col += uHorizonColor * pow(sunAmt, 3.0) * 0.18 * (1.0 - uStarVisibility * 0.6);
        col += discColor * pow(sunAmt, 18.0) * 0.32;
        col = mix(col, discColor, smoothstep(0.9968, 0.9989, sunAmt) * 0.94);

        // Soft drifting painterly sky-dome clouds
        if (dir.y > 0.04) {
          vec2 uv = dir.xz / (dir.y + 0.22) * 1.45 + vec2(uTime * 0.012, uTime * 0.004);
          float c = fbm(uv);
          float threshold = mix(0.62, 0.36, clamp(uCloudiness, 0.0, 1.0));
          float cloudMask = smoothstep(threshold, threshold + 0.22, c) * smoothstep(0.04, 0.28, dir.y);
          vec3 cloudCol = mix(uHorizonColor * 0.98 + vec3(0.12), vec3(0.99, 0.99, 1.0), 0.55 - uStarVisibility * 0.4);
          col = mix(col, cloudCol, cloudMask * mix(0.45, 0.78, uCloudiness));
        }

        // Twinkling pastel stars at night
        if (uStarVisibility > 0.02 && dir.y > 0.08) {
          vec3 grid = floor(dir * 120.0);
          float n = hash(grid);
          if (n > 0.986) {
            float twinkle = 0.55 + 0.45 * sin(uTime * 2.6 + n * 120.0);
            col += vec3(0.92, 0.96, 1.0) * uStarVisibility * twinkle * smoothstep(0.08, 0.35, dir.y);
          }
        }

        gl_FragColor = vec4(clamp(col, 0.0, 3.0), 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(185, 32, 22), mat);
  return { mesh, uniforms };
}

export function createIslandTerrain() {
  const mats = getWorldMaterials();
  const geo = new THREE.PlaneGeometry(140, 140, 152, 152);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cLush = new THREE.Color(0x96df6d);
  const cWarmGrass = new THREE.Color(0xade87a);
  const cDeepMoss = new THREE.Color(0x75c758);
  const cSand = new THREE.Color(0xf7e3b9);
  const cWetSand = new THREE.Color(0xe6c896);
  const cRock = new THREE.Color(0x98a2ae);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getIslandHeight(x, z);
    pos.setY(i, y);

    // Smooth natural multi-zone blending between wet sand, dry beach, varied grass patches & cliffs
    const wavePatch = (Math.sin(x * 0.17) + Math.cos(z * 0.19)) * 0.5;
    const grassBlend = THREE.MathUtils.smoothstep(y, 0.62, 1.08);
    const rockBlend = THREE.MathUtils.smoothstep(y, 2.85, 3.65);

    const meadowCol = cLush
      .clone()
      .lerp(cWarmGrass, THREE.MathUtils.clamp(wavePatch * 0.5 + 0.5, 0, 1) * 0.55)
      .lerp(cDeepMoss, THREE.MathUtils.clamp(-wavePatch, 0, 1) * 0.45);

    const beachCol = cWetSand.clone().lerp(cSand, THREE.MathUtils.smoothstep(y, 0.12, 0.65));
    const col = beachCol.lerp(meadowCol, grassBlend).lerp(cRock, rockBlend);

    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mats.terrain);
  mesh.receiveShadow = true;
  return mesh;
}

export function createFlippedSchoolBoat() {
  const mats = getWorldMaterials();
  const group = new THREE.Group();

  const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.8, 4.4, 12), mats.wood);
  hull.rotation.z = Math.PI * 0.5;
  hull.rotation.x = Math.PI * 0.86;
  hull.scale.set(0.65, 1, 1.1);
  hull.position.y = 0.55;
  hull.castShadow = true;
  hull.receiveShadow = true;

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6), mats.darkWood);
  mast.position.set(1.4, 0.25, 1.2);
  mast.rotation.z = 1.25;
  mast.rotation.y = 0.4;
  mast.castShadow = true;

  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.65, 0.7), mats.wood);
  crate.position.set(-1.9, 0.32, 1.4);
  crate.rotation.y = 0.5;
  crate.castShadow = true;

  group.add(hull, mast, crate, createContactShadow(2.2, 0.55));
  return group;
}

/**
 * Crashed Pirate Ship (/models/pirate_ship.glb) beached dramatically at the North-East corner of the island!
 */
export function createCrashedPirateShip() {
  const mats = getWorldMaterials();
  const group = new THREE.Group();

  // Scattered broken cargo crates & wooden debris around the crashed hull
  [
    [-3.2, 0.35, 2.2, 0.4],
    [2.9, 0.3, -2.1, -0.5],
    [-2.0, 0.25, -2.5, 0.8],
  ].forEach(([cx, cy, cz, ry]) => {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.72, 0.85), mats.darkWood);
    crate.position.set(cx, cy, cz);
    crate.rotation.y = ry;
    crate.castShadow = true;
    crate.receiveShadow = true;
    group.add(crate);
  });

  // Warm eerie glowing pirate lantern on beach debris
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 8, 8),
    new THREE.MeshStandardMaterial({
      color: 0xffb74d,
      emissive: 0xff6b2b,
      emissiveIntensity: 1.7,
    })
  );
  lantern.position.set(-2.9, 0.85, 2.1);
  group.add(lantern, createContactShadow(4.8, 0.52));

  const loader = new GLTFLoader();
  loader.load("/models/pirate_ship.glb", (gltf) => {
    const ship = gltf.scene;
    const box = new THREE.Box3().setFromObject(ship);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Scale ship hull to ~9.4m long
    const targetLen = 9.4;
    const maxSpan = Math.max(size.x, size.z, 0.01);
    const scaleFactor = targetLen / maxSpan;

    ship.scale.setScalar(scaleFactor);
    ship.position.set(-center.x * scaleFactor, -box.min.y * scaleFactor - 0.38, -center.z * scaleFactor);

    // Tilted & grounded as if slammed onto the rocky shore
    const wreckWrapper = new THREE.Group();
    wreckWrapper.rotation.set(0.16, 0, -0.15);
    wreckWrapper.add(ship);

    ship.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.material) {
        child.material = child.material.clone();
        if (child.material.map) {
          child.material.map.colorSpace = THREE.SRGBColorSpace;
          child.material.map.needsUpdate = true;
        }
        child.material.roughness = 0.84;
        child.material.metalness = 0.06;
        child.material.needsUpdate = true;
      }
    });

    group.add(wreckWrapper);
  });

  return group;
}

/**
 * Splits MushroomHouse's front sculpted wooden door triangles cleanly from its shell
 * so the real GLB door swings open & closed on hinges and the player can walk inside to rest!
 */
export function createRestRoomHouse(onShellReady) {
  const mats = getWorldMaterials();
  const group = new THREE.Group();

  // Cozy interior wooden floor, plush Rest Bed & warm lantern inside MushroomHouse
  const innerFloor = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.14, 16), mats.wood);
  innerFloor.position.y = 0.08;
  innerFloor.receiveShadow = true;
  group.add(innerFloor);

  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.28, 1.65), mats.darkWood);
  bedFrame.position.set(-0.42, 0.24, -0.35);
  bedFrame.castShadow = true;
  const blanket = new THREE.Mesh(
    new THREE.BoxGeometry(0.96, 0.18, 1.15),
    new THREE.MeshStandardMaterial({ color: 0xe88662, roughness: 0.85 })
  );
  blanket.position.set(-0.42, 0.42, -0.15);
  const pillow = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.14, 0.36),
    new THREE.MeshStandardMaterial({ color: 0xfff8ee, roughness: 0.9 })
  );
  pillow.position.set(-0.42, 0.45, -0.92);
  group.add(bedFrame, blanket, pillow);

  const lampBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xffe48c, emissive: 0xffb84d, emissiveIntensity: 1.8 })
  );
  lampBulb.position.set(0.55, 1.35, -0.45);
  const lampLight = new THREE.PointLight(0xffb84d, 2.0, 7.5);
  lampLight.position.set(0.55, 1.35, -0.45);

  // Warm cozy front porch lantern & window glow so the doorway and stem are warmly lit
  const porchLantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xffe8a3, emissive: 0xffb84d, emissiveIntensity: 1.9 })
  );
  porchLantern.position.set(0.75, 2.08, 1.92);
  const porchBracket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.08), mats.darkWood);
  porchBracket.position.set(0.65, 2.18, 1.88);
  const porchLight = new THREE.PointLight(0xffd28e, 2.6, 9.5);
  porchLight.position.set(0.72, 2.05, 2.12);

  // Subtle warm window backlight glows (side window + upper front porthole)
  const sideWindowGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xffdf94, emissive: 0xffae42, emissiveIntensity: 1.3 })
  );
  sideWindowGlow.position.set(1.42, 1.48, 0.08);
  const topWindowGlow = sideWindowGlow.clone();
  topWindowGlow.scale.setScalar(0.85);
  topWindowGlow.position.set(0.0, 2.38, 1.42);

  group.add(
    lampBulb,
    lampLight,
    porchLantern,
    porchBracket,
    porchLight,
    sideWindowGlow,
    topWindowGlow,
    createContactShadow(2.7, 0.62)
  );

  const scaleFactor = 4.2;
  const doorPivot = new THREE.Group();
  const hingeX = -0.132 * scaleFactor;
  const hingeZ = 0.358 * scaleFactor;
  doorPivot.position.set(hingeX, 0, hingeZ);
  group.add(doorPivot);

  const loader = new GLTFLoader();
  loader.load("/models/rest_room.glb", (gltf) => {
    const src = gltf.scene;
    src.traverse((child) => {
      if (!child.isMesh || !child.geometry) return;

      const geo = child.geometry;
      const pos = geo.attributes.position;
      const idx = geo.index;

      const shellIndices = [];
      const doorIndices = [];

      const triCount = idx ? idx.count / 3 : pos.count / 3;
      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

        const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
        const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
        const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;

        const isDoorLeaf =
          cx > -0.136 && cx < 0.106 && cy > 0.072 && cy < 0.51 && cz > 0.335 && cz < 0.398;
        if (isDoorLeaf) {
          doorIndices.push(i0, i1, i2);
        } else {
          shellIndices.push(i0, i1, i2);
        }
      }

      let mat = child.material ? child.material.clone() : mats.wood;
      if (mat.map) {
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.needsUpdate = true;
      }
      mat.color.setHex(0xfff5ea);
      mat.emissive = new THREE.Color(0x3a291c);
      mat.emissiveIntensity = 0.2;
      mat.roughness = 0.72;
      mat.metalness = 0.02;
      mat.side = THREE.DoubleSide;
      mat.needsUpdate = true;

      const shellGeo = geo.clone();
      shellGeo.setIndex(shellIndices);
      const shellMesh = new THREE.Mesh(shellGeo, mat);
      shellMesh.scale.setScalar(scaleFactor);
      shellMesh.castShadow = true;
      // Disable self-shadowing so the wide cap does not crush the doorway & stem into black shadow
      shellMesh.receiveShadow = false;
      group.add(shellMesh);
      onShellReady?.(shellMesh);

      if (doorIndices.length > 0) {
        const doorGeo = geo.clone();
        doorGeo.setIndex(doorIndices);
        const doorMesh = new THREE.Mesh(doorGeo, mat);
        doorMesh.scale.setScalar(scaleFactor);
        doorMesh.position.set(-hingeX, 0, -hingeZ);
        doorMesh.castShadow = true;
        doorMesh.receiveShadow = false;
        doorPivot.add(doorMesh);
      }
    });
  });

  return { group, doorPivot };
}

export function createEscapeDock() {
  const mats = getWorldMaterials();
  const group = new THREE.Group();

  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.26, 2.8), mats.wood);
  deck.position.set(2.4, 0.55, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  [-0.2, 4.8].forEach((px) => {
    [-1.1, 1.1].forEach((pz) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.6, 8), mats.darkWood);
      post.position.set(px, 0.3, pz);
      post.castShadow = true;
      group.add(post);
    });
  });

  // Glowing crystal beacon on dock post (uses emissive bloom instead of heavy extra light)
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 10),
    new THREE.MeshStandardMaterial({
      color: 0x8ef9eb,
      emissive: 0x3be8d0,
      emissiveIntensity: 1.65,
      roughness: 0.2,
    })
  );
  lantern.position.set(4.8, 1.3, -1.1);
  group.add(lantern);

  return group;
}

export function createEscapeRaft() {
  const mats = getWorldMaterials();
  const raft = new THREE.Group();

  for (let i = -2; i <= 2; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.6, 8), mats.wood);
    log.rotation.x = Math.PI * 0.5;
    log.position.set(i * 0.45, 0.22, 0);
    log.castShadow = true;
    raft.add(log);
  }

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.4, 8), mats.darkWood);
  mast.position.set(0, 1.7, 0);
  mast.castShadow = true;

  const sail = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 1.7, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xfff8ee, roughness: 0.85 })
  );
  sail.position.set(0, 2.15, 0.12);
  sail.castShadow = true;
  raft.add(mast, sail);

  return raft;
}

export function createCampfire() {
  const mats = getWorldMaterials();
  const group = new THREE.Group();

  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), mats.stone);
    rock.position.set(Math.cos(a) * 0.72, 0.16, Math.sin(a) * 0.72);
    rock.castShadow = true;
    group.add(rock);
  }
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.9, 6), mats.darkWood);
    log.rotation.z = Math.PI * 0.35;
    log.rotation.y = (i * Math.PI) / 3;
    log.position.y = 0.22;
    group.add(log);
  }

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.85, 7),
    new THREE.MeshStandardMaterial({
      color: 0xffa73b,
      emissive: 0xff6d1f,
      emissiveIntensity: 1.9,
      roughness: 0.4,
    })
  );
  flame.position.y = 0.54;
  const fireLight = new THREE.PointLight(0xff9b3d, 2.2, 13);
  fireLight.position.y = 1.1;
  group.add(flame, fireLight, createContactShadow(0.95, 0.6));

  return { group, flame, fireLight };
}

export function createHarvestableNode(type = "tree", seed = 0) {
  const mats = getWorldMaterials();
  const group = new THREE.Group();

  if (type === "sapling") {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 1.1, 7), mats.bark);
    stem.position.y = 0.55;
    stem.castShadow = true;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), mats.leafHighlight);
    crown.position.y = 1.2;
    crown.castShadow = true;
    group.add(stem, crown, createContactShadow(0.65, 0.65));
  } else if (type === "pebble") {
    const sMat = seed % 2 === 0 ? mats.stone : mats.stoneWarm;
    const p1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), sMat);
    p1.scale.set(1.2, 0.65, 1);
    p1.position.y = 0.2;
    p1.castShadow = true;
    const p2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), sMat);
    p2.position.set(0.35, 0.15, 0.2);
    group.add(p1, p2, createContactShadow(0.55, 0.55));
  } else if (type === "tree") {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 2.25, 9), mats.bark);
    trunk.position.y = 1.12;
    trunk.rotation.z = 0.05;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.0, 7), mats.bark);
    branch.position.set(0.35, 1.8, 0.15);
    branch.rotation.z = -0.6;
    branch.castShadow = true;
    group.add(trunk, branch);

    [
      [0, 2.88, 0, 1.35, mats.leafMain],
      [-0.84, 2.46, 0.36, 0.96, mats.leafShadow],
      [0.84, 2.52, -0.26, 0.98, mats.leafHighlight],
      [0.16, 2.62, 0.8, 0.92, mats.leafMain],
      [-0.22, 3.48, -0.1, 0.9, mats.leafHighlight],
    ].forEach(([x, y, z, r, mat]) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
      puff.position.set(x, y, z);
      puff.scale.set(1.08, 0.88, 1.08);
      puff.castShadow = true;
      puff.receiveShadow = true;
      group.add(puff);
    });
    group.add(createContactShadow(1.45, 0.68));
  } else if (type === "palm") {
    for (let s = 0; s < 5; s++) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.21 - s * 0.02, 0.26 - s * 0.02, 0.78, 8),
        mats.bark
      );
      seg.position.set(Math.sin(s * 0.25) * 0.32, 0.36 + s * 0.65, 0);
      seg.rotation.z = -0.12 * (s - 1);
      seg.castShadow = true;
      group.add(seg);
    }
    // Arched multi-segment tropical palm fronds
    for (let i = 0; i < 7; i++) {
      const frondGroup = new THREE.Group();
      frondGroup.position.set(0.32, 3.45, 0);
      frondGroup.rotation.y = (i / 7) * Math.PI * 2;
      const fMat = i % 2 === 0 ? mats.leafHighlight : mats.leafMain;

      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.42), fMat);
      b1.position.set(0.48, 0.04, 0);
      b1.rotation.z = -0.12;
      b1.castShadow = true;

      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.05, 0.34), fMat);
      b2.position.set(1.28, -0.18, 0);
      b2.rotation.z = -0.45;
      b2.castShadow = true;

      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 5), fMat);
      tip.position.set(1.82, -0.52, 0);
      tip.rotation.z = -Math.PI * 0.72;
      tip.castShadow = true;

      frondGroup.add(b1, b2, tip);
      group.add(frondGroup);
    }
    group.add(createContactShadow(1.15, 0.6));
  } else if (type === "rock") {
    const sMat = seed % 2 === 0 ? mats.stone : mats.stoneWarm;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), sMat);
    rock.scale.set(1.2, 0.78, 1);
    rock.position.y = 0.45;
    rock.castShadow = true;
    rock.receiveShadow = true;
    const sub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), sMat);
    sub.position.set(0.65, 0.28, 0.35);
    sub.castShadow = true;
    group.add(rock, sub, createContactShadow(1.15, 0.65));
  } else if (type === "crystal") {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), mats.stone);
    rock.position.y = 0.45;
    rock.castShadow = true;
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0x7ef5e3,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.45,
      roughness: 0.25,
      flatShading: true,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), gemMat);
    gem.position.set(0, 1.08, 0.15);
    group.add(rock, gem, createContactShadow(1.05, 0.65));
  } else {
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.66, 10, 8), mats.leafShadow);
    bush.scale.set(1.15, 0.85, 1.15);
    bush.position.y = 0.45;
    bush.castShadow = true;
    group.add(bush, createContactShadow(0.75, 0.6));
    const berryMat = new THREE.MeshStandardMaterial({ color: 0xf24b6a, roughness: 0.45 });
    [[-0.25, 0.65, 0.48], [0.24, 0.74, 0.42], [0, 0.46, 0.6]].forEach(([bx, by, bz]) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.095, 6, 6), berryMat);
      b.position.set(bx, by, bz);
      group.add(b);
    });
  }

  return group;
}

export function createCoastalCave() {
  const mats = getWorldMaterials();
  const group = new THREE.Group();
  const arch = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4, 1), mats.stone);
  arch.scale.set(1.2, 0.9, 1);
  arch.position.y = 1.6;
  arch.castShadow = true;
  arch.receiveShadow = true;

  const mouth = new THREE.Mesh(
    new THREE.CircleGeometry(1.4, 12),
    new THREE.MeshBasicMaterial({ color: 0x161b26 })
  );
  mouth.position.set(0, 1.15, 2.9);

  const glow = new THREE.PointLight(0x5eead4, 2.0, 11);
  glow.position.set(0, 1.2, 3.4);
  group.add(arch, mouth, glow, createContactShadow(3.3, 0.65));
  return group;
}

/**
 * Fortnite-Style 2.5m Snap-Grid Custom House Building Pieces with contact shadows,
 * hinged opening doors, and glowing night windows.
 */
export function createPlacedStructure(type) {
  const mats = getWorldMaterials();
  if (type === "campfire") {
    const cf = createCampfire();
    cf.group.userData.campfireData = cf;
    return cf.group;
  }

  const g = new THREE.Group();

  if (type === "floor") {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.18, 2.5), mats.wood);
    floor.position.y = 0.09;
    floor.receiveShadow = true;
    floor.castShadow = true;
    g.add(floor);
  } else if (type === "wall") {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.1, 0.26), mats.wood);
    wall.position.y = 1.05;
    wall.castShadow = true;
    wall.receiveShadow = true;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.22, 0.3), mats.darkWood);
    beam.position.y = 2.02;
    g.add(wall, beam);
  } else if (type === "door_wall") {
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.1, 0.26), mats.wood);
    left.position.set(-0.91, 1.05, 0);
    left.castShadow = true;
    const right = left.clone();
    right.position.x = 0.91;
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.45, 0.28), mats.darkWood);
    top.position.set(0, 1.88, 0);
    top.castShadow = true;

    const doorPivot = new THREE.Group();
    doorPivot.position.set(-0.56, 0.05, 0);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.62, 0.12), mats.darkWood);
    doorLeaf.position.set(0.55, 0.81, 0);
    doorLeaf.castShadow = true;
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.35 })
    );
    knob.position.set(0.98, 0.82, 0.09);
    doorPivot.add(doorLeaf, knob);

    g.add(left, right, top, doorPivot);
    g.userData.doorPivot = doorPivot;
  } else if (type === "window_wall") {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.85, 0.26), mats.wood);
    base.position.y = 0.42;
    base.castShadow = true;
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.45, 0.26), mats.wood);
    top.position.y = 1.88;
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 0.26), mats.wood);
    pL.position.set(-0.9, 1.25, 0);
    const pR = pL.clone();
    pR.position.x = 0.9;
    const windowMaterial = new THREE.MeshStandardMaterial({
      color: 0xffe48c,
      emissive: 0xffb84d,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.78, 0.1), windowMaterial);
    glass.position.set(0, 1.25, 0);
    g.add(base, top, pL, pR, glass);
    g.userData.windowMaterial = windowMaterial;
  } else if (type === "roof") {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.22, 2.7), mats.roof);
    slope.position.set(0, 2.4, 0);
    slope.rotation.x = 0.46;
    slope.castShadow = true;
    slope.receiveShadow = true;
    g.add(slope);
  } else if (type === "bed") {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, 2.0), mats.darkWood);
    frame.position.y = 0.22;
    frame.castShadow = true;
    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.22, 1.4),
      new THREE.MeshStandardMaterial({ color: 0xe88662, roughness: 0.85 })
    );
    blanket.position.set(0, 0.44, 0.22);
    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.18, 0.45),
      new THREE.MeshStandardMaterial({ color: 0xfff8ee, roughness: 0.9 })
    );
    pillow.position.set(0, 0.48, -0.68);
    g.add(frame, blanket, pillow, createContactShadow(1.0, 0.6));
  }

  return g;
}
