"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/errors";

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
    <div>
      {isRequested && <span className="mr-2 text-sm">Notifying you</span>}
      <button
        onClick={onClick}
        disabled={pending}
        className="rounded border px-3 py-1 disabled:opacity-50"
      >
        {isRequested ? "Remove" : "Notify me"}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
