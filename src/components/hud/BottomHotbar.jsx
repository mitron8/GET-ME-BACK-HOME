"use client";

import { ITEMS } from "@/game/data";

const HOTBAR_SLOTS = [
  { key: "1", id: "recipe_book" },
  { key: "2", id: "axe" },
  { key: "3", id: "pickaxe" },
  { key: "4", id: "hammer" },
  { key: "5", id: "fishing_rod" },
  { key: "6", id: "wood" },
  { key: "7", id: "stone" },
  { key: "8", id: "berry" },
  { key: "9", id: "cooked_meat" },
];

export default function BottomHotbar({
  inventory,
  activeTool,
  buildMode,
  onSelectTool,
  onUseConsumable,
  onOpenModal,
}) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-30 flex items-center justify-center px-2">
      <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-3xl border-2 border-[#FFF8EE]/85 bg-[#2A221E]/85 p-2 shadow-2xl backdrop-blur-md">
        {HOTBAR_SLOTS.map((slot) => {
          const item = ITEMS[slot.id];
          if (!item) return null;
          const count = inventory[slot.id] || 0;
          const isLocked = count <= 0;
          const isBook = item.type === "book";
          const isSelected =
            !buildMode &&
            ((item.type === "tool" && activeTool === slot.id && !isLocked) ||
              (isBook && activeTool === "recipe_book"));

          return (
            <button
              key={slot.id}
              type="button"
              title={`${item.name}${isLocked ? " (Craft via Recipe Book!)" : `: ${item.desc}`}`}
              onClick={() => {
                if (isBook) {
                  onSelectTool("recipe_book");
                  onOpenModal("craft");
                } else if (item.type === "tool") {
                  if (!isLocked) {
                    onSelectTool(slot.id);
                  } else {
                    onOpenModal("craft");
                  }
                } else if (item.type === "consumable" && !isLocked) {
                  onUseConsumable(slot.id);
                } else if (item.type === "resource") {
                  onOpenModal("craft");
                }
              }}
              className={`relative flex h-12 w-12 items-center justify-center rounded-2xl border-2 transition-transform hover:scale-105 md:h-13 md:w-13 ${
                isSelected
                  ? "border-[#FFD97D] bg-[#E07A1F]/45 ring-2 ring-[#FFD97D]/70"
                  : isLocked
                  ? "border-[#F5E1B8]/15 bg-[#1B1512]/70 opacity-45"
                  : "border-[#F5E1B8]/40 bg-[#4A382C]/80"
              }`}
            >
              <span className="text-xl md:text-2xl">{item.icon}</span>
              <span className="absolute top-0.5 left-1.5 text-[9px] font-bold text-[#F5E1B8]">
                {slot.key}
              </span>
              {isBook ? (
                <span className="absolute right-1 bottom-0.5 rounded bg-[#E07A1F] px-1 text-[8px] font-extrabold text-white">
                  Book
                </span>
              ) : isLocked ? (
                <span className="absolute right-1 bottom-0.5 text-[9px]">🔒</span>
              ) : (
                <span className="absolute right-1 bottom-0.5 rounded bg-[#1B1512]/80 px-1 text-[9px] font-bold text-[#FFD97D]">
                  {count}
                </span>
              )}
            </button>
          );
        })}

        <div className="mx-0.5 h-8 w-px bg-[#F5E1B8]/25" />

        {/* Backpack, Recipe Book/Craft, and Fortnite Build Menu */}
        <button
          type="button"
          onClick={() => onOpenModal("inventory")}
          className="flex h-12 flex-col items-center justify-center rounded-2xl border-2 border-[#F5E1B8]/50 bg-[#D89444] px-2.5 text-[#2A221E] shadow transition hover:scale-105 md:h-13"
          title="Backpack (I)"
        >
          <span className="text-lg leading-none">🎒</span>
          <span className="mt-0.5 text-[9px] font-extrabold">Bag</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenModal("craft")}
          className="flex h-12 flex-col items-center justify-center rounded-2xl border-2 border-[#F5E1B8]/50 bg-[#6BD458] px-2.5 text-[#193B14] shadow transition hover:scale-105 md:h-13"
          title="Recipe Book & Crafting (C)"
        >
          <span className="text-lg leading-none">📖</span>
          <span className="mt-0.5 text-[9px] font-extrabold">Recipes</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenModal("build")}
          className={`flex h-12 flex-col items-center justify-center rounded-2xl border-2 px-2.5 shadow transition hover:scale-105 md:h-13 ${
            buildMode
              ? "border-[#FFD97D] bg-[#E07A1F] text-white"
              : (inventory.hammer || 0) > 0
              ? "border-[#F5E1B8]/50 bg-[#5CB8FF] text-[#102E4A]"
              : "border-[#F5E1B8]/25 bg-[#3D312B] text-[#CBB59D]"
          }`}
          title="Build Shelter (B)"
        >
          <span className="text-lg leading-none">🏠</span>
          <span className="mt-0.5 text-[9px] font-extrabold">Build</span>
        </button>
      </div>
    </div>
  );
}
