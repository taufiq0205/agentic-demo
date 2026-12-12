"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";
import { createBrowserClient } from "@/lib/supabase/client";
import { formatKl } from "@/lib/time";

type Notification = {
  id: string;
  event_id: string;
  message: string;
  read_at: string | null;
  created_at: string;
};

export default function NotificationBell() {
  const [supabase] = useState(() => createBrowserClient());
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<Notification[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const [count, list] = await Promise.all([
      supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
      supabase
        .from("notifications")
        .select("id, event_id, message, read_at, created_at")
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
    panelRef.current?.hidePopover();
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .is("read_at", null);
    load();
  }

  return (
    <>
      <button
        popoverTarget="notifications"
        aria-label={`Notifications, ${unread} unread`}
        className="btn btn-ghost relative size-10 px-0"
      >
        <Icon name="bell" className="size-5" />
        {unread > 0 && (
          // rose-600, not 500: white 10px text needs 4.5:1 contrast in both themes.
          <span className="absolute top-1 right-1 h-4 min-w-4 rounded-full bg-rose-600 px-1 text-[10px] leading-4 font-semibold text-white tabular-nums ring-2 ring-surface">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {/* Top-layer popover: fixed to the viewport, so the right offset lines up with the max-w-5xl header. */}
      <div
        id="notifications"
        popover="auto"
        ref={panelRef}
        className="card fixed inset-auto top-16 right-[max(1rem,calc(50vw-31rem))] m-0 w-[min(22rem,calc(100vw-2rem))] overflow-hidden p-0 text-foreground shadow-lg"
      >
        <div className="flex items-baseline justify-between gap-2 border-b px-4 py-3">
          <h2 className="text-sm font-semibold">Notifications</h2>
          <span className="text-xs text-muted">{unread} unread</span>
        </div>
        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-sm text-muted">
            <Icon name="bell" className="size-6" />
            No notifications yet
          </div>
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto">
            {items.map((n) => (
              <li key={n.id}>
                <Link
                  href={`/events/${n.event_id}`}
                  onClick={() => markRead(n.id)}
                  className="flex gap-3 px-4 py-3 text-sm transition-colors hover:bg-subtle"
                >
                  <span
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-primary"}`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className={`block wrap-break-word ${n.read_at ? "text-muted" : "font-medium"}`}>
                      {n.message}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">{formatKl(n.created_at)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
