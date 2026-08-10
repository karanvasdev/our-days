export type Profile = {
  id: string;
  name: string;
  email: string | null;
};

export type Couple = {
  id: string;
  user_1: string;
  user_2: string | null;
  invite_code: string;
  unlock_time: string; // "HH:MM:SS"
  timezone: string; // IANA, shared anchor
  created_at: string;
};

export type Question = {
  id: number;
  text: string;
  depth_tier: number;
  category: string;
};

export type Capsule = {
  id: string;
  couple_id: string;
  user_id: string;
  date: string; // YYYY-MM-DD in couple timezone
  photo_path: string | null;
  gratitude: string | null;
  question_id: number | null;
  question_answer: string | null;
  mood: number | null;
  energy: number | null;
  submitted_at: string;
  updated_at: string;
};

export type CapsuleOpen = {
  capsule_id: string;
  viewer_id: string;
  opened_at: string;
};

export const MOODS = ["😞", "😕", "😐", "🙂", "😄"] as const;

export const MOOD_LABELS = ["Rough", "Meh", "Okay", "Good", "Great"] as const;

export const ENERGY_LABELS = [
  "Running on empty",
  "Low battery",
  "Steady",
  "Energized",
  "Fully charged",
] as const;
