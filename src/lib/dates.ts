// All "days" are anchored to the couple's single shared timezone.

/** Today's date (YYYY-MM-DD) in the given IANA timezone. */
export function todayInTz(tz: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Current time (HH:MM) in the given IANA timezone. */
export function nowTimeInTz(tz: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
}

/**
 * A capsule for `date` is unlocked when:
 * - the date is in the past (couple timezone), or
 * - it is today and the couple's unlock time has passed.
 * All sealed capsules become openable the next day regardless of partner submission.
 */
export function isUnlocked(date: string, unlockTime: string, tz: string): boolean {
  const today = todayInTz(tz);
  if (date < today) return true;
  if (date > today) return false;
  return nowTimeInTz(tz) >= unlockTime.slice(0, 5);
}

/**
 * Relational gratitude rotation (~3x/week, deterministic by date):
 * on these days, the gratitude prompt is about your partner.
 */
export function isRelationalGratitudeDay(date: string): boolean {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return day === 0 || day === 2 || day === 5; // Sun, Tue, Fri
}

export function gratitudePrompt(date: string): string {
  return isRelationalGratitudeDay(date)
    ? "One thing about them you appreciated today"
    : "One thing you're grateful for today";
}

/** Human-friendly long date, e.g. "Monday, August 10". */
export function prettyDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** YYYY-MM-DD for an offset of days from a date string. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Minutes until unlock today, or 0 if already unlocked. */
export function minutesUntilUnlock(unlockTime: string, tz: string): number {
  const now = nowTimeInTz(tz);
  const [nh, nm] = now.split(":").map(Number);
  const [uh, um] = unlockTime.slice(0, 5).split(":").map(Number);
  const diff = uh * 60 + um - (nh * 60 + nm);
  return Math.max(0, diff);
}
