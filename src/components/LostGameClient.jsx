"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import GameCanvas from "@/components/GameCanvas";
import TopHud from "@/components/hud/TopHud";
import BottomHotbar from "@/components/hud/BottomHotbar";
import TouchControls from "@/components/hud/TouchControls";
import GameModals from "@/components/hud/GameModals";
import { StoryIntroModal, EscapeVictoryModal } from "@/components/hud/StoryModals";
import { BUILDING_PIECES, ITEMS, STORY_QUESTS } from "@/game/data";
import { audioManager } from "@/game/systems/AudioManager";
import { clearWorldSave, loadWorldSave, saveWorldState } from "@/game/config";

const INITIAL_INVENTORY = {
  recipe_book: 1,
  berry: 2,
};

export default function LostGameClient() {
  const saved = useMemo(() => loadWorldSave(), []);

  const joystickRef = useRef({ x: 0, y: 0 });
  const sprintRef = useRef(false);
  const jumpTriggerRef = useRef(null);
  const actionTriggerRef = useRef(null);
  const interactTriggerRef = useRef(null);
  const rotateBuildTriggerRef = useRef(null);
  const weatherCycleTriggerRef = useRef(null);
  const dayNightToggleTriggerRef = useRef(null);

  const [inventory, setInventory] = useState(saved?.inventory || INITIAL_INVENTORY);
  const inventoryRef = useRef(saved?.inventory || INITIAL_INVENTORY);

  const [placedBuildings, setPlacedBuildings] = useState(saved?.buildings || []);
  const [activeTool, setActiveTool] = useState("recipe_book");
  const [buildMode, setBuildMode] = useState(null);
  const [buildRotation, setBuildRotation] = useState(0);
  const [activeModal, setActiveModal] = useState(null);
  const [showIntro, setShowIntro] = useState(!saved);
  const [escapedVictory, setEscapedVictory] = useState(false);
  const [victoryDismissed, setVictoryDismissed] = useState(false);

  const [nightsSurvived, setNightsSurvived] = useState(saved?.nightsSurvived || 0);
  const [graphicsQuality, setGraphicsQuality] = useState(saved?.graphicsQuality || "medium");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [coins, setCoins] = useState(saved?.coins || 0);
  const [level, setLevel] = useState(saved?.level || 1);
  const [vitals, setVitals] = useState(
    saved?.vitals || {
      health: 100,
      hunger: 85,
      thirst: 80,
      energy: 100,
    }
  );
  const [timeWeather, setTimeWeather] = useState(
    saved?.timeWeather || {
      minutes: 8 * 60 + 30,
      day: 1,
      phase: "Morning",
      isNight: false,
      weather: "sunny",
      weatherLabel: "Clear Sunny",
    }
  );
  const [playerPos, setPlayerPos] = useState(saved?.playerPos || { x: 8.5, z: 21.5, yaw: 0 });
  const [toast, setToast] = useState("");

  useEffect(() => {
    inventoryRef.current = inventory;
  }, [inventory]);

  useEffect(() => {
    rotateBuildTriggerRef.current = () => setBuildRotation((r) => (r + 1) % 4);
  }, []);

  // Save World Time, Weather, Buildings & Player Progress periodically
  useEffect(() => {
    const t = setInterval(() => {
      saveWorldState({
        inventory: inventoryRef.current,
        buildings: placedBuildings,
        vitals,
        timeWeather,
        playerPos,
        coins,
        level,
        nightsSurvived,
        graphicsQuality,
      });
    }, 3000);
    return () => clearInterval(t);
  }, [coins, graphicsQuality, level, nightsSurvived, placedBuildings, playerPos, timeWeather, vitals]);

  const placedCounts = useMemo(
    () => ({
      campfire: placedBuildings.filter((b) => b.type === "campfire").length,
      bed: placedBuildings.filter((b) => b.type === "bed").length,
    }),
    [placedBuildings]
  );

  const showToast = useCallback((msg) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  // Keyboard shortcuts for Hotbar & Menus
  useEffect(() => {
    const selectCraftedTool = (toolId) => {
      if ((inventoryRef.current[toolId] || 0) > 0) {
        setBuildMode(null);
        setActiveTool(toolId);
      } else {
        showToast(`Craft ${ITEMS[toolId]?.name} in your Recipe Book (C) first!`);
      }
    };

    const onKey = (e) => {
      if (e.code === "Digit1") {
        setBuildMode(null);
        setActiveTool("recipe_book");
      }
      if (e.code === "Digit2") selectCraftedTool("axe");
      if (e.code === "Digit3") selectCraftedTool("pickaxe");
      if (e.code === "Digit4") selectCraftedTool("hammer");
      if (e.code === "Digit5") selectCraftedTool("fishing_rod");
      if (e.code === "KeyI") setActiveModal((m) => (m === "inventory" ? null : "inventory"));
      if (e.code === "KeyC") setActiveModal((m) => (m === "craft" ? null : "craft"));
      if (e.code === "KeyB") setActiveModal((m) => (m === "build" ? null : "build"));
      if (e.code === "Escape") {
        setActiveModal(null);
        setBuildMode(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showToast]);

  const handleCollectResource = useCallback(
    (gains, message) => {
      setInventory((prev) => {
        const next = { ...prev };
        Object.entries(gains).forEach(([k, v]) => {
          next[k] = (next[k] || 0) + v;
        });
        inventoryRef.current = next;
        return next;
      });
      setCoins((c) => c + 5);
      if (message) showToast(message);
    },
    [showToast]
  );

  const handleUpdateVitals = useCallback(({ hungerDelta, thirstDelta, energyDelta }) => {
    setVitals((prev) => {
      const hunger = Math.max(0, Math.min(100, prev.hunger + hungerDelta));
      const thirst = Math.max(0, Math.min(100, prev.thirst + thirstDelta));
      const energy = Math.max(0, Math.min(100, prev.energy + energyDelta));
      const health =
        hunger <= 0 || thirst <= 0
          ? Math.max(5, prev.health - 1.5)
          : Math.min(100, prev.health + 0.25);
      return { health, hunger, thirst, energy };
    });
  }, []);

  const handleDamagePlayer = useCallback(
    (amount, reason) => {
      let knockedOut = false;
      setVitals((prev) => {
        const nextHp = prev.health - amount;
        if (nextHp <= 0) {
          knockedOut = true;
          return { health: 65, hunger: 55, thirst: 55, energy: 80 };
        }
        return { ...prev, health: nextHp };
      });
      if (knockedOut) {
        showToast("Exhausted in the night! You woke up barely alive—build walls & a Bed!");
      } else if (reason) {
        showToast(reason);
      }
    },
    [showToast]
  );

  const handleUseConsumable = useCallback(
    (itemId) => {
      const item = ITEMS[itemId];
      if (!item || item.type !== "consumable") return;
      if ((inventoryRef.current[itemId] || 0) <= 0) return;

      setInventory((prev) => {
        if ((prev[itemId] || 0) <= 0) return prev;
        const next = { ...prev, [itemId]: prev[itemId] - 1 };
        inventoryRef.current = next;
        return next;
      });
      setVitals((prev) => ({
        health: Math.min(100, prev.health + (item.health || 0)),
        hunger: Math.min(100, prev.hunger + (item.hunger || 0)),
        thirst: Math.min(100, prev.thirst + (item.thirst || 0)),
        energy: Math.min(100, prev.energy + 15),
      }));
      audioManager.play("chime");
      showToast(`Ate ${item.name}!`);
    },
    [showToast]
  );

  const handleCraft = useCallback(
    (recipe) => {
      const current = inventoryRef.current;
      const can = Object.entries(recipe.ingredients).every(([k, v]) => (current[k] || 0) >= v);
      if (!can) {
        showToast("Missing ingredients!");
        return;
      }

      const next = { ...current };
      Object.entries(recipe.ingredients).forEach(([k, v]) => {
        next[k] = next[k] - v;
      });
      next[recipe.result] = (next[recipe.result] || 0) + recipe.count;
      inventoryRef.current = next;
      setInventory(next);

      const craftedItem = ITEMS[recipe.result];
      if (craftedItem?.type === "tool") {
        setBuildMode(null);
        setActiveTool(recipe.result);
        setLevel((l) => l + 1);
      }
      if (recipe.result === "raft_kit") {
        setLevel((l) => l + 1);
      }
      audioManager.play("chime");
      showToast(`Crafted ${craftedItem?.name}!`);
    },
    [showToast]
  );

  const handlePlaceBuilding = useCallback(
    (pieceId, placedRecord) => {
      const piece = BUILDING_PIECES.find((p) => p.id === pieceId);
      if (!piece) return false;
      const current = inventoryRef.current;
      const can = Object.entries(piece.cost).every(([k, v]) => (current[k] || 0) >= v);
      if (!can) {
        showToast("Not enough Wood/Stone to place more!");
        setBuildMode(null);
        return false;
      }

      const next = { ...current };
      Object.entries(piece.cost).forEach(([k, v]) => {
        next[k] -= v;
      });
      inventoryRef.current = next;
      setInventory(next);

      if (placedRecord) {
        setPlacedBuildings((prev) => [...prev, placedRecord]);
      }
      setCoins((c) => c + 15);
      showToast(`Built ${piece.name}!`);
      return true;
    },
    [showToast]
  );

  const handleSleepNight = useCallback(
    (newDay) => {
      setNightsSurvived((n) => n + 1);
      setVitals((prev) => ({
        ...prev,
        health: Math.min(100, prev.health + 45),
        energy: 100,
      }));
      setTimeWeather((prev) => ({ ...prev, day: newDay, minutes: 6 * 60, phase: "Sunrise", isNight: false }));
      showToast(`Rested safely in the Rest Room! Good morning Day ${newDay}! (+45 HP, Full Energy)`);
    },
    [showToast]
  );

  const handleRestHeal = useCallback(() => {
    setVitals((prev) => ({
      ...prev,
      health: Math.min(100, prev.health + 35),
      energy: 100,
    }));
    showToast("Rested in the Rest Room! (+35 HP, Full Energy) — Return at night to skip night!");
  }, [showToast]);

  const handleEscapeVictory = useCallback(() => {
    setInventory((prev) => {
      const next = { ...prev, raft_kit: Math.max(0, (prev.raft_kit || 1) - 1) };
      inventoryRef.current = next;
      return next;
    });
    setEscapedVictory(true);
    setVictoryDismissed(false);
    setCoins((c) => c + 500);
    setLevel((l) => l + 1);
    showToast("Escape Raft launched! Sailing back to the mainland!");
  }, [showToast]);

  const currentQuest = useMemo(() => {
    if (escapedVictory) {
      return {
        title: "Escaped the Island!",
        desc: "Your handmade raft carried you safely past the waves toward home!",
        goalText: "Story Complete — Keep Exploring!",
      };
    }
    if ((inventory.pickaxe || 0) > 0 && placedCounts.bed > 0 && ((inventory.cooked_meat || 0) > 0 || nightsSurvived > 0)) {
      return STORY_QUESTS[3];
    }
    if ((inventory.axe || 0) > 0 && (inventory.pickaxe || 0) > 0) {
      return STORY_QUESTS[2];
    }
    if ((inventory.axe || 0) > 0) {
      return STORY_QUESTS[1];
    }
    return STORY_QUESTS[0];
  }, [escapedVictory, inventory.axe, inventory.cooked_meat, inventory.pickaxe, nightsSurvived, placedCounts.bed]);

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      <GameCanvas
        activeTool={activeTool}
        buildMode={buildMode}
        buildRotation={buildRotation}
        hasRaftKit={(inventory.raft_kit || 0) > 0}
        graphicsQuality={graphicsQuality}
        initialTimeWeather={saved?.timeWeather}
        initialBuildings={saved?.buildings}
        initialPlayerPos={saved?.playerPos}
        joystickRef={joystickRef}
        sprintRef={sprintRef}
        jumpTriggerRef={jumpTriggerRef}
        actionTriggerRef={actionTriggerRef}
        interactTriggerRef={interactTriggerRef}
        rotateBuildTriggerRef={rotateBuildTriggerRef}
        weatherCycleTriggerRef={weatherCycleTriggerRef}
        dayNightToggleTriggerRef={dayNightToggleTriggerRef}
        onCollectResource={handleCollectResource}
        onUpdateVitals={handleUpdateVitals}
        onUpdateTimeWeather={setTimeWeather}
        onUpdatePlayerPos={(x, z, yaw) => setPlayerPos({ x, z, yaw })}
        onDiscoverLocation={(name) => showToast(`Discovered ${name}!`)}
        onPlaceBuilding={handlePlaceBuilding}
        onSleepNight={handleSleepNight}
        onRestHeal={handleRestHeal}
        onEscapeVictory={handleEscapeVictory}
        onDamagePlayer={handleDamagePlayer}
        onToast={showToast}
      />

      <TopHud
        vitals={vitals}
        level={level}
        coins={coins}
        timeWeather={timeWeather}
        quest={currentQuest}
        playerPos={playerPos}
        soundEnabled={soundEnabled}
        graphicsQuality={graphicsQuality}
        onToggleSound={async () => {
          const on = await audioManager.toggle();
          setSoundEnabled(on);
        }}
        onCycleWeather={() => weatherCycleTriggerRef.current?.()}
        onToggleDayNight={() => dayNightToggleTriggerRef.current?.()}
        onCycleQuality={() => {
          const order = ["low", "medium", "high"];
          const next = order[(order.indexOf(graphicsQuality) + 1) % order.length];
          setGraphicsQuality(next);
          showToast(`Graphics Quality: ${next.toUpperCase()}`);
        }}
        onOpenBook={() => setActiveModal("craft")}
      />

      {toast && (
        <div className="pointer-events-none fixed left-1/2 top-24 z-40 -translate-x-1/2 rounded-full border-2 border-[#FFF8EE]/80 bg-[#2A221E]/85 px-5 py-2 text-center text-xs font-bold text-[#FFD97D] shadow-xl backdrop-blur-xs">
          {toast}
        </div>
      )}

      <TouchControls
        joystickRef={joystickRef}
        sprintRef={sprintRef}
        buildMode={buildMode}
        onRotateBuild={() => setBuildRotation((r) => (r + 1) % 4)}
        onCancelBuild={() => setBuildMode(null)}
        onJump={() => jumpTriggerRef.current?.()}
        onAction={() => actionTriggerRef.current?.()}
        onInteract={() => interactTriggerRef.current?.()}
      />

      <BottomHotbar
        inventory={inventory}
        activeTool={activeTool}
        buildMode={buildMode}
        onSelectTool={(id) => {
          setBuildMode(null);
          setActiveTool(id);
        }}
        onUseConsumable={handleUseConsumable}
        onOpenModal={(m) => setActiveModal(m)}
      />

      <GameModals
        activeModal={activeModal}
        inventory={inventory}
        hasCampfire={placedCounts.campfire > 0}
        onClose={() => setActiveModal(null)}
        onUseConsumable={handleUseConsumable}
        onCraft={handleCraft}
        onSelectBuild={(pieceId) => {
          setBuildMode(pieceId);
          showToast("Build Mode: Aim green preview, press R to rotate, Left-Click to place!");
        }}
      />

      <StoryIntroModal
        open={showIntro}
        onStart={() => {
          setShowIntro(false);
          showToast("Break saplings & pebbles by hand first, then open 📖 Recipes!");
        }}
      />

      <EscapeVictoryModal
        open={escapedVictory && !victoryDismissed}
        day={timeWeather.day}
        onKeepExploring={() => setVictoryDismissed(true)}
        onRestart={() => {
          clearWorldSave();
          window.location.reload();
        }}
      />
    </main>
  );
}
