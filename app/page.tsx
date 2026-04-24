"use client";

import { useState, useEffect } from "react";
import { getApiKey } from "@/lib/storage";
import Onboarding from "@/components/Onboarding";
import ChatScreen from "@/components/ChatScreen";

export default function Home() {
  const [hasKey, setHasKey] = useState<boolean | null>(null);

  useEffect(() => {
    setHasKey(!!getApiKey());
  }, []);

  // Avoid flash of wrong screen during hydration
  if (hasKey === null) {
    return (
      <div className="h-full bg-zinc-950 flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-violet-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!hasKey) {
    return <Onboarding onComplete={() => setHasKey(true)} />;
  }

  return (
    <div className="h-full">
      <ChatScreen onApiKeyCleared={() => setHasKey(false)} />
    </div>
  );
}
