"use client";

import dynamic from "next/dynamic";

const LostGameClient = dynamic(() => import("@/components/LostGameClient"), {
  ssr: false,
  loading: () => (
    <div className="flex h-screen w-screen items-center justify-center bg-[#DCF3F7] text-sm font-extrabold text-[#3A261E]">
      Loading LOST: Beyond the Shore...
    </div>
  ),
});

export default function LostBeyondTheShore() {
  return <LostGameClient />;
}
