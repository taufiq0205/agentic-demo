"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import { createBrowserClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const { error } = await createBrowserClient().auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true },
    });
    setPending(false);
    // The Auth Hook's message ("Use your student.com email") arrives here.
    if (error) setError(error.message);
    else setSent(true);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const { error } = await createBrowserClient().auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: "email",
    });
    if (error) {
      setPending(false);
      setError(error.message);
      return;
    }
    router.push("/my-events");
    router.refresh();
  }

  return (
    <div className="card mx-auto mt-4 max-w-sm p-6 sm:mt-12 sm:p-8">
      <div className="mb-6 text-center">
        <span className="mx-auto mb-4 grid size-10 place-items-center rounded-xl bg-primary text-white">
          <Icon name="calendar" className="size-5" />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-1 text-sm text-muted">
          {sent ? (
            <>
              Enter the code sent to <span className="font-medium wrap-break-word text-foreground">{email}</span>
            </>
          ) : (
            "We'll email you a 6-digit code. Use your student.com address."
          )}
        </p>
      </div>
      {sent ? (
        <form onSubmit={verify} className="space-y-4">
          <label className="block">
            <span className="label">Code</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              // The indent offsets the tracking added after the last digit, so the code sits centred.
              className="input text-center indent-[0.5em] font-mono text-2xl tracking-[0.5em]"
            />
          </label>
          <button disabled={pending} className="btn btn-primary w-full">
            {pending ? "Verifying…" : "Verify"}
          </button>
          <button
            type="button"
            onClick={() => {
              setSent(false);
              setCode("");
              setError(null);
            }}
            className="btn btn-ghost btn-sm w-full"
          >
            Use a different email
          </button>
        </form>
      ) : (
        <form onSubmit={sendCode} className="space-y-4">
          <label className="block">
            <span className="label">Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@student.com"
              required
              className="input"
            />
          </label>
          <button disabled={pending} className="btn btn-primary w-full">
            {pending ? "Sending code…" : "Send code"}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="alert alert-danger mt-4">
          <Icon name="alert" className="mt-0.5 size-4" />
          {error}
        </p>
      )}
    </div>
  );
}
