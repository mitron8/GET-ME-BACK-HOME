"use client";

function formatClock(minutes) {
  const h24 = Math.floor(minutes / 60) % 24;
  const m = Math.floor(minutes % 60);
  const ampm = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
}

const WEATHER_ICONS = {
  sunny: "☀️",
  cloudy: "☁️",
  light_rain: "🌦️",
  heavy_rain: "🌧️",
  thunderstorm: "⛈️",
  foggy: "🌫️",
  windy: "💨",
};

export default function TopHud({
  vitals,
  level,
  coins,
  timeWeather,
  quest,
  playerPos,
  soundEnabled,
  graphicsQuality,
  onToggleSound,
  onCycleWeather,
  onToggleDayNight,
  onCycleQuality,
  onOpenBook,
}) {
  const isNight = Boolean(timeWeather.isNight);
  const weatherIcon = isNight && timeWeather.weather === "sunny"
    ? "🌙"
    : WEATHER_ICONS[timeWeather.weather] || (timeWeather.phase === "Sunset" ? "🌅" : "☀️");

  // Map world [-42, 42] to minimap [0, 100]
  const mapX = Math.max(8, Math.min(92, 50 + (playerPos.x / 42) * 42));
  const mapY = Math.max(8, Math.min(92, 50 + (playerPos.z / 42) * 42));

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between p-3 md:p-4">
      {/* TOP-LEFT: Chibi Portrait + Survival Bars + Quest Card */}
      <div className="flex flex-col gap-2.5">
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border-2 border-[#FFF8EE]/80 bg-[#2C2420]/80 p-2 pr-3 shadow-lg backdrop-blur-sm">
          {/* Cute Anime Portrait */}
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-[#FFD97D] bg-[#F5E1B8] shadow">
            <svg viewBox="0 0 64 64" className="h-12 w-12">
              <circle cx="32" cy="34" r="17" fill="#FBE0C8" stroke="#3A261E" strokeWidth="2.5" />
              <path d="M14 30 Q20 12 34 14 Q48 14 50 30 Q42 22 32 24 Q22 22 14 30 Z" fill="#3A261E" />
              <circle cx="25" cy="34" r="2.8" fill="#1A1414" />
              <circle cx="39" cy="34" r="2.8" fill="#1A1414" />
              <circle cx="26" cy="33" r="1" fill="#FFFFFF" />
              <circle cx="40" cy="33" r="1" fill="#FFFFFF" />
              <ellipse cx="21" cy="38" rx="3" ry="1.5" fill="#FFA6A6" opacity="0.65" />
              <ellipse cx="43" cy="38" rx="3" ry="1.5" fill="#FFA6A6" opacity="0.65" />
              <path d="M29 41 Q32 44 35 41" fill="none" stroke="#3A261E" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <span className="absolute -bottom-1 rounded-full bg-[#3A261E] px-2 py-0.5 text-[9px] font-bold text-[#FFD97D]">
              Lv.{level}
            </span>
          </div>

          {/* 4 Survival Bars */}
          <div className="flex w-36 flex-col gap-1 md:w-44">
            {[
              { label: "❤️", val: vitals.health, color: "#E85D5D" },
              { label: "🍴", val: vitals.hunger, color: "#F2B441" },
              { label: "💧", val: vitals.thirst, color: "#45B8E8" },
              { label: "⚡", val: vitals.energy, color: "#6BD458" },
            ].map((bar, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <span className="text-[11px]">{bar.label}</span>
                <div className="relative h-3.5 flex-1 overflow-hidden rounded-full bg-[#1C1613]/85 ring-1 ring-white/25">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{ width: `${Math.round(bar.val)}%`, backgroundColor: bar.color }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-white drop-shadow">
                    {Math.round(bar.val)}/100
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Quest Tracker Card */}
        <button
          type="button"
          onClick={onOpenBook}
          className="pointer-events-auto max-w-[270px] rounded-2xl border border-[#FFF8EE]/45 bg-[#2A221E]/85 p-3 text-left text-[#FFF8EE] shadow-lg backdrop-blur-sm transition hover:border-[#FFD97D]"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F2B441] text-xs font-black text-[#2A221E]">
                !
              </span>
              <span className="text-xs font-bold tracking-wide text-[#FFD97D]">{quest.title}</span>
            </div>
            {isNight && (
              <span className="rounded-full bg-[#E85D5D] px-2 py-0.5 text-[9px] font-black text-white">
                PIRATE RAID
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] leading-snug text-[#F5E1B8]">{quest.desc}</p>
          <div className="mt-1.5 flex items-center justify-between text-[10px] font-semibold text-[#9EE078]">
            <span>{quest.goalText}</span>
            <span className="text-[#FFD97D]">📖 Guide</span>
          </div>
        </button>
      </div>

      {/* TOP-RIGHT: Time + Phase + Interactive Weather Pill + Coins + Sound + Circular Minimap */}
      <div className="flex flex-col items-end gap-2.5">
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCycleWeather}
            title="Click to preview next weather state"
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-left text-xs font-semibold text-[#FFF8EE] shadow backdrop-blur-sm transition hover:scale-105 ${
              isNight
                ? "border-[#FF6B6B]/70 bg-[#3B1822]/85"
                : "border-[#FFF8EE]/50 bg-[#2A221E]/80"
            }`}
          >
            <span className="text-sm">{weatherIcon}</span>
            <div className="leading-tight">
              <div className="text-[11px] font-bold">
                {formatClock(timeWeather.minutes)} • {timeWeather.phase || "Morning"}
              </div>
              <div className="text-[9px] text-[#F5E1B8]">
                Day {timeWeather.day} • {timeWeather.weatherLabel || "Clear Sunny"}
              </div>
            </div>
          </button>

          <div className="hidden items-center gap-1.5 rounded-full border border-[#FFF8EE]/50 bg-[#2A221E]/80 px-3 py-1.5 text-xs font-bold text-[#FFD97D] shadow sm:flex">
            <span>🪙</span>
            <span>{coins}</span>
          </div>

          <button
            type="button"
            onClick={onToggleDayNight}
            title="Switch between Day and Night"
            className={`flex h-9 items-center gap-1 rounded-full border px-3 text-[11px] font-black shadow transition hover:scale-105 ${
              isNight
                ? "border-[#FFD97D]/70 bg-[#FFD97D] text-[#2A221E]"
                : "border-[#FFF8EE]/60 bg-[#232952]/90 text-[#FFF8EE]"
            }`}
          >
            <span>{isNight ? "☀️" : "🌙"}</span>
            <span>{isNight ? "Day" : "Night"}</span>
          </button>

          <button
            type="button"
            onClick={onCycleQuality}
            title="Switch Graphics Quality (LOW / MED / HIGH)"
            className="flex h-9 items-center justify-center rounded-full border border-[#FFF8EE]/60 bg-[#2A221E]/85 px-2.5 text-[10px] font-black text-[#9EE078] shadow hover:bg-[#3E312B]"
          >
            {graphicsQuality === "high" ? "HIGH" : graphicsQuality === "low" ? "LOW" : "MED"}
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label="Toggle cozy island sound"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#FFF8EE]/60 bg-[#2A221E]/85 text-sm text-[#FFF8EE] shadow hover:bg-[#3E312B]"
          >
            {soundEnabled ? "🔊" : "🔇"}
          </button>
        </div>

        {/* Circular Minimap */}
        <div className="pointer-events-auto relative h-24 w-24 overflow-hidden rounded-full border-3 border-[#F5E1B8] bg-[#3EC5D6] shadow-xl md:h-28 md:w-28">
          <span className="absolute left-1/2 top-0.5 z-10 -translate-x-1/2 text-[9px] font-black text-[#1A1414]">
            N
          </span>
          {/* Island Silhouette */}
          <div className="absolute inset-3 rounded-[44%] bg-[#96DF6D] ring-2 ring-[#F6E2B7]" />
          {/* Rest Room (-4, -2.5) */}
          <span className="absolute left-[45%] top-[47%] h-2.5 w-2.5 rounded-sm bg-[#6BD458] ring-1 ring-[#2A221E]" title="Rest Room" />
          {/* Flipped School Boat */}
          <span className="absolute left-[62%] top-[76%] h-2 w-2 rounded-sm bg-[#FF9F43]" title="Flipped School Boat" />
          {/* Crashed Pirate Ship (NE corner x:24.5, z:-21.5) */}
          <span className="absolute left-[74%] top-[28%] h-2.5 w-2.5 rounded-sm bg-[#E85D5D] ring-1 ring-white" title="Crashed Pirate Ship" />
          {/* Coastal Crystal Cave */}
          <span className="absolute left-[22%] top-[44%] h-2 w-2 rounded-full bg-[#22B8CF] ring-1 ring-white" title="Crystal Cave" />
          {/* East Escape Dock */}
          <span className="absolute left-[79%] top-[53%] h-2.5 w-2.5 rounded-full bg-[#FFD166] ring-1 ring-[#3A261E]" title="East Escape Dock" />
          {/* Player Arrow */}
          <div
            className="absolute flex h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
            style={{
              left: `${mapX}%`,
              top: `${mapY}%`,
              transform: `translate(-50%, -50%) rotate(${playerPos.yaw}rad)`,
            }}
          >
            <div className="h-0 w-0 border-x-[5px] border-b-[10px] border-x-transparent border-b-[#FFD166] drop-shadow" />
          </div>
        </div>
      </div>
    </div>
  );
}
