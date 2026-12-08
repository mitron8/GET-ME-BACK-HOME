export const GAME_CONFIG = {
  dayNight: {
    minutesPerSecond: 3.6, // ~400 seconds per full 24h cycle
    startMinutes: 8 * 60 + 30,
  },
  weather: {
    minDurationSec: 45,
    maxDurationSec: 85,
    transitionSpeed: 0.32,
    probabilities: {
      sunny: 0.34,
      cloudy: 0.18,
      light_rain: 0.16,
      heavy_rain: 0.1,
      thunderstorm: 0.08,
      windy: 0.1,
      foggy: 0.04,
    },
  },
  wind: {
    baseStrength: 0.45,
    gustFrequency: 0.42,
  },
  lighting: {
    daySunIntensity: 1.52,
    sunsetSunIntensity: 1.18,
    nightMoonIntensity: 0.44,
    nightHemiIntensity: 0.56,
    dayHemiIntensity: 1.05,
    shadowRadius: 34,
  },
  physics: {
    gravity: 22.0,
    jumpVelocity: 8.8,
    walkSpeed: 5.4,
    sprintSpeed: 8.6,
    accelRate: 0.24,
    decelRate: 0.22,
    dropGravity: 18.5,
    dropBounce: 0.42,
    pickupMagnetRadius: 2.35,
  },
  camera: {
    fov: 38,
    minZoom: 10,
    maxZoom: 24,
    defaultZoom: 14.5,
    followLerp: 0.12,
  },
  graphicsPresets: {
    low: {
      label: "LOW",
      maxPixelRatio: 1.0,
      shadowMapSize: 1024,
      composerEnabled: false,
      gtaoEnabled: false,
      bloomEnabled: false,
      smaaEnabled: false,
    },
    medium: {
      label: "MED",
      maxPixelRatio: 1.5,
      shadowMapSize: 2048,
      composerEnabled: true,
      gtaoEnabled: true,
      bloomEnabled: true,
      smaaEnabled: false,
    },
    high: {
      label: "HIGH",
      maxPixelRatio: 2.0,
      shadowMapSize: 2048,
      composerEnabled: true,
      gtaoEnabled: true,
      bloomEnabled: true,
      smaaEnabled: true,
    },
  },
};

export const WORLD_SAVE_KEY = "lost_beyond_the_shore_save_v2";

export function loadWorldSave() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(WORLD_SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveWorldState(payload) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(WORLD_SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearWorldSave() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(WORLD_SAVE_KEY);
  } catch {
    // Ignore storage errors cleanly
  }
}
