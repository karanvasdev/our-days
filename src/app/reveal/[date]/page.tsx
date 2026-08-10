"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { RealtimeChannel } from "@supabase/supabase-js";
import Nav from "@/components/Nav";
import { createClient } from "@/lib/supabase/client";
import { useCouple } from "@/lib/useCouple";
import { isUnlocked, prettyDate, gratitudePrompt } from "@/lib/dates";
import { MOODS, MOOD_LABELS, ENERGY_LABELS, type Capsule, type Question } from "@/lib/types";

const STEPS = ["photo", "vitals", "gratitude", "question", "end"] as const;

export default function RevealPage() {
  const params = useParams<{ date: string }>();
  const date = params.date;
  const { userId, couple, me, partner, loading } = useCouple();
  const supabase = useMemo(() => createClient(), []);

  const [mine, setMine] = useState<Capsule | null>(null);
  const [theirs, setTheirs] = useState<Capsule | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [step, setStep] = useState(0);
  const [partnerHere, setPartnerHere] = useState(false);
  const [ready, setReady] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const stepRef = useRef(0);

  const unlocked = couple ? isUnlocked(date, couple.unlock_time, couple.timezone) : false;

  // Load capsules (RLS hides the partner's until unlocked).
  useEffect(() => {
    if (!couple || !userId || !unlocked) return;
    (async () => {
      const [{ data: caps }, { data: q }] = await Promise.all([
        supabase.from("capsules").select("*").eq("couple_id", couple.id).eq("date", date),
        supabase.rpc("get_daily_question", { cid: couple.id, d: date }).maybeSingle(),
      ]);
      setQuestion((q as Question) ?? null);

      const urls: Record<string, string> = {};
      for (const c of (caps ?? []) as Capsule[]) {
        if (c.user_id === userId) setMine(c);
        else {
          setTheirs(c);
          // Per-viewer open record: locks their edits, powers "Waiting" status.
          await supabase
            .from("capsule_opens")
            .upsert(
              { capsule_id: c.id, viewer_id: userId },
              { onConflict: "capsule_id,viewer_id", ignoreDuplicates: true }
            );
        }
        if (c.photo_path) {
          const { data: signed } = await supabase.storage
            .from("photos")
            .createSignedUrl(c.photo_path, 3600);
          if (signed) urls[c.user_id] = signed.signedUrl;
        }
      }
      setPhotos(urls);
      setReady(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [couple?.id, userId, unlocked, date]);

  // Open Together — presence + synced card advancing over Realtime.
  useEffect(() => {
    if (!couple || !userId) return;
    const channel = supabase.channel(`reveal:${couple.id}:${date}`, {
      config: { presence: { key: userId }, broadcast: { self: false } },
    });
    channel
      .on("presence", { event: "sync" }, () => {
        const others = Object.keys(channel.presenceState()).filter((k) => k !== userId);
        setPartnerHere(others.length > 0);
      })
      .on("broadcast", { event: "step" }, ({ payload }) => {
        if (typeof payload?.step === "number" && payload.step > stepRef.current) {
          stepRef.current = payload.step;
          setStep(payload.step);
        }
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") await channel.track({ at: Date.now() });
      });
    channelRef.current = channel;
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [couple?.id, userId, date]);

  function advance() {
    const next = Math.min(step + 1, STEPS.length - 1);
    stepRef.current = next;
    setStep(next);
    channelRef.current?.send({ type: "broadcast", event: "step", payload: { step: next } });
  }

  if (loading || !couple) {
    return <main className="min-h-dvh flex items-center justify-center text-muted">…</main>;
  }

  if (!unlocked) {
    return (
      <main className="min-h-dvh pb-24">
        <div className="mx-auto max-w-md px-5 pt-16 text-center animate-fade-in">
          <p className="text-5xl">🌙</p>
          <h1 className="mt-4 text-2xl font-semibold">Not yet</h1>
          <p className="mt-2 text-muted">
            {prettyDate(date)} unlocks at {couple.unlock_time.slice(0, 5)}. The waiting is part
            of it.
          </p>
        </div>
        <Nav />
      </main>
    );
  }

  if (ready && !mine && !theirs) {
    return (
      <main className="min-h-dvh pb-24">
        <div className="mx-auto max-w-md px-5 pt-16 text-center animate-fade-in">
          <h1 className="text-2xl font-semibold">A quiet day</h1>
          <p className="mt-2 text-muted">No capsule for {prettyDate(date)} — and that&apos;s okay.</p>
          <Link href="/days" className="mt-6 inline-block text-dusty underline-offset-4 hover:underline">
            Back to Our Days
          </Link>
        </div>
        <Nav />
      </main>
    );
  }

  if (!ready) {
    return <main className="min-h-dvh flex items-center justify-center text-muted">Opening…</main>;
  }

  const people: { label: string; cap: Capsule | null }[] = [
    { label: me?.name || "You", cap: mine },
    { label: partner?.name || "Them", cap: theirs },
  ];
  const current = STEPS[step];

  return (
    <main className="min-h-dvh pb-24">
      <div className="mx-auto max-w-md px-5 pt-10">
        <p className="text-sm text-muted">{prettyDate(date)}</p>
        {partnerHere && (
          <p className="mt-1 text-xs text-sage animate-fade-in">
            ● {partner?.name || "They"}&apos;re here — you&apos;re opening this together
          </p>
        )}

        <div key={step} className="mt-6 animate-rise-in">
          {current === "photo" && (
            <Cards
              title="Your days, in one frame each"
              people={people}
              render={(c) =>
                photos[c.user_id] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photos[c.user_id]}
                    alt=""
                    className="w-full rounded-xl object-cover"
                  />
                ) : (
                  <p className="text-muted text-sm">No photo today</p>
                )
              }
            />
          )}

          {current === "vitals" && (
            <Cards
              title="How you both were"
              people={people}
              render={(c) => (
                <div className="space-y-2">
                  {c.mood ? (
                    <p className="text-3xl">
                      {MOODS[c.mood - 1]}{" "}
                      <span className="align-middle text-sm text-muted">{MOOD_LABELS[c.mood - 1]}</span>
                    </p>
                  ) : null}
                  {c.energy ? (
                    <p className="text-sm text-muted">
                      Energy: {"●".repeat(c.energy)}{"○".repeat(5 - c.energy)}{" "}
                      {ENERGY_LABELS[c.energy - 1]}
                    </p>
                  ) : null}
                  {!c.mood && !c.energy && <p className="text-sm text-muted">—</p>}
                </div>
              )}
            />
          )}

          {current === "gratitude" && (
            <Cards
              title={gratitudePrompt(date)}
              people={people}
              render={(c) => <p className="text-lg leading-snug">{c.gratitude || "—"}</p>}
            />
          )}

          {current === "question" && (
            <div>
              <h2 className="text-sm font-medium text-muted">You were both asked:</h2>
              <p className="mt-1 text-xl font-medium leading-snug">{question?.text}</p>
              <div className="mt-4 space-y-3">
                {people.map(
                  (p) =>
                    p.cap && (
                      <div key={p.label} className="rounded-2xl border border-line bg-surface p-5">
                        <p className="text-xs font-medium uppercase tracking-wide text-dusty">
                          {p.label}
                        </p>
                        <p className="mt-2 text-lg leading-snug">
                          {p.cap.question_answer || "—"}
                        </p>
                      </div>
                    )
                )}
              </div>
            </div>
          )}

          {current === "end" && (
            <div className="pt-10 text-center">
              <p className="text-4xl">🤍</p>
              <h2 className="mt-4 text-2xl font-semibold">That was {prettyDate(date)}.</h2>
              <p className="mt-2 text-muted">Now go talk about it.</p>
              <Link
                href="/days"
                className="mt-8 inline-block text-sm text-dusty underline-offset-4 hover:underline"
              >
                Back to Our Days
              </Link>
            </div>
          )}
        </div>

        {current !== "end" && (
          <button
            onClick={advance}
            className="mt-8 w-full rounded-2xl bg-sage px-5 py-4 text-lg font-medium text-white"
          >
            {step === STEPS.length - 2 ? "Finish" : "Next"}
          </button>
        )}

        <div className="mt-4 flex justify-center gap-1.5">
          {STEPS.slice(0, -1).map((s, i) => (
            <span
              key={s}
              className={`h-1.5 w-1.5 rounded-full ${i <= step ? "bg-sage" : "bg-line"}`}
            />
          ))}
        </div>
      </div>
      <Nav />
    </main>
  );
}

function Cards({
  title,
  people,
  render,
}: {
  title: string;
  people: { label: string; cap: Capsule | null }[];
  render: (c: Capsule) => React.ReactNode;
}) {
  return (
    <div>
      <h2 className="text-sm font-medium text-muted">{title}</h2>
      <div className="mt-3 space-y-3">
        {people.map((p) => (
          <div key={p.label} className="rounded-2xl border border-line bg-surface p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-dusty">{p.label}</p>
            <div className="mt-2">
              {p.cap ? render(p.cap) : <p className="text-sm text-muted">No capsule today</p>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
