"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Nav from "@/components/Nav";
import { createClient } from "@/lib/supabase/client";
import { useCouple } from "@/lib/useCouple";

const COMMON_TIMEZONES = [
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "America/Toronto",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

type Theme = "auto" | "day" | "night";

export default function SettingsPage() {
  const router = useRouter();
  const { couple, me, partner, loading } = useCouple();
  const supabase = useMemo(() => createClient(), []);

  const [name, setName] = useState("");
  const [unlockTime, setUnlockTime] = useState("21:00");
  const [timezone, setTimezone] = useState("America/Los_Angeles");
  const [theme, setTheme] = useState<Theme>("auto");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (me) setName(me.name);
    if (couple) {
      setUnlockTime(couple.unlock_time.slice(0, 5));
      setTimezone(couple.timezone);
    }
    try {
      const t = localStorage.getItem("ourdays-theme") as Theme | null;
      if (t === "day" || t === "night") setTheme(t);
    } catch {}
  }, [me, couple]);

  function applyTheme(t: Theme) {
    setTheme(t);
    try {
      if (t === "auto") localStorage.removeItem("ourdays-theme");
      else localStorage.setItem("ourdays-theme", t);
    } catch {}
    const h = new Date().getHours();
    const mode = t === "auto" ? (h >= 19 || h < 6 ? "night" : "day") : t;
    document.documentElement.setAttribute("data-theme", mode);
  }

  async function save() {
    if (!couple || !me) return;
    setBusy(true);
    await Promise.all([
      supabase.from("profiles").update({ name: name.trim() }).eq("id", me.id),
      supabase
        .from("couples")
        .update({ unlock_time: unlockTime, timezone })
        .eq("id", couple.id),
    ]);
    setBusy(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (loading || !couple) {
    return <main className="min-h-dvh flex items-center justify-center text-muted">…</main>;
  }

  const tzList = Array.from(new Set([...COMMON_TIMEZONES, couple.timezone]));

  return (
    <main className="min-h-dvh pb-24">
      <div className="mx-auto max-w-md px-5 pt-10 space-y-8">
        <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>

        {!partner && (
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="text-sm font-medium text-muted">Invite your person</h2>
            <p className="mt-2 text-3xl font-semibold tracking-[0.3em] text-sage">
              {couple.invite_code}
            </p>
            <p className="mt-2 text-xs text-muted">
              They sign up, choose &quot;I have an invite code&quot;, and enter this.
            </p>
          </section>
        )}

        <section>
          <h2 className="text-sm font-medium text-muted">Your name</h2>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-2 w-full rounded-2xl border border-line bg-surface px-4 py-3 outline-none focus:border-sage"
          />
        </section>

        <section>
          <h2 className="text-sm font-medium text-muted">Unlock time (shared)</h2>
          <input
            type="time"
            value={unlockTime}
            onChange={(e) => setUnlockTime(e.target.value)}
            className="mt-2 w-full rounded-2xl border border-line bg-surface px-4 py-3 outline-none focus:border-sage"
          />
        </section>

        <section>
          <h2 className="text-sm font-medium text-muted">Shared timezone anchor</h2>
          <p className="mt-1 text-xs text-muted">
            One clock for you both — &quot;today&quot; and the unlock follow this timezone.
          </p>
          <select
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="mt-2 w-full rounded-2xl border border-line bg-surface px-4 py-3 outline-none focus:border-sage"
          >
            {tzList.map((tz) => (
              <option key={tz} value={tz}>{tz.replace("_", " ")}</option>
            ))}
          </select>
        </section>

        <section>
          <h2 className="text-sm font-medium text-muted">Theme</h2>
          <div className="mt-2 flex gap-2">
            {(["auto", "day", "night"] as Theme[]).map((t) => (
              <button
                key={t}
                onClick={() => applyTheme(t)}
                className={`flex-1 rounded-xl border px-3 py-2.5 text-sm capitalize ${
                  theme === t ? "border-sage bg-sage/15 font-medium" : "border-line bg-surface text-muted"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </section>

        <button
          onClick={save}
          disabled={busy}
          className="w-full rounded-2xl bg-sage px-5 py-4 text-lg font-medium text-white disabled:opacity-50"
        >
          {saved ? "Saved 🤍" : busy ? "Saving…" : "Save"}
        </button>

        <button onClick={signOut} className="w-full py-2 text-sm text-muted">
          Sign out
        </button>
      </div>
      <Nav />
    </main>
  );
}
