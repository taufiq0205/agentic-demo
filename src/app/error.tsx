"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p>Try again.</p>
      <button onClick={reset} className="rounded border px-3 py-1">
        Retry
      </button>
    </div>
  );
}
