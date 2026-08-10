"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Nav from "@/components/Nav";
import { createClient } from "@/lib/supabase/client";
import { useCouple } from "@/lib/useCouple";
import { compressImage } from "@/lib/image";
import {
  todayInTz,
  gratitudePrompt,
  isUnlocked,
  minutesUntilUnlock,
  prettyDate,
  addDays,
} from "@/lib/dates";
import { MOODS, MOOD_LABELS, ENERGY_LABELS, type Capsule, type Question } from "@/lib/types";

export default function TodayPage() {
  const { userId, couple, partner, loading } = useCouple();
  const supabase = useMemo(() => createClient(), []);

  const [question, setQuestion] = useState<Question | null>(null);
  const [capsule, setCapsule] = useState<Capsule | null>(null);
  const [lockedByOpen, setLockedByOpen] = useState(false);
  const [partnerDone, setPartnerDone] = useState(false);
  const [editing, setEditing] = useState(false);

  // form state
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [gratitude, setGratitude] = useState("");
  const [answer, setAnswer] = useState("");
  const [mood, setMood] = useState<number | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const today = couple ? todayInTz(couple.timezone) : null;
  const unlocked =
    couple && today ? isUnlocked(today, couple.unlock_time, couple.timezone) : false;

  useEffect(() => {
    if (!couple || !userId || !today) return;
    (async () => {
      const [{ data: q }, { data: mine }, { data: pDone }] = await Promise.all([
        supabase.rpc("get_daily_question", { cid: couple.id, d: today }).maybeSingle(),
        supabase
          .from("capsules")
          .select("*")
          .eq("couple_id", couple.id)
          .eq("user_id", userId)
          .eq("date", today)
          .maybeSingle(),
        supabase.rpc("partner_submitted", { d: today }),
      ]);
      setQuestion((q as Question) ?? null);
      setPartnerDone(Boolean(pDone));
      if (mine) {
        const c = mine as Capsule;
        setCapsule(c);
        setGratitude(c.gratitude ?? "");
        setAnswer(c.question_answer ?? "");
        setMood(c.mood);
        setEnergy(c.energy);
        if (c.photo_path) {
          const { data: signed } = await supabase.storage
            .from("photos")
            .createSignedUrl(c.photo_path, 3600);
          if (signed) setPhotoPreview(signed.signedUrl);
        }
        const { data: opens } = await supabase
          .from("capsule_opens")
          .select("viewer_id")
          .eq("capsule_id", c.id)
          .neq("viewer_id", userId);
        setLockedByOpen((opens ?? []).length > 0);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [couple?.id, userId, today]);

  function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setPhotoFile(f);
    setPhotoPreview(URL.createObjectURL(f));
  }

  async function seal() {
    if (!couple || !userId || !today) return;
    if (!photoFile && !capsule?.photo_path) return setError("Add a photo from your day");
    if (!gratitude.trim()) return setError("The gratitude is the heart of it — one line is enough");
    if (!answer.trim()) return setError("Answer today's question — even a short one");
    setBusy(true);
    setError(null);
    try {
      let photo_path = capsule?.photo_path ?? null;
      if (photoFile) {
        const blob = await compressImage(photoFile);
        photo_path = `${couple.id}/${userId}-${today}.webp`;
        const { error: upErr } = await supabase.storage
          .from("photos")
          .upload(photo_path, blob, { upsert: true, contentType: "image/webp" });
        if (upErr) throw upErr;
      }
      const payload = {
        couple_id: couple.id,
        user_id: userId,
        date: today,
        photo_path,
        gratitude: gratitude.trim(),
        question_id: question?.id ?? null,
        question_answer: answer.trim(),
        mood,
        energy,
      };
      const { data, error: dbErr } = await supabase
        .from("capsules")
        .upsert(payload, { onConflict: "couple_id,user_id,date" })
        .select("*")
        .single();
      if (dbErr) throw dbErr;
      setCapsule(data as Capsule);
      setEditing(false);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Something went wrong — try again");
    } finally {
      setBusy(false);
    }
  }

  if (loading || !couple || !today) {
    return <main className="min-h-dvh flex items-center justify-center text-muted">…</main>;
  }

  const yesterday = addDays(today, -1);
  const showForm = !capsule || editing;
  const minsLeft = minutesUntilUnlock(couple.unlock_time, couple.timezone);

  return (
    <main className="min-h-dvh pb-24">
      <div className="mx-auto max-w-md px-5 pt-10">
        <p className="text-sm text-muted">{prettyDate(today)}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          {showForm ? "Today's capsule" : "Sealed 🤍"}
        </h1>

        {!partner && (
          <div className="mt-4 rounded-2xl border border-line bg-surface p-4 text-sm text-muted animate-fade-in">
            Waiting for your person to join with your invite code (in Settings).
          </div>
        )}

        {showForm ? (
          <div className="mt-6 space-y-7 animate-rise-in">
            {/* Photo */}
            <section>
              <h2 className="text-sm font-medium text-muted">One photo from today</h2>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={pickPhoto}
                className="hidden"
              />
              <button
                onClick={() => fileRef.current?.click()}
                className="mt-2 block w-full overflow-hidden rounded-2xl border border-line bg-surface"
              >
                {photoPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoPreview} alt="Today" className="max-h-80 w-full object-cover" />
                ) : (
                  <div className="flex h-44 flex-col items-center justify-center gap-1 text-muted">
                    <span className="text-3xl">＋</span>
                    <span className="text-sm">Tap to add a photo</span>
                  </div>
                )}
              </button>
            </section>

            {/* Gratitude */}
            <section>
              <h2 className="text-sm font-medium text-muted">{gratitudePrompt(today)}</h2>
              <textarea
                value={gratitude}
                onChange={(e) => setGratitude(e.target.value)}
                rows={2}
                placeholder="One line is plenty…"
                className="mt-2 w-full resize-none rounded-2xl border border-line bg-surface px-4 py-3 outline-none focus:border-sage"
              />
            </section>

            {/* Shared question */}
            <section>
              <h2 className="text-sm font-medium text-muted">Today&apos;s question — you both get this one</h2>
              <p className="mt-2 text-lg font-medium leading-snug">
                {question?.text ?? "…"}
              </p>
              <textarea
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                rows={3}
                placeholder="They can't see this until tonight…"
                className="mt-2 w-full resize-none rounded-2xl border border-line bg-surface px-4 py-3 outline-none focus:border-sage"
              />
            </section>

            {/* Mood (optional) */}
            <section>
              <h2 className="text-sm font-medium text-muted">Mood <span className="font-normal">(optional)</span></h2>
              <div className="mt-2 flex justify-between">
                {MOODS.map((m, i) => (
                  <button
                    key={m}
                    onClick={() => setMood(mood === i + 1 ? null : i + 1)}
                    className={`flex h-14 w-14 items-center justify-center rounded-2xl border text-2xl transition-all ${
                      mood === i + 1
                        ? "border-sage bg-sage/15 scale-110"
                        : "border-line bg-surface opacity-70"
                    }`}
                    aria-label={MOOD_LABELS[i]}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </section>

            {/* Energy (optional) */}
            <section>
              <h2 className="text-sm font-medium text-muted">Energy <span className="font-normal">(optional)</span></h2>
              <div className="mt-2 flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    onClick={() => setEnergy(energy === n ? null : n)}
                    className={`h-11 flex-1 rounded-xl border text-sm transition-all ${
                      energy !== null && n <= energy
                        ? "border-dusty bg-dusty/20 text-ink"
                        : "border-line bg-surface text-muted"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              {energy && <p className="mt-1 text-xs text-muted">{ENERGY_LABELS[energy - 1]}</p>}
            </section>

            {error && <p className="text-sm text-terra">{error}</p>}

            <button
              onClick={seal}
              disabled={busy}
              className="w-full rounded-2xl bg-sage px-5 py-4 text-lg font-medium text-white disabled:opacity-50"
            >
              {busy ? "Sealing…" : capsule ? "Save changes" : "Seal today's capsule"}
            </button>
            {editing && (
              <button onClick={() => setEditing(false)} className="w-full py-1 text-sm text-muted">
                Cancel
              </button>
            )}
          </div>
        ) : (
          <div className="mt-6 space-y-4 animate-rise-in">
            <div className="rounded-2xl border border-line bg-surface p-6">
              {photoPreview && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photoPreview}
                  alt="Today"
                  className="mb-4 max-h-64 w-full rounded-xl object-cover"
                />
              )}
              <p className="text-muted">
                Your capsule is sealed.{" "}
                {partnerDone
                  ? `${partner?.name || "They"}'s is sealed too.`
                  : `Waiting for ${partner?.name || "them"}…`}
              </p>
              {!unlocked && minsLeft > 0 && (
                <p className="mt-2 text-sm text-muted">
                  Unlocks tonight at {couple.unlock_time.slice(0, 5)} —{" "}
                  {Math.floor(minsLeft / 60)}h {minsLeft % 60}m to go.
                </p>
              )}
              {unlocked && (
                <Link
                  href={`/reveal/${today}`}
                  className="mt-4 block w-full rounded-2xl bg-terra px-5 py-4 text-center text-lg font-medium text-white"
                >
                  Open tonight&apos;s capsule ✨
                </Link>
              )}
            </div>

            {!lockedByOpen ? (
              <button
                onClick={() => setEditing(true)}
                className="w-full rounded-2xl border border-line bg-surface px-5 py-3 text-sm text-muted"
              >
                Edit before it&apos;s opened
              </button>
            ) : (
              <p className="text-center text-xs text-muted">
                {partner?.name || "Your partner"} has opened this one — it&apos;s part of your story now.
              </p>
            )}
          </div>
        )}

        {/* Yesterday shortcut */}
        <Link
          href={`/reveal/${yesterday}`}
          className="mt-8 block text-center text-sm text-dusty underline-offset-4 hover:underline"
        >
          Look back at yesterday →
        </Link>
      </div>
      <Nav />
    </main>
  );
}
