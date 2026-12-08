import * as THREE from "three";

export class LightingManager {
  constructor({ scene, sunLight, hemiLight, sky, waterSystem, terrainUniforms, windowMaterials, campfires }) {
    this.scene = scene;
    this.sunLight = sunLight;
    this.hemiLight = hemiLight;
    this.sky = sky;
    this.waterSystem = waterSystem;
    this.terrainUniforms = terrainUniforms;
    this.windowMaterials = windowMaterials;
    this.campfires = campfires;

    this._cloudyTint = new THREE.Color(0x9cb3c9);
    this._stormTint = new THREE.Color(0x526582);
    this._fogTarget = new THREE.Color();
    this._tmpColor = new THREE.Color();

    this._dayShallow = new THREE.Color(0x6ff2e6);
    this._nightShallow = new THREE.Color(0x286787);
    this._dayMid = new THREE.Color(0x28c5d9);
    this._nightMid = new THREE.Color(0x1b4b6e);
    this._dayDeep = new THREE.Color(0x1678a8);
    this._nightDeep = new THREE.Color(0x0c284a);
    this._dayFoam = new THREE.Color(0xf6ffff);
    this._sunsetFoam = new THREE.Color(0xffd2b8);
  }

  update(dayState, weatherState, playerPos, elapsed) {
    const cloudDarken = weatherState.cloudiness * 0.36 + weatherState.rainAmount * 0.24;
    const lightningBoost = weatherState.lightningFlash * 1.45;

    // 1. Sky Dome Uniforms (clouds, twilight stars, sun/moon halo)
    this.sky.uniforms.uTopColor.value
      .copy(dayState.topColor)
      .lerp(this._cloudyTint, weatherState.cloudiness * 0.42)
      .lerp(this._stormTint, weatherState.rainAmount * 0.42);

    this.sky.uniforms.uHorizonColor.value
      .copy(dayState.horizonColor)
      .lerp(this._cloudyTint, weatherState.cloudiness * 0.4)
      .lerp(this._stormTint, weatherState.rainAmount * 0.34);

    if (lightningBoost > 0.02) {
      this._tmpColor.setHex(0xdbeafe);
      this.sky.uniforms.uTopColor.value.lerp(this._tmpColor, Math.min(0.65, lightningBoost * 0.45));
      this.sky.uniforms.uHorizonColor.value.lerp(this._tmpColor, Math.min(0.5, lightningBoost * 0.3));
    }

    if (this.sky.uniforms.uSunDir) this.sky.uniforms.uSunDir.value.copy(dayState.sunDir);
    if (this.sky.uniforms.uStarVisibility) {
      this.sky.uniforms.uStarVisibility.value =
        dayState.starVisibility * (1 - weatherState.cloudiness * 0.78);
    }
    if (this.sky.uniforms.uCloudiness) this.sky.uniforms.uCloudiness.value = weatherState.cloudiness;
    if (this.sky.uniforms.uTime) this.sky.uniforms.uTime.value = elapsed;

    // 2. Smooth Distance Atmospheric Fog
    this._fogTarget.copy(this.sky.uniforms.uHorizonColor.value);
    this.scene.fog.color.lerp(this._fogTarget, 0.12);
    const targetFogDensity =
      dayState.fogDensity + weatherState.fogBoost * 0.015 + weatherState.rainAmount * 0.0055;
    this.scene.fog.density = THREE.MathUtils.lerp(this.scene.fog.density, targetFogDensity, 0.08);

    // 3. Directional Sun/Moon Shadow Camera + Cloud Softness Tuning
    const shadowDist = 38;
    // Snap shadow target slightly to world texels to reduce shadow edge shimmer
    const sx = Math.round(playerPos.x * 4) / 4;
    const sz = Math.round(playerPos.z * 4) / 4;
    this.sunLight.position.set(
      sx + dayState.sunDir.x * shadowDist,
      playerPos.y + dayState.sunDir.y * shadowDist,
      sz + dayState.sunDir.z * shadowDist
    );
    this.sunLight.target.position.set(sx, playerPos.y, sz);
    this.sunLight.color.copy(dayState.sunColor);
    this.sunLight.intensity =
      Math.max(0.32, dayState.sunIntensity * (1 - cloudDarken)) + lightningBoost;

    // Softer shadows during cloudy weather, crisper during sunny weather
    this.sunLight.shadow.radius = THREE.MathUtils.lerp(1.4, 3.8, weatherState.cloudiness);

    this.hemiLight.color.copy(this.sky.uniforms.uHorizonColor.value).lerp(new THREE.Color(0xffffff), 0.55);
    this.hemiLight.intensity = Math.max(
      0.48,
      dayState.hemiIntensity * (1 - cloudDarken * 0.4) + lightningBoost * 0.25
    );

    // 4. Terrain Rain Wetness Sheen
    if (this.terrainUniforms?.uRainWetness) {
      this.terrainUniforms.uRainWetness.value = THREE.MathUtils.lerp(
        this.terrainUniforms.uRainWetness.value,
        weatherState.rainAmount,
        0.05
      );
    }

    // 5. Stylized Tropical Water Uniforms & Reflections
    if (this.waterSystem?.uniforms) {
      const u = this.waterSystem.uniforms;
      const sunsetMix = dayState.phase === "Sunset" ? 0.65 : dayState.phase === "Sunrise" ? 0.35 : 0;
      const nightMix = dayState.starVisibility * 0.72;

      u.uTime.value = elapsed;
      u.uWaveScale.value = 0.85 + weatherState.windStrength * 0.75 + weatherState.rainAmount * 0.45;
      u.uRainRipple.value = weatherState.rainAmount;
      u.uSunDir.value.copy(dayState.sunDir);
      u.uSunColor.value.copy(dayState.sunColor);
      u.uSkyTop.value.copy(this.sky.uniforms.uTopColor.value);
      u.uSkyHorizon.value.copy(this.sky.uniforms.uHorizonColor.value);
      u.uShallowColor.value.copy(this._dayShallow).lerp(this._nightShallow, nightMix);
      u.uMidColor.value.copy(this._dayMid).lerp(this._nightMid, nightMix);
      u.uDeepColor.value.copy(this._dayDeep).lerp(this._nightDeep, nightMix);
      u.uFoamColor.value.copy(this._dayFoam).lerp(this._sunsetFoam, sunsetMix);
    }

    // 6. Night Glowing Windows & Flickering Warm Campfires
    const nightGlow = THREE.MathUtils.clamp(
      dayState.starVisibility + (dayState.phase === "Sunset" ? 0.35 : 0),
      0.12,
      1.0
    );
    this.windowMaterials.forEach((m) => {
      m.emissiveIntensity = 0.22 + nightGlow * 1.15;
    });

    this.campfires.forEach((f, idx) => {
      const flicker = 0.88 + Math.sin(elapsed * 11 + idx * 2.1) * 0.12 + Math.cos(elapsed * 17) * 0.06;
      const baseIntensity = dayState.isNight ? 3.2 : 1.4;
      if (f.light) f.light.intensity = baseIntensity * flicker;
      if (f.flame) {
        f.flame.scale.set(0.95 + flicker * 0.1, 0.85 + flicker * 0.28, 0.95 + flicker * 0.1);
      }
    });
  }
}
