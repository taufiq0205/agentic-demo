"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/errors";

export default function RegisterButton({
  eventId,
  isRegistered,
}: {
  eventId: string;
  isRegistered: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    setPending(true);
    setError(null);
    const { error } = await createBrowserClient().rpc(
      isRegistered ? "cancel_registration" : "register_for_event",
      { p_event_id: eventId },
    );
    setPending(false);
    if (error) setError(errorMessage(error));
    else router.refresh();
  }

  const label = isRegistered ? "Cancel registration" : "Register";
  return (
    <div className="space-y-2">
      <button
        onClick={onClick}
        disabled={pending}
        className={`btn w-full ${isRegistered ? "btn-secondary" : "btn-primary"}`}
      >
        {pending ? (isRegistered ? "Cancelling…" : "Registering…") : label}
      </button>
      {error && (
        <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}
