import type { Goal } from "@/lib/types";

export type ActivityLevel =
  | "sedentary"
  | "light"
  | "moderate"
  | "active"
  | "athlete";

export type PersonalityPreset =
  | "coach"
  | "cheerleader"
  | "scientist"
  | "blunt"
  | "warm"
  | "custom";

export type UserProfile = {
  displayName: string;
  weightLbs: number;
  goal: Goal;
  activity: ActivityLevel;
  personalityPreset: PersonalityPreset;
  /** Extra flavor when preset is custom or to layer on any preset */
  personalityNotes: string;
  onboardingComplete: boolean;
  /** IANA timezone for day boundaries and calendar (e.g. America/Los_Angeles) */
  timezone: string;
  /** E.164 phone for SMS nudges (optional) */
  phone?: string;
};

export const defaultUserProfile = (): UserProfile => ({
  displayName: "",
  weightLbs: 170,
  goal: "maintain",
  activity: "moderate",
  personalityPreset: "coach",
  personalityNotes: "",
  onboardingComplete: false,
  timezone:
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : "America/Los_Angeles",
  phone: "",
});

export function activityLabel(a: ActivityLevel): string {
  const labels: Record<ActivityLevel, string> = {
    sedentary: "Mostly seated",
    light: "Light movement",
    moderate: "Regular workouts",
    active: "Very active",
    athlete: "Training hard",
  };
  return labels[a];
}

export function personalityLabel(p: PersonalityPreset): string {
  const labels: Record<PersonalityPreset, string> = {
    coach: "Coach — accountable & clear",
    cheerleader: "Cheerleader — hype & celebration",
    scientist: "Scientist — mechanisms & nuance",
    blunt: "Blunt — no fluff",
    warm: "Warm — gentle & validating",
    custom: "Custom — your words",
  };
  return labels[p];
}

export function parseGoalFromText(t: string): Goal | null {
  const s = t.trim().toLowerCase();
  if (/\bcut\b|deficit|lose|weight loss|shred/.test(s)) return "cut";
  if (/\bbulk\b|gain|muscle gain|surplus/.test(s)) return "bulk";
  if (/\bmaintain\b|maintaining|recomp|stay/.test(s)) return "maintain";
  if (s === "c" || s === "cutting") return "cut";
  if (s === "b" || s === "bulking") return "bulk";
  if (s === "m") return "maintain";
  return null;
}

export function parseActivityFromText(t: string): ActivityLevel | null {
  const s = t.trim().toLowerCase();
  if (/sedentary|desk|little|none/.test(s)) return "sedentary";
  if (/light|walk|easy/.test(s)) return "light";
  if (/moderate|regular|gym|3|4/.test(s)) return "moderate";
  if (/active|very|5|6|run/.test(s)) return "active";
  if (/athlete|compete|train hard|2-a-day|intense/.test(s)) return "athlete";
  return null;
}

export function parsePersonalityPresetFromText(t: string): PersonalityPreset | null {
  const s = t.trim().toLowerCase();
  if (/^1$|^coach/.test(s)) return "coach";
  if (/^2$|^cheer|hype/.test(s)) return "cheerleader";
  if (/^3$|^sci|data|nerd/.test(s)) return "scientist";
  if (/^4$|^blunt|real|direct/.test(s)) return "blunt";
  if (/^5$|^warm|gentle|soft/.test(s)) return "warm";
  if (/^6$|^custom|my own/.test(s)) return "custom";
  return null;
}
