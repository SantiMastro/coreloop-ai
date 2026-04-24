"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getApiKey } from "@/lib/storage";
import ToolsScreen from "@/components/ToolsScreen";

export default function ToolsPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getApiKey()) {
      router.push("/");
    } else {
      setReady(true);
    }
  }, [router]);

  if (!ready) return null;
  return <ToolsScreen />;
}
