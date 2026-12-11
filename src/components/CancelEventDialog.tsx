"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/errors";

export default function CancelEventDialog({
  eventId,
  title,
  registeredCount,
}: {
  eventId: string;
  title: string;
  registeredCount: number;
}) {
  const router = useRouter();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [reason, setReason] = useState("");
  const [typedTitle, setTypedTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const reasonOk = reason.trim().length >= 1 && reason.trim().length <= 500;
  const titleOk = typedTitle.trim().toLowerCase() === title.trim().toLowerCase();

  function close() {
    setStep(0);
    setReason("");
    setTypedTitle("");
    setError(null);
  }

  async function confirm() {
    setPending(true);
    setError(null);
    const { error } = await createBrowserClient().rpc("cancel_event", {
      p_event_id: eventId,
      p_reason: reason.trim(),
    });
    setPending(false);
    if (error) {
      setError(errorMessage(error));
      return;
    }
    close();
    router.refresh();
  }

  if (step === 0) {
    return (
      <button onClick={() => setStep(1)} className="rounded border border-red-600 px-3 py-1 text-red-600">
        Cancel event
      </button>
    );
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Cancel event" className="fixed inset-0 z-20 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md space-y-3 rounded bg-background p-4">
        {step === 1 ? (
          <>
            <h2 className="text-lg font-semibold">Cancel this event?</h2>
            <p>The event stays visible as cancelled. This cannot be undone.</p>
            <div className="flex gap-2">
              <button onClick={() => setStep(2)} className="rounded bg-red-600 px-3 py-1 text-white">
                Continue
              </button>
              <button onClick={close} className="rounded border px-3 py-1">
                Keep event
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="text-lg font-semibold">Confirm cancellation</h2>
            <p>{registeredCount} registered students will be notified</p>
            <label className="block">
              <span className="text-sm">Reason (up to 500 characters)</span>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} className="mt-1 w-full rounded border p-2" />
            </label>
            <label className="block">
              <span className="text-sm">Type the event title to confirm: {title}</span>
              <input value={typedTitle} onChange={(e) => setTypedTitle(e.target.value)} className="mt-1 w-full rounded border p-2" />
            </label>
            {error && (
              <p role="alert" className="text-red-600">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <button onClick={confirm} disabled={!reasonOk || !titleOk || pending} className="rounded bg-red-600 px-3 py-1 text-white disabled:opacity-50">
                Cancel event
              </button>
              <button onClick={close} className="rounded border px-3 py-1">
                Keep event
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
