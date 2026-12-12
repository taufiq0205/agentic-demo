"use client";

import Icon from "@/components/Icon";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card mx-auto max-w-md p-8 text-center">
      <div className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-subtle text-muted">
        <Icon name="alert" className="size-6" />
      </div>
      <h1 className="text-xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="mt-1 text-sm text-muted">Try again.</p>
      <button onClick={reset} className="btn btn-primary mt-6">
        Retry
      </button>
    </div>
  );
}
