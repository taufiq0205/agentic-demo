"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createBrowserClient } from "@/lib/supabase/client";

type Notification = {
  id: string;
  event_id: string;
  message: string;
  read_at: string | null;
};

export default function NotificationBell() {
  const [supabase] = useState(() => createBrowserClient());
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    const [count, list] = await Promise.all([
      supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
      supabase
        .from("notifications")
        .select("id, event_id, message, read_at")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);
    if (count.count !== null) setUnread(count.count);
    if (list.data) setItems(list.data);
  }, [supabase]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);

  async function markRead(id: string) {
    setOpen(false);
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .is("read_at", null);
    load();
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications, ${unread} unread`}
        aria-expanded={open}
        className="relative rounded border px-3 py-1"
      >
        <span aria-hidden>🔔</span>
        {unread > 0 && (
          <span className="ml-1 rounded-full bg-red-600 px-1.5 text-xs text-white">{unread}</span>
        )}
      </button>
      {open && (
        <ul className="absolute right-0 z-10 mt-2 max-h-96 w-72 overflow-y-auto rounded border bg-background shadow">
          {items.length === 0 && <li className="p-3 text-sm">No notifications</li>}
          {items.map((n) => (
            <li key={n.id} className="border-b last:border-b-0">
              <Link
                href={`/events/${n.event_id}`}
                onClick={() => markRead(n.id)}
                className={`block p-3 text-sm ${n.read_at ? "opacity-60" : "font-medium"}`}
              >
                {n.message}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
