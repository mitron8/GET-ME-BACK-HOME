"use client";

import { useRef, useState } from "react";

export default function TouchControls({
  joystickRef,
  sprintRef,
  onJump,
  onAction,
  onInteract,
  buildMode,
  onRotateBuild,
  onCancelBuild,
}) {
  const padRef = useRef(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const draggingRef = useRef(false);

  const updateStick = (clientX, clientY) => {
    if (!padRef.current) return;
    const rect = padRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    if (joystickRef) joystickRef.current = { x: dx / maxR, y: dy / maxR };
  };

  const resetStick = () => {
    draggingRef.current = false;
    setKnob({ x: 0, y: 0 });
    if (joystickRef) joystickRef.current = { x: 0, y: 0 };
  };

  return (
    <>
      {/* Virtual Joystick — Mobile/Tablet only so Desktop stays crisp */}
      <div
        ref={padRef}
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={resetStick}
        onPointerCancel={resetStick}
        className="fixed bottom-20 left-4 z-30 flex h-24 w-24 touch-none items-center justify-center rounded-full border-2 border-white/60 bg-[#2A221E]/45 backdrop-blur-xs md:hidden"
      >
        <div
          className="h-10 w-10 rounded-full border-2 border-white/85 bg-[#FFF8EE]/85 shadow-md"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {/* Build Mode Banner + Rotate (All viewports) */}
      {buildMode && (
        <div className="fixed bottom-20 left-1/2 z-35 flex -translate-x-1/2 items-center gap-2">
          <button
            type="button"
            onClick={onRotateBuild}
            className="rounded-full border-2 border-white/90 bg-[#3A261E] px-4 py-1.5 text-xs font-bold text-[#FFD97D] shadow-lg hover:bg-[#4F352A]"
          >
            ↻ Rotate (R)
          </button>
          <button
            type="button"
            onClick={onCancelBuild}
            className="rounded-full border-2 border-white/90 bg-[#E85D5D] px-4 py-1.5 text-xs font-bold text-white shadow-lg hover:bg-[#D14848]"
          >
            ✕ Cancel ({buildMode})
          </button>
        </div>
      )}

      {/* Touch Action Buttons (Mobile/Tablet) */}
      <div className="fixed bottom-20 right-4 z-30 flex items-end gap-2.5 md:hidden">
        <button
          type="button"
          onClick={onInteract}
          aria-label="Interact"
          className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/75 bg-[#2A221E]/80 text-lg text-white shadow-lg active:scale-95"
        >
          ✋
        </button>
        <button
          type="button"
          onClick={onJump}
          aria-label="Jump"
          className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/75 bg-[#45B8E8]/85 text-sm font-black text-white shadow-lg active:scale-95"
        >
          ⬆️
        </button>
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onPointerDown={() => { if (sprintRef) sprintRef.current = true; }}
            onPointerUp={() => { if (sprintRef) sprintRef.current = false; }}
            onPointerLeave={() => { if (sprintRef) sprintRef.current = false; }}
            aria-label="Sprint"
            className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/75 bg-[#2A221E]/80 text-base text-white shadow active:scale-95"
          >
            🏃
          </button>
          <button
            type="button"
            onClick={onAction}
            aria-label="Use Tool"
            className="flex h-14 w-14 items-center justify-center rounded-full border-3 border-[#FFF8EE] bg-[#F2B441] text-2xl text-[#2A221E] shadow-xl active:scale-95"
          >
            {buildMode ? "🔨" : "⚔️"}
          </button>
        </div>
      </div>

      {/* Desktop Controls Helper Pill */}
      <div className="pointer-events-none fixed bottom-4 left-4 z-25 hidden rounded-2xl border border-[#FFF8EE]/45 bg-[#2A221E]/75 px-3.5 py-2 text-[10px] font-semibold text-[#F5E1B8] shadow backdrop-blur-xs lg:block">
        <div>WASD: Move • Shift: Sprint • Space: Jump • R: Rotate Build</div>
        <div>Left-Click: Gather/Hunt/Build • E: Sleep/Dock • Right-Drag: Orbit</div>
      </div>
    </>
  );
}
