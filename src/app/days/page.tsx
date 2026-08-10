"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Nav from "@/components/Nav";
import { createClient } from "@/lib/supabase/client";
import { useCouple } from "@/lib/useCouple";
import { todayInTz } from "@/lib/dates";
import type { Capsule } from "@/lib/types";

// The archive is a photo album, not an attendance record:
// no "missed" labels, no streaks, no counts. Empty days stay quiet.

export default function DaysPage() {
  const { userId, couple, loading } = useCouple();
  const supabase = useMemo(() => createClient(), []);

  const today = couple ? todayInTz(couple.timezone) : null;
  const [ym, setYm] = useState<string | null>(null); // "YYYY-MM"
  const [capsules, setCapsules] = useState<Capsule[]>([]);

  useEffect(() => {
    if (today && !ym) setYm(today.slice(0, 7));
  }, [today, ym]);

  useEffect(() => {
    if (!couple || !ym) return;
    (async () => {
      const start = `${ym}-01`;
      const [y, m] = ym.split("-").map(Number);
      const end = `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
      const { data } = await supabase
        .from("capsules")
        .select("*")
        .eq("couple_id", couple.id)
        .gte("date", start)
        .lte("date", end);
      setCapsules((data ?? []) as Capsule[]);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [couple?.id, ym]);

  if (loading || !couple || !today || !ym) {
    return <main className="min-h-dvh flex items-center justify-center text-muted">…</main>;
  }

  const [year, month] = ym.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0 = Sun

  const byDate = new Map<string, Capsule[]>();
  for (const c of capsules) {
    const arr = byDate.get(c.date) ?? [];
    arr.push(c);
    byDate.set(c.date, arr);
  }

  function shiftMonth(delta: number) {
    const d = new Date(Date.UTC(year, month - 1 + delta, 1));
    setYm(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }

  const monthName = new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <main className="min-h-dvh pb-24">
      <div className="mx-auto max-w-md px-5 pt-10">
        <h1 className="text-3xl font-semibold tracking-tight">Our Days</h1>

        <div className="mt-6 flex items-center justify-between">
          <button onClick={() => shiftMonth(-1)} className="px-3 py-1 text-muted">←</button>
          <p className="font-medium">{monthName}</p>
          <button onClick={() => shiftMonth(1)} className="px-3 py-1 text-muted">→</button>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs text-muted">
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
            <span key={i} className="py-1">{d}</span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: firstDow }).map((_, i) => (
            <span key={`pad-${i}`} />
          ))}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const day = i + 1;
            const date = `${ym}-${String(day).padStart(2, "0")}`;
            const caps = byDate.get(date) ?? [];
            const isFuture = date > today;
            const isToday = date === today;
            const mineDone = caps.some((c) => c.user_id === userId);
            const bothDone = caps.length >= 2;
            const anyCapsule = caps.length > 0;

            const cls = isFuture
              ? "text-line"
              : bothDone
              ? "bg-sage text-white font-medium"
              : mineDone
              ? "bg-dusty/25 text-ink"
              : anyCapsule
              ? "bg-terra/25 text-ink"
              : "text-muted"; // a quiet day — no label, no guilt

            const inner = (
              <span
                className={`flex aspect-square items-center justify-center rounded-xl text-sm transition-colors ${cls} ${
                  isToday ? "ring-2 ring-terra" : ""
                }`}
              >
                {day}
              </span>
            );

            return anyCapsule && !isFuture ? (
              <Link key={date} href={`/reveal/${date}`}>{inner}</Link>
            ) : (
              <span key={date}>{inner}</span>
            );
          })}
        </div>

        <div className="mt-6 space-y-1.5 text-xs text-muted">
          <p><span className="mr-2 inline-block h-3 w-3 rounded bg-sage align-middle" />Both of you</p>
          <p><span className="mr-2 inline-block h-3 w-3 rounded bg-dusty/40 align-middle" />Just you (theirs still sealed, or a solo day)</p>
          <p><span className="mr-2 inline-block h-3 w-3 rounded bg-terra/40 align-middle" />Just them</p>
        </div>
      </div>
      <Nav />
    </main>
  );
}
