"use client";

import { ITEMS, CRAFTING_RECIPES, BUILDING_PIECES } from "@/game/data";

export default function GameModals({
  activeModal,
  inventory,
  hasCampfire,
  onClose,
  onUseConsumable,
  onCraft,
  onSelectBuild,
}) {
  if (!activeModal) return null;

  const hasHammer = (inventory.hammer || 0) > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#181411]/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-3xl border-3 border-[#F5E1B8] bg-[#FFF8EE] p-6 text-[#3A261E] shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b-2 border-[#E5C28E] pb-3">
          <div>
            <h2 className="text-xl font-extrabold tracking-wide">
              {activeModal === "inventory"
                ? "🎒 Explorer Backpack"
                : activeModal === "craft"
                ? "📖 Survival Recipe Book & Crafting"
                : "🏠 Fortnite-Style Shelter Builder"}
            </h2>
            {activeModal === "craft" && (
              <p className="mt-0.5 text-xs font-medium text-[#7A573E]">
                Follow the book step-by-step: Saplings/Pebbles → Wooden Axe → Stone Breaker → House & Escape Raft.
              </p>
            )}
            {activeModal === "build" && (
              <p className="mt-0.5 text-xs font-medium text-[#7A573E]">
                2.5m snap grid • Press <span className="font-bold">R</span> to rotate walls/doors • Left-Click to place!
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#E85D5D] px-3 py-1 text-xs font-bold text-white hover:bg-[#D14848]"
          >
            ✕
          </button>
        </div>

        {/* INVENTORY */}
        {activeModal === "inventory" && (
          <div className="grid max-h-[60vh] grid-cols-3 gap-3 overflow-y-auto sm:grid-cols-4">
            {Object.entries(inventory)
              .filter(([, qty]) => qty > 0)
              .map(([id, qty]) => {
                const item = ITEMS[id];
                if (!item) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      if (item.type === "consumable") onUseConsumable(id);
                      else if (item.type === "book") onClose();
                    }}
                    className="flex flex-col items-center rounded-2xl border-2 border-[#E5C28E] bg-[#FFFDF9] p-3 text-center transition hover:border-[#E07A1F]"
                  >
                    <span className="text-3xl">{item.icon}</span>
                    <span className="mt-1 text-xs font-bold">{item.name}</span>
                    <span className="text-[11px] font-semibold text-[#7A573E]">x{qty}</span>
                    {item.type === "consumable" && (
                      <span className="mt-1 rounded-full bg-[#9EE078]/45 px-2 py-0.5 text-[9px] font-bold text-[#275A1D]">
                        Eat / Drink
                      </span>
                    )}
                    {item.type === "book" && (
                      <span className="mt-1 rounded-full bg-[#F5E1B8] px-2 py-0.5 text-[9px] font-bold text-[#6E4427]">
                        Guide
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        )}

        {/* RECIPE BOOK & CRAFTING */}
        {activeModal === "craft" && (
          <div className="max-h-[62vh] space-y-2.5 overflow-y-auto pr-1">
            {CRAFTING_RECIPES.map((recipe) => {
              const outItem = ITEMS[recipe.result];
              const hasIngredients = Object.entries(recipe.ingredients).every(
                ([k, v]) => (inventory[k] || 0) >= v
              );
              const fireBlocked = recipe.requiresFire && !hasCampfire;
              const canCraft = hasIngredients && !fireBlocked;

              return (
                <div
                  key={recipe.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#E5C28E] bg-[#FFFDF9] p-3"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 text-2xl">{outItem.icon}</span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold">{outItem.name}</span>
                        <span className="rounded-full bg-[#F5E1B8] px-2 py-0.5 text-[10px] font-bold text-[#6E4427]">
                          {recipe.category}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] font-semibold text-[#7A573E]">
                        {Object.entries(recipe.ingredients)
                          .map(([k, v]) => `${v} ${ITEMS[k]?.name} (${inventory[k] || 0}/${v})`)
                          .join(" • ")}
                      </div>
                      {recipe.stepHint && (
                        <div className="mt-0.5 text-[10px] text-[#9A7456]">{recipe.stepHint}</div>
                      )}
                      {fireBlocked && (
                        <div className="mt-0.5 text-[10px] font-bold text-[#D14848]">
                          Build a Campfire 🔥 in Build Menu first!
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canCraft}
                    onClick={() => onCraft(recipe)}
                    className="shrink-0 rounded-xl bg-[#6BD458] px-3.5 py-2 text-xs font-extrabold text-[#193B14] transition hover:bg-[#59C246] disabled:bg-[#E5D7C3] disabled:text-[#8E7D6B]"
                  >
                    {recipe.requiresFire ? "Cook" : "Craft"}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* FORTNITE-STYLE BUILDING */}
        {activeModal === "build" && (
          <div className="max-h-[62vh] space-y-2.5 overflow-y-auto pr-1">
            {BUILDING_PIECES.map((piece) => {
              const needsHammer = piece.id !== "campfire" && !hasHammer;
              const canAfford =
                !needsHammer &&
                Object.entries(piece.cost).every(([k, v]) => (inventory[k] || 0) >= v);

              return (
                <div
                  key={piece.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#E5C28E] bg-[#FFFDF9] p-3"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{piece.icon}</span>
                    <div>
                      <div className="text-sm font-extrabold">{piece.name}</div>
                      <div className="text-[11px] font-semibold text-[#7A573E]">
                        {Object.entries(piece.cost)
                          .map(([k, v]) => `${v} ${ITEMS[k]?.name} (${inventory[k] || 0}/${v})`)
                          .join(" • ")}
                      </div>
                      <div className="text-[10px] text-[#9A7456]">{piece.desc}</div>
                      {needsHammer && (
                        <div className="text-[10px] font-bold text-[#D14848]">
                          Craft Builder Hammer (🔨) in Recipe Book to build house pieces!
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => {
                      onSelectBuild(piece.id);
                      onClose();
                    }}
                    className="shrink-0 rounded-xl bg-[#F2B441] px-3.5 py-2 text-xs font-extrabold text-[#3A261E] transition hover:bg-[#E6A32E] disabled:bg-[#E5D7C3] disabled:text-[#8E7D6B]"
                  >
                    Place
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
