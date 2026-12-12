"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/errors";
import Icon from "@/components/Icon";

export default function NotifyMeButton({
  eventId,
  isRequested,
}: {
  eventId: string;
  isRequested: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function request() {
    const { error } = await createBrowserClient().rpc("notify_me", { p_event_id: eventId });
    return error ? errorMessage(error) : null;
  }

  // Row-level security limits this delete to the caller's own request.
  async function remove() {
    const { error } = await createBrowserClient().from("notify_requests").delete().eq("event_id", eventId);
    return error ? errorMessage(error) : null;
  }

  async function onClick() {
    setPending(true);
    setError(null);
    const message = await (isRequested ? remove() : request());
    setPending(false);
    if (message) setError(message);
    else router.refresh();
  }

  return (
    <div className="space-y-2">
      {isRequested ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed py-1.5 pr-1.5 pl-3">
          <span className="flex items-center gap-2 text-sm font-medium text-accent">
            <Icon name="bell" />
            Notifying you
          </span>
          <button onClick={onClick} disabled={pending} className="btn btn-ghost btn-sm">
            Remove
          </button>
        </div>
      ) : (
        <button onClick={onClick} disabled={pending} className="btn btn-secondary w-full">
          <Icon name="bell" />
          Notify me
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}
