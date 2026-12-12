"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/errors";
import Icon from "@/components/Icon";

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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [reason, setReason] = useState("");
  const [typedTitle, setTypedTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const reasonOk = reason.trim().length >= 1 && reason.trim().length <= 500;
  const titleOk = typedTitle.trim().toLowerCase() === title.trim().toLowerCase();

  // Layout effect, so the dialog never paints empty between closing and unmounting its content.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (step !== 0 && !dialog.open) dialog.showModal();
    if (step === 0 && dialog.open) dialog.close();
  }, [step]);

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

  const footer = "flex justify-end gap-2 border-t bg-background px-5 py-4 sm:px-6";
  return (
    <>
      <button
        onClick={() => setStep(1)}
        className="btn btn-secondary border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10"
      >
        Cancel event
      </button>
      {/* onClose also runs on Escape, so every way out resets the steps. */}
      <dialog
        ref={dialogRef}
        onClose={close}
        aria-label="Cancel event"
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border bg-surface p-0 text-foreground shadow-xl backdrop:bg-black/50 backdrop:backdrop-blur-sm"
      >
        {step === 1 && (
          <>
            <div className="space-y-2 p-5 sm:p-6">
              <h2 className="text-lg font-semibold">Cancel this event?</h2>
              <p className="text-sm text-muted">The event stays visible as cancelled. This cannot be undone.</p>
            </div>
            <div className={footer}>
              <button onClick={close} autoFocus className="btn btn-secondary">
                Keep event
              </button>
              <button onClick={() => setStep(2)} className="btn btn-danger">
                Continue
              </button>
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <div className="space-y-4 p-5 sm:p-6">
              <h2 className="text-lg font-semibold">Confirm cancellation</h2>
              <p className="alert alert-warning">
                <Icon name="alert" className="mt-0.5 size-4" />
                {registeredCount} registered students will be notified
              </p>
              <div>
                <label htmlFor={`${id}-reason`} className="label">
                  Reason
                </label>
                <textarea
                  id={`${id}-reason`}
                  aria-describedby={`${id}-reason-hint`}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={500}
                  rows={3}
                  autoFocus
                  className="input"
                />
                <p id={`${id}-reason-hint`} className="hint text-right tabular-nums">
                  {reason.length}/500
                </p>
              </div>
              <div>
                <label htmlFor={`${id}-title`} className="label font-normal wrap-break-word">
                  Type the event title to confirm: <span className="font-medium">{title}</span>
                </label>
                <input
                  id={`${id}-title`}
                  value={typedTitle}
                  onChange={(e) => setTypedTitle(e.target.value)}
                  className="input"
                />
              </div>
              {error && (
                <p role="alert" className="alert alert-danger">
                  <Icon name="alert" className="mt-0.5 size-4" />
                  {error}
                </p>
              )}
            </div>
            <div className={footer}>
              <button onClick={close} className="btn btn-secondary">
                Keep event
              </button>
              <button onClick={confirm} disabled={!reasonOk || !titleOk || pending} className="btn btn-danger">
                {pending ? "Cancelling…" : "Cancel event"}
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
