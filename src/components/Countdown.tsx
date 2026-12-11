"use client";

import { useEffect, useState } from "react";
import { formatCountdown } from "@/lib/time";

// Display only. The database functions enforce the start cutoff.
export default function Countdown({ startsAt }: { startsAt: string }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  return <span>{now === null ? "" : formatCountdown(startsAt, now)}</span>;
}
