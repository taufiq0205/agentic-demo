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

  return (
    <div>
      <button
        onClick={onClick}
        disabled={pending}
        className="rounded border px-3 py-1 disabled:opacity-50"
      >
        {isRegistered ? "Cancel registration" : "Register"}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
