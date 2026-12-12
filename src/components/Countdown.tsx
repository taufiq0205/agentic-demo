"use client";

import { useEffect, useState } from "react";
import { formatCountdown, hasStarted } from "@/lib/time";
import Icon from "@/components/Icon";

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

  // Same height as the badge, so the first tick does not shift the layout.
  if (now === null) return <span className="skeleton inline-block h-5 w-28 align-middle" />;
  return (
    <span className="badge badge-accent">
      <Icon name="clock" className="size-3.5" />
      {hasStarted(startsAt, now) ? "Started" : `Starts in ${formatCountdown(startsAt, now)}`}
    </span>
  );
}
