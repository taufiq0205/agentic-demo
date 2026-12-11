"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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
    <div className="mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      {sent ? (
        <form onSubmit={verify} className="space-y-3">
          <label className="block">
            <span className="text-sm">Code sent to {email}</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              className="mt-1 w-full rounded border p-2"
            />
          </label>
          <button disabled={pending} className="w-full rounded bg-foreground p-2 text-background disabled:opacity-50">
            Verify
          </button>
          <button
            type="button"
            onClick={() => {
              setSent(false);
              setCode("");
              setError(null);
            }}
            className="text-sm underline"
          >
            Use a different email
          </button>
        </form>
      ) : (
        <form onSubmit={sendCode} className="space-y-3">
          <label className="block">
            <span className="text-sm">Email (student.com)</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              className="mt-1 w-full rounded border p-2"
            />
          </label>
          <button disabled={pending} className="w-full rounded bg-foreground p-2 text-background disabled:opacity-50">
            Send code
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
