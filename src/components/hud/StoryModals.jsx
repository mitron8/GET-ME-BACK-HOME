"use client";

export function StoryIntroModal({ open, onStart }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141A21]/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border-3 border-[#F5E1B8] bg-[#FFF8EE] p-6 text-[#3A261E] shadow-2xl">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#FFE3B3] px-3 py-1 text-[11px] font-extrabold text-[#8A4A12]">
          ⛵ SCHOOL TRIP SHIPWRECK
        </div>
        <h1 className="mt-3 text-2xl font-black tracking-tight text-[#2D1D16]">
          LOST: Beyond the Shore
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[#5C4030]">
          Your school trip ferry capsized in a sudden squall. You washed ashore alone beside the
          flipped boat with nothing in your hands — only a soggy{" "}
          <span className="font-bold text-[#A24F12]">Survival Recipe Book (📖)</span> in your pocket.
        </p>

        <div className="mt-4 space-y-2 rounded-2xl border-2 border-[#E5C28E] bg-[#FFFDF9] p-3.5 text-xs font-semibold text-[#5C4030]">
          <div>1. Gather loose saplings & shore pebbles by hand → craft a <span className="font-bold">Wooden Axe</span>.</div>
          <div>2. Chop trees, craft a <span className="font-bold">Stone Breaker</span> & <span className="font-bold">Builder Hammer</span>.</div>
          <div>3. Build custom wood walls, door & a <span className="font-bold">Cozy Bed</span> before Night Pirates attack!</div>
          <div>4. Pick berries for small recovery, or hunt Rabbits & cook on a Campfire for big recovery.</div>
          <div>5. Defeat tough Night Pirates for <span className="font-bold">Sail Cloth & Boat Timber</span>, craft the <span className="font-bold">Escape Boat</span> & sail from the East Dock!</div>
        </div>

        <button
          type="button"
          onClick={onStart}
          className="mt-5 w-full rounded-2xl bg-[#6BD458] py-3 text-sm font-black text-[#193B14] shadow-lg transition hover:bg-[#59C246]"
        >
          Wake Up on the Beach →
        </button>
      </div>
    </div>
  );
}

export function EscapeVictoryModal({ open, day, onKeepExploring, onRestart }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#10222E]/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border-3 border-[#FFD97D] bg-[#FFF8EE] p-6 text-center text-[#3A261E] shadow-2xl">
        <div className="text-5xl">⛵🌅</div>
        <h2 className="mt-3 text-2xl font-black text-[#2D1D16]">You Escaped the Island!</h2>
        <p className="mt-2 text-sm leading-relaxed text-[#5C4030]">
          After surviving <span className="font-extrabold">{day} {day === 1 ? "day" : "days"}</span>{" "}
          alone in the wild, building your shelter, and braving the night shadows, your handmade raft
          is sailing back to the mainland!
        </p>
        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={onKeepExploring}
            className="flex-1 rounded-2xl border-2 border-[#E5C28E] bg-[#FFFDF9] py-2.5 text-xs font-extrabold text-[#5C4030] hover:bg-[#F7EBDC]"
          >
            Keep Exploring
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="flex-1 rounded-2xl bg-[#6BD458] py-2.5 text-xs font-black text-[#193B14] shadow hover:bg-[#59C246]"
          >
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
}
