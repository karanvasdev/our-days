"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm animate-rise-in">
        <h1 className="text-4xl font-semibold tracking-tight text-center">Our Days</h1>
        <p className="mt-3 text-center text-muted">
          A private daily time capsule, for the two of us.
        </p>

        {sent ? (
          <div className="mt-10 rounded-2xl bg-surface border border-line p-6 text-center animate-fade-in">
            <p className="text-lg">Check your email 💌</p>
            <p className="mt-2 text-sm text-muted">
              We sent a sign-in link to <span className="text-ink">{email}</span>.
            </p>
          </div>
        ) : (
          <form onSubmit={sendLink} className="mt-10 space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@email.com"
              className="w-full rounded-2xl border border-line bg-surface px-5 py-4 text-lg outline-none focus:border-sage"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-2xl bg-sage px-5 py-4 text-lg font-medium text-white transition-opacity disabled:opacity-50"
            >
              {busy ? "Sending…" : "Send me a sign-in link"}
            </button>
            {error && <p className="text-sm text-terra text-center">{error}</p>}
          </form>
        )}
      </div>
    </main>
  );
}
