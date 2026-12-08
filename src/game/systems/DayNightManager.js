import * as THREE from "three";
import { GAME_CONFIG } from "../config";

// 24-hour continuous keyframes (hours sorted 0..24)
const SKY_KEYFRAMES = [
  { hour: 0, top: 0x0e1836, horizon: 0x263563, sun: 0x7ca3ff, fogDensity: 0.0095, sunI: 0.34, hemiI: 0.54, stars: 1.0 },
  { hour: 2, top: 0x0b132b, horizon: 0x1e2b54, sun: 0x7aa2f7, fogDensity: 0.01, sunI: 0.32, hemiI: 0.52, stars: 1.0 },
  { hour: 5, top: 0x3b4d82, horizon: 0xf4b6c2, sun: 0xffc6a8, fogDensity: 0.0115, sunI: 0.55, hemiI: 0.68, stars: 0.35 },
  { hour: 6, top: 0x6cb8e6, horizon: 0xffd1b3, sun: 0xffcf96, fogDensity: 0.011, sunI: 0.95, hemiI: 0.85, stars: 0.05 },
  { hour: 8, top: 0x86d5f5, horizon: 0xffe8cc, sun: 0xfff3d8, fogDensity: 0.008, sunI: 1.4, hemiI: 1.02, stars: 0.0 },
  { hour: 12, top: 0x7bcff5, horizon: 0xdff5fc, sun: 0xfff8e6, fogDensity: 0.0068, sunI: 1.56, hemiI: 1.08, stars: 0.0 },
  { hour: 16, top: 0x8ad0f0, horizon: 0xffe2be, sun: 0xffe5b8, fogDensity: 0.0076, sunI: 1.38, hemiI: 1.0, stars: 0.0 },
  { hour: 18, top: 0x7e5494, horizon: 0xff9f7e, sun: 0xff9a52, fogDensity: 0.0092, sunI: 1.15, hemiI: 0.86, stars: 0.12 },
  { hour: 20, top: 0x303066, horizon: 0x8062a3, sun: 0xa29bfe, fogDensity: 0.0102, sunI: 0.58, hemiI: 0.66, stars: 0.72 },
  { hour: 22, top: 0x121c3d, horizon: 0x2a396b, sun: 0x89b4fa, fogDensity: 0.0098, sunI: 0.38, hemiI: 0.56, stars: 0.96 },
  { hour: 24, top: 0x0e1836, horizon: 0x263563, sun: 0x7ca3ff, fogDensity: 0.0095, sunI: 0.34, hemiI: 0.54, stars: 1.0 },
];

export class DayNightManager {
  constructor(initialState = {}) {
    this.minutes =
      typeof initialState.minutes === "number"
        ? initialState.minutes
        : GAME_CONFIG.dayNight.startMinutes;
    this.day = typeof initialState.day === "number" ? initialState.day : 1;
    this.minutesPerSecond = GAME_CONFIG.dayNight.minutesPerSecond;

    this._top = new THREE.Color();
    this._horizon = new THREE.Color();
    this._sunColor = new THREE.Color();
    this._tmpB = new THREE.Color();
    this._sunDir = new THREE.Vector3(0.4, 0.8, 0.3);
  }

  update(dt) {
    this.minutes += dt * this.minutesPerSecond;
    if (this.minutes >= 24 * 60) {
      this.minutes -= 24 * 60;
      this.day += 1;
    }
  }

  skipNightToDawn() {
    this.minutes = 6 * 60;
    this.day += 1;
  }

  toggleDayNight() {
    if (this.isNight()) {
      this.minutes = 9 * 60; // Switch to bright morning (09:00 AM)
      return false;
    } else {
      this.minutes = 21 * 60 + 30; // Switch to Pirate Raid Night (09:30 PM)
      return true;
    }
  }

  getHour() {
    return this.minutes / 60;
  }

  isNight() {
    const h = this.getHour();
    return h < 5.5 || h >= 20.0;
  }

  isMorning() {
    const h = this.getHour();
    return h >= 5.5 && h < 11.5;
  }

  getPhaseLabel() {
    const h = this.getHour();
    if (h >= 5 && h < 6) return "Dawn";
    if (h >= 6 && h < 8) return "Sunrise";
    if (h >= 8 && h < 12) return "Morning";
    if (h >= 12 && h < 16) return "Afternoon";
    if (h >= 16 && h < 18) return "Warm Afternoon";
    if (h >= 18 && h < 19.75) return "Sunset";
    if (h >= 19.75 && h < 21.25) return "Twilight";
    return "Night";
  }

  getInterpolatedState() {
    const h = this.getHour();
    let k0 = SKY_KEYFRAMES[0];
    let k1 = SKY_KEYFRAMES[SKY_KEYFRAMES.length - 1];
    for (let i = 0; i < SKY_KEYFRAMES.length - 1; i++) {
      if (h >= SKY_KEYFRAMES[i].hour && h <= SKY_KEYFRAMES[i + 1].hour) {
        k0 = SKY_KEYFRAMES[i];
        k1 = SKY_KEYFRAMES[i + 1];
        break;
      }
    }
    const span = Math.max(0.001, k1.hour - k0.hour);
    const t = THREE.MathUtils.smoothstep((h - k0.hour) / span, 0, 1);

    this._top.setHex(k0.top).lerp(this._tmpB.setHex(k1.top), t);
    this._horizon.setHex(k0.horizon).lerp(this._tmpB.setHex(k1.horizon), t);
    this._sunColor.setHex(k0.sun).lerp(this._tmpB.setHex(k1.sun), t);

    // Sun moves smoothly East (+x) at 6 AM -> Zenith at 12 PM -> West (-x) at 6 PM; Moon mirrors at night
    const sunAngle = ((h - 6) / 24) * Math.PI * 2;
    const isDayArc = Math.sin(sunAngle) >= -0.08;
    const arcAngle = isDayArc ? sunAngle : sunAngle + Math.PI;
    const elev = Math.max(0.22, Math.sin(arcAngle));
    const horiz = Math.cos(arcAngle);
    this._sunDir.set(horiz * 0.95, elev, 0.42).normalize();

    return {
      hour: h,
      day: this.day,
      minutes: this.minutes,
      phase: this.getPhaseLabel(),
      isNight: this.isNight(),
      isMorning: this.isMorning(),
      topColor: this._top,
      horizonColor: this._horizon,
      sunColor: this._sunColor,
      sunDir: this._sunDir,
      fogDensity: THREE.MathUtils.lerp(k0.fogDensity, k1.fogDensity, t),
      sunIntensity: THREE.MathUtils.lerp(k0.sunI, k1.sunI, t),
      hemiIntensity: THREE.MathUtils.lerp(k0.hemiI, k1.hemiI, t),
      starVisibility: THREE.MathUtils.lerp(k0.stars, k1.stars, t),
    };
  }

  serialize() {
    return {
      minutes: Math.round(this.minutes * 10) / 10,
      day: this.day,
    };
  }
}
