"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Mode = "choose" | "create" | "join";

export default function OnboardingPage() {
  const router = useRouter();
  const supabase = createClient();

  const [name, setName] = useState("");
  const [mode, setMode] = useState<Mode>("choose");
  const [code, setCode] = useState("");
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // If already in a couple (e.g. partner joined), go to the app.
  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return router.replace("/login");
      const { data: profile } = await supabase
        .from("profiles")
        .select("name")
        .eq("id", user.id)
        .maybeSingle();
      if (profile?.name) setName(profile.name);
      const { data: couple } = await supabase
        .from("couples")
        .select("id, invite_code, user_2")
        .or(`user_1.eq.${user.id},user_2.eq.${user.id}`)
        .maybeSingle();
      if (couple?.user_2) router.replace("/today");
      else if (couple) {
        setMode("create");
        setInviteCode(couple.invite_code);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveName(): Promise<string | null> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    await supabase.from("profiles").update({ name: name.trim() }).eq("id", user.id);
    return user.id;
  }

  async function createCouple() {
    if (!name.trim()) return setError("Tell us your name first");
    setBusy(true);
    setError(null);
    const uid = await saveName();
    if (!uid) return;
    const { data, error } = await supabase
      .from("couples")
      .insert({ user_1: uid })
      .select("invite_code")
      .single();
    setBusy(false);
    if (error) setError(error.message);
    else {
      setInviteCode(data.invite_code);
      setMode("create");
    }
  }

  async function joinCouple() {
    if (!name.trim()) return setError("Tell us your name first");
    if (!code.trim()) return setError("Enter the invite code");
    setBusy(true);
    setError(null);
    await saveName();
    const { error } = await supabase.rpc("join_couple", { code: code.trim() });
    setBusy(false);
    if (error) setError(error.message);
    else router.replace("/today");
  }

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm animate-rise-in">
        <h1 className="text-3xl font-semibold tracking-tight text-center">Almost there</h1>

        <label className="mt-8 block text-sm text-muted">Your first name</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Karan"
          className="mt-2 w-full rounded-2xl border border-line bg-surface px-5 py-4 text-lg outline-none focus:border-sage"
        />

        {mode === "choose" && (
          <div className="mt-8 space-y-3">
            <button
              onClick={createCouple}
              disabled={busy}
              className="w-full rounded-2xl bg-sage px-5 py-4 text-lg font-medium text-white disabled:opacity-50"
            >
              Start our capsule
            </button>
            <button
              onClick={() => setMode("join")}
              className="w-full rounded-2xl border border-line bg-surface px-5 py-4 text-lg"
            >
              I have an invite code
            </button>
          </div>
        )}

        {mode === "create" && inviteCode && (
          <div className="mt-8 rounded-2xl bg-surface border border-line p-6 text-center animate-fade-in">
            <p className="text-sm text-muted">Share this code with your person:</p>
            <p className="mt-3 text-4xl font-semibold tracking-[0.3em] text-sage">
              {inviteCode}
            </p>
            <p className="mt-4 text-sm text-muted">
              Once they join, your first capsule day begins. You can head in now —
            </p>
            <button
              onClick={() => router.replace("/today")}
              className="mt-4 w-full rounded-2xl bg-sage px-5 py-3 font-medium text-white"
            >
              Go to today
            </button>
          </div>
        )}

        {mode === "join" && (
          <div className="mt-8 space-y-3 animate-fade-in">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Invite code"
              className="w-full rounded-2xl border border-line bg-surface px-5 py-4 text-lg tracking-widest outline-none focus:border-sage"
            />
            <button
              onClick={joinCouple}
              disabled={busy}
              className="w-full rounded-2xl bg-sage px-5 py-4 text-lg font-medium text-white disabled:opacity-50"
            >
              {busy ? "Joining…" : "Join"}
            </button>
            <button onClick={() => setMode("choose")} className="w-full py-2 text-sm text-muted">
              Back
            </button>
          </div>
        )}

        {error && <p className="mt-4 text-sm text-terra text-center">{error}</p>}
      </div>
    </main>
  );
}
