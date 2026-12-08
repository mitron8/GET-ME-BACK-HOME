import * as THREE from "three";
import { getIslandHeight } from "../worldBuilder";

const QUALITY_REFLECTION = {
  low: { enabled: false, size: 128, interval: 99 },
  medium: { enabled: true, size: 256, interval: 3 },
  high: { enabled: true, size: 512, interval: 2 },
};

/**
 * Stylized Tropical Ocean System:
 * - Multi-layer directional waves with analytical surface normals
 * - Exact shoreline depth attribute derived from island terrain height
 * - View-dependent Schlick Fresnel reflection + configurable planar reflection render target
 * - Shallow turquoise transparency, animated underwater caustics, and organic shore-wash foam
 */
export class WaterSystem {
  constructor(quality = "medium") {
    this.waterY = 0.08;
    this.quality = QUALITY_REFLECTION[quality] ? quality : "medium";
    this.frameCount = 0;

    // Reflection setup (mirrored virtual camera across y = waterY, standard RGBA8 avoids HalfFloat NaN artifacts)
    const qCfg = QUALITY_REFLECTION[this.quality];
    this.renderTarget = new THREE.WebGLRenderTarget(qCfg.size, qCfg.size, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.UnsignedByteType,
    });
    this.virtualCamera = new THREE.PerspectiveCamera();
    this.textureMatrix = new THREE.Matrix4();
    this._clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.waterY);

    // Higher-density ocean plane with per-vertex shoreline ground height for crisp non-oval coastal contours
    const geo = new THREE.PlaneGeometry(300, 300, 176, 176);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const groundHeights = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      groundHeights[i] = getIslandHeight(x, z);
    }
    geo.setAttribute("aGroundHeight", new THREE.BufferAttribute(groundHeights, 1));

    this.uniforms = {
      uTime: { value: 0 },
      uWaveScale: { value: 1.0 },
      uWindDir: { value: new THREE.Vector2(0.85, 0.52).normalize() },
      uRainRipple: { value: 0.0 },
      uSunDir: { value: new THREE.Vector3(0.45, 0.78, 0.4).normalize() },
      uSunColor: { value: new THREE.Color(0xfff3d8) },
      uSkyTop: { value: new THREE.Color(0x86d5f5) },
      uSkyHorizon: { value: new THREE.Color(0xffe8cc) },
      uShallowColor: { value: new THREE.Color(0x6ff2e6) },
      uMidColor: { value: new THREE.Color(0x28c5d9) },
      uDeepColor: { value: new THREE.Color(0x1678a8) },
      uFoamColor: { value: new THREE.Color(0xf6ffff) },
      tReflection: { value: this.renderTarget.texture },
      uTextureMatrix: { value: this.textureMatrix },
      uReflectionStrength: { value: qCfg.enabled ? 0.52 : 0.0 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: true,
      vertexShader: `
        attribute float aGroundHeight;
        uniform float uTime;
        uniform float uWaveScale;
        uniform vec2 uWindDir;
        uniform mat4 uTextureMatrix;

        varying vec3 vWorldPos;
        varying float vGroundHeight;
        varying vec4 vReflCoord;

        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float shoreAtten = smoothstep(-0.35, 1.6, 0.08 - aGroundHeight);

          // Four layered non-aligned ocean wave trains
          float w1 = sin(dot(wp.xz, vec2(0.24, 0.16)) + uTime * 1.65) * 0.075;
          float w2 = cos(dot(wp.xz, vec2(-0.18, 0.27)) + uTime * 1.25) * 0.055;
          float w3 = sin(dot(wp.xz, uWindDir) * 0.52 + uTime * 2.35) * 0.032;
          float w4 = cos(dot(wp.xz, vec2(0.41, -0.35)) - uTime * 1.9) * 0.024;
          wp.y += (w1 + w2 + w3 + w4) * uWaveScale * mix(0.25, 1.0, shoreAtten);

          vWorldPos = wp.xyz;
          vGroundHeight = aGroundHeight;
          vReflCoord = uTextureMatrix * wp;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uWaveScale;
        uniform vec2 uWindDir;
        uniform float uRainRipple;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyTop;
        uniform vec3 uSkyHorizon;
        uniform vec3 uShallowColor;
        uniform vec3 uMidColor;
        uniform vec3 uDeepColor;
        uniform vec3 uFoamColor;
        uniform sampler2D tReflection;
        uniform float uReflectionStrength;

        varying vec3 vWorldPos;
        varying float vGroundHeight;
        varying vec4 vReflCoord;

        // Smooth procedural water caustic pattern
        float causticPattern(vec2 p, float t) {
          vec2 p1 = p * 0.85 + vec2(t * 0.32, -t * 0.24);
          vec2 p2 = p * 1.15 + vec2(-t * 0.27, t * 0.35);
          float a = sin(p1.x + sin(p1.y * 1.3 + t)) * cos(p1.y + cos(p1.x * 1.1));
          float b = sin(p2.x - cos(p2.y * 1.2)) * cos(p2.y + sin(p2.x * 1.4 - t));
          return smoothstep(0.32, 0.92, abs(a + b) * 0.55);
        }

        // Analytical multi-frequency normal for crisp sun glints & Fresnel distortion
        vec3 computeWaterNormal(vec2 xz, float t) {
          float dx =
            cos(xz.x * 0.42 + xz.y * 0.28 + t * 1.9) * 0.045 +
            sin(xz.x * 0.95 - xz.y * 0.62 - t * 2.5) * 0.03 +
            cos(dot(xz, uWindDir) * 1.65 + t * 3.1) * 0.022;
          float dz =
            cos(xz.y * 0.46 - xz.x * 0.22 + t * 1.6) * 0.045 +
            cos(xz.y * 0.88 + xz.x * 0.58 + t * 2.2) * 0.03 +
            sin(dot(xz, uWindDir) * 1.5 - t * 2.7) * 0.022;
          return normalize(vec3(-dx * uWaveScale, 1.0, -dz * uWaveScale));
        }

        void main() {
          float waterDepth = max(0.0, vWorldPos.y - vGroundHeight);
          vec3 N = computeWaterNormal(vWorldPos.xz, uTime);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);

          // Gradual tropical water depth gradient (shallow aqua -> vibrant turquoise -> deep sea blue)
          float tMid = smoothstep(0.15, 1.45, waterDepth);
          float tDeep = smoothstep(1.3, 4.4, waterDepth);
          vec3 waterCol = mix(uShallowColor, uMidColor, tMid);
          waterCol = mix(waterCol, uDeepColor, tDeep);

          // Animated shallow-water caustics near beaches & coves
          float causticMask = (1.0 - smoothstep(0.15, 1.95, waterDepth)) * smoothstep(0.02, 0.22, waterDepth);
          float caustics = causticPattern(vWorldPos.xz, uTime);
          waterCol += uFoamColor * caustics * causticMask * 0.24;

          // View-dependent Schlick Fresnel reflection (sky gradient + planar reflection target)
          float ndotv = clamp(dot(N, V), 0.0, 0.9999);
          float fresnel = 0.05 + 0.95 * pow(max(1.0 - ndotv, 0.0001), 3.6);

          vec3 R = reflect(-V, N);
          vec3 skyRefl = mix(uSkyHorizon, uSkyTop, clamp(R.y * 1.25 + 0.12, 0.0, 1.0));

          if (uReflectionStrength > 0.01 && vReflCoord.w > 0.001) {
            vec2 reflUV = vReflCoord.xy / vReflCoord.w;
            reflUV += N.xz * 0.045;
            if (reflUV.x > 0.01 && reflUV.x < 0.99 && reflUV.y > 0.01 && reflUV.y < 0.99) {
              vec3 envSample = texture2D(tReflection, reflUV).rgb;
              skyRefl = mix(skyRefl, envSample, uReflectionStrength);
            }
          }

          vec3 col = mix(waterCol, skyRefl, clamp(fresnel * 0.72, 0.08, 0.78));

          // Soft anime sunlight highlights & sparkles
          vec3 H = normalize(L + V);
          float ndoth = max(dot(N, H), 0.0001);
          float spec = pow(ndoth, 84.0);
          float broadGlint = pow(ndoth, 16.0);
          col += uSunColor * (spec * 0.85 + broadGlint * 0.14);

          // Raindrop ripples on water surface during rain/storms
          if (uRainRipple > 0.04) {
            float ripA = sin(vWorldPos.x * 3.8 + uTime * 9.5) * sin(vWorldPos.z * 3.8 - uTime * 8.2);
            float ripB = cos((vWorldPos.x + vWorldPos.z) * 4.5 - uTime * 11.0);
            float rip = smoothstep(0.84, 0.98, max(ripA, ripB));
            col = mix(col, uFoamColor, rip * uRainRipple * 0.32);
          }

          // Organic lapping shoreline foam following exact terrain contour (no oval!)
          float washWave = sin(vWorldPos.x * 0.35 + vWorldPos.z * 0.28 - uTime * 2.2) * 0.14;
          float shoreDist = waterDepth + washWave;
          float mainFoam = 1.0 - smoothstep(0.02, 0.28, abs(shoreDist - 0.14));
          float secondaryRipple = (1.0 - smoothstep(0.02, 0.18, abs(shoreDist - 0.55))) * 0.45;
          float shoreNoise = 0.65 + 0.35 * sin(vWorldPos.x * 1.8 - uTime * 1.4) * cos(vWorldPos.z * 1.9 + uTime * 1.1);
          float foamMask = clamp((mainFoam + secondaryRipple) * shoreNoise, 0.0, 1.0);
          col = mix(col, uFoamColor, foamMask * 0.78);

          // Transparent crystal-clear shallow edge fading smoothly over wet sand
          float alpha = mix(0.42, 0.96, smoothstep(0.0, 1.1, waterDepth));
          alpha = max(alpha, foamMask * 0.85);
          if (vGroundHeight > vWorldPos.y + 0.08) discard;

          gl_FragColor = vec4(clamp(col, 0.0, 3.0), alpha);
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.y = this.waterY;
  }

  setQuality(quality) {
    const qCfg = QUALITY_REFLECTION[quality] || QUALITY_REFLECTION.medium;
    this.quality = quality;
    this.uniforms.uReflectionStrength.value = qCfg.enabled ? (quality === "high" ? 0.62 : 0.45) : 0.0;
    if (this.renderTarget.width !== qCfg.size) {
      this.renderTarget.setSize(qCfg.size, qCfg.size);
    }
  }

  /**
   * Renders planar sky & island reflection into a low-res target every N frames for performance.
   */
  updateReflection(renderer, scene, camera) {
    const qCfg = QUALITY_REFLECTION[this.quality];
    if (!qCfg || !qCfg.enabled) return;

    if (this.frameCount % qCfg.interval !== 0) {
      this.frameCount += 1;
      return;
    }
    this.frameCount += 1;

    // Mirror camera vertically across y = waterY
    this.virtualCamera.copy(camera);
    this.virtualCamera.position.y = 2 * this.waterY - camera.position.y;
    const lookDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    lookDir.y = -lookDir.y;
    const lookAt = this.virtualCamera.position.clone().add(lookDir);
    this.virtualCamera.up.set(0, 1, 0);
    this.virtualCamera.lookAt(lookAt);
    this.virtualCamera.updateMatrixWorld();

    // Update texture projection matrix for fragment lookup
    this.textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    this.textureMatrix.multiply(this.virtualCamera.projectionMatrix);
    this.textureMatrix.multiply(this.virtualCamera.matrixWorldInverse);

    // Hide water mesh & skip redundant shadow map regeneration during reflection pass
    const prevVisible = this.mesh.visible;
    const prevTarget = renderer.getRenderTarget();
    const prevXr = renderer.xr.enabled;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    this.mesh.visible = false;

    renderer.setRenderTarget(this.renderTarget);
    renderer.clear();
    renderer.render(scene, this.virtualCamera);

    this.mesh.visible = prevVisible;
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.setRenderTarget(prevTarget);
    renderer.xr.enabled = prevXr;
  }

  dispose() {
    this.renderTarget.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
