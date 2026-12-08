import * as THREE from "three";
import { GAME_CONFIG } from "../config";
import { getIslandHeight } from "../worldBuilder";

const WEATHER_LABELS = {
  sunny: "Clear Sunny",
  cloudy: "Soft Clouds",
  light_rain: "Light Rain",
  heavy_rain: "Heavy Rain",
  thunderstorm: "Thunderstorm",
  foggy: "Morning Mist",
  windy: "Island Breeze",
};

const WEATHER_TARGETS = {
  sunny: { rain: 0, cloud: 0.05, fog: 0.0, wind: 0.35, thunder: 0 },
  cloudy: { rain: 0, cloud: 0.65, fog: 0.15, wind: 0.55, thunder: 0 },
  light_rain: { rain: 0.45, cloud: 0.72, fog: 0.25, wind: 0.75, thunder: 0 },
  heavy_rain: { rain: 0.92, cloud: 0.88, fog: 0.45, wind: 1.1, thunder: 0 },
  thunderstorm: { rain: 1.0, cloud: 0.98, fog: 0.55, wind: 1.45, thunder: 1.0 },
  foggy: { rain: 0, cloud: 0.4, fog: 0.92, wind: 0.25, thunder: 0 },
  windy: { rain: 0, cloud: 0.32, fog: 0.05, wind: 1.55, thunder: 0 },
};

export class WeatherManager {
  constructor({ scene, initialWeather = "sunny", onThunder, onWeatherChange }) {
    this.scene = scene;
    this.currentWeather = WEATHER_TARGETS[initialWeather] ? initialWeather : "sunny";
    this.onThunder = onThunder;
    this.onWeatherChange = onWeatherChange;

    const initT = WEATHER_TARGETS[this.currentWeather];
    this.rainAmount = initT.rain;
    this.cloudiness = initT.cloud;
    this.fogBoost = initT.fog;
    this.windStrength = initT.wind;
    this.lightningFlash = 0;

    this.timer = this._nextDuration();
    this.thunderTimer = 4 + Math.random() * 6;

    // Pooled rain streaks
    this.rainCount = 280;
    this.rainPool = [];
    const rainGeo = new THREE.BoxGeometry(0.035, 0.62, 0.035);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xd9f4ff,
      transparent: true,
      opacity: 0.55,
    });
    this.rainGroup = new THREE.Group();
    for (let i = 0; i < this.rainCount; i++) {
      const drop = new THREE.Mesh(rainGeo, rainMat);
      drop.visible = false;
      drop.position.set(0, -50, 0);
      this.rainGroup.add(drop);
      this.rainPool.push({
        mesh: drop,
        x: (Math.random() - 0.5) * 34,
        y: Math.random() * 18,
        z: (Math.random() - 0.5) * 34,
        speed: 17 + Math.random() * 6,
      });
    }
    this.scene.add(this.rainGroup);

    // Pooled rain ground splash & water ripple rings
    this.splashPool = [];
    const splashGeo = new THREE.RingGeometry(0.08, 0.19, 10);
    splashGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 42; i++) {
      const m = new THREE.Mesh(
        splashGeo,
        new THREE.MeshBasicMaterial({
          color: 0xe6fbff,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
        })
      );
      m.visible = false;
      this.scene.add(m);
      this.splashPool.push({ mesh: m, life: 0, maxLife: 0.4 });
    }
  }

  _nextDuration() {
    const { minDurationSec, maxDurationSec } = GAME_CONFIG.weather;
    return minDurationSec + Math.random() * (maxDurationSec - minDurationSec);
  }

  setWeather(weatherKey) {
    if (!WEATHER_TARGETS[weatherKey]) return;
    this.currentWeather = weatherKey;
    this.timer = this._nextDuration();
    this.onWeatherChange?.(weatherKey, WEATHER_LABELS[weatherKey]);
  }

  _pickNextWeather(dayState) {
    const probs = { ...GAME_CONFIG.weather.probabilities };
    if (dayState.isMorning) probs.foggy += 0.14;
    else probs.foggy = 0.01;

    const entries = Object.entries(probs);
    const total = entries.reduce((acc, [, w]) => acc + w, 0);
    let r = Math.random() * total;
    for (const [key, w] of entries) {
      r -= w;
      if (r <= 0 && key !== this.currentWeather) return key;
    }
    return this.currentWeather === "sunny" ? "cloudy" : "sunny";
  }

  _spawnSplash(x, z) {
    const slot = this.splashPool.find((s) => s.life <= 0);
    if (!slot) return;
    const terrainY = getIslandHeight(x, z);
    const y = terrainY < 0.08 ? 0.12 : terrainY + 0.04;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.set(0.6, 0.6, 0.6);
    slot.mesh.visible = true;
    slot.life = slot.maxLife;
  }

  update(dt, dayState, playerPos) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.setWeather(this._pickNextWeather(dayState));
    }

    const target = WEATHER_TARGETS[this.currentWeather] || WEATHER_TARGETS.sunny;
    const rate = dt * GAME_CONFIG.weather.transitionSpeed;

    this.rainAmount = THREE.MathUtils.lerp(this.rainAmount, target.rain, rate);
    this.cloudiness = THREE.MathUtils.lerp(this.cloudiness, target.cloud, rate);
    this.fogBoost = THREE.MathUtils.lerp(this.fogBoost, target.fog, rate);
    this.windStrength = THREE.MathUtils.lerp(this.windStrength, target.wind, rate);

    // Distant lightning & thunder during storms
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.2);
    }
    if (this.currentWeather === "thunderstorm") {
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0) {
        this.thunderTimer = 9 + Math.random() * 11;
        this.lightningFlash = 1.0;
        this.onThunder?.();
      }
    }

    // Update pooled rain streaks around player
    const activeDrops = Math.floor(this.rainAmount * this.rainCount);
    const windDrift = this.windStrength * 3.4;
    for (let i = 0; i < this.rainCount; i++) {
      const p = this.rainPool[i];
      if (i >= activeDrops) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.visible = true;
      p.y -= p.speed * dt;
      p.x += windDrift * dt;
      p.mesh.rotation.z = -this.windStrength * 0.16;

      const wx = playerPos.x + p.x;
      const wz = playerPos.z + p.z;
      const ground = Math.max(0.08, getIslandHeight(wx, wz));
      if (p.y <= ground) {
        if (Math.random() < 0.22) this._spawnSplash(wx, wz);
        p.x = (Math.random() - 0.5) * 34;
        p.z = (Math.random() - 0.5) * 34;
        p.y = ground + 14 + Math.random() * 7;
      }
      p.mesh.position.set(playerPos.x + p.x, p.y, playerPos.z + p.z);
    }

    // Update pooled splash & water ripples
    for (let i = 0; i < this.splashPool.length; i++) {
      const s = this.splashPool[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        continue;
      }
      const p = 1 - s.life / s.maxLife;
      const sc = 0.6 + p * 2.1;
      s.mesh.scale.set(sc, sc, sc);
      s.mesh.material.opacity = (1 - p) * 0.55;
    }
  }

  getState() {
    return {
      weather: this.currentWeather,
      label: WEATHER_LABELS[this.currentWeather] || "Clear Sunny",
      rainAmount: this.rainAmount,
      cloudiness: this.cloudiness,
      fogBoost: this.fogBoost,
      windStrength: this.windStrength,
      lightningFlash: this.lightningFlash,
    };
  }

  serialize() {
    return {
      weather: this.currentWeather,
    };
  }
}
