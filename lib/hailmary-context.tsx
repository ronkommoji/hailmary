"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  startTransition,
  type ReactNode,
} from "react";
import { getOrCreateClientId } from "@/lib/client-id";
import { buildDailyLog, emptyDailyLog } from "@/lib/nutrition";
import { defaultUserProfile, type UserProfile } from "@/lib/profile";
import type { DailyLog, MealEntry } from "@/lib/types";

const STORAGE_KEY = "hailmary-v2";

type Persisted = {
  profile?: UserProfile;
  dailyLog?: DailyLog;
};

export type HailMaryContextValue = {
  hydrated: boolean;
  clientId: string;
  supabaseSync: boolean;
  profile: UserProfile;
  dailyLog: DailyLog;
  setProfile: (update: Partial<UserProfile> | ((prev: UserProfile) => UserProfile)) => void;
  setDailyLog: (update: DailyLog | ((prev: DailyLog) => DailyLog)) => void;
  completeOnboarding: (profile: UserProfile) => void;
  resetDay: () => void;
  removeMealById: (id: string) => void;
  appendMeal: (entry: MealEntry) => void;
};

const HailMaryContext = createContext<HailMaryContextValue | null>(null);

function uid() {
  return crypto.randomUUID();
}

const SYNC_DEBOUNCE_MS = 1200;

export function HailMaryProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [clientId, setClientId] = useState("");
  const [supabaseSync, setSupabaseSync] = useState(false);
  const [profile, setProfileState] = useState<UserProfile>(() => defaultUserProfile());
  const [dailyLog, setDailyLogState] = useState<DailyLog>(() => emptyDailyLog());

  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cid = getOrCreateClientId();
      setClientId(cid);

      let localProfile = defaultUserProfile();
      let localLog = emptyDailyLog();
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Persisted;
          if (parsed.profile && typeof parsed.profile === "object") {
            localProfile = { ...defaultUserProfile(), ...parsed.profile };
          }
          if (parsed.dailyLog?.meals && Array.isArray(parsed.dailyLog.meals)) {
            localLog = buildDailyLog(parsed.dailyLog.meals);
          }
        }
      } catch {
        /* ignore */
      }

      startTransition(() => {
        setProfileState(localProfile);
        setDailyLogState(localLog);
      });

      try {
        const res = await fetch(`/api/sync?clientId=${encodeURIComponent(cid)}`);
        if (cancelled) return;
        if (res.status === 503) {
          setSupabaseSync(false);
        } else if (res.ok) {
          const j = (await res.json()) as {
            ok?: boolean;
            profile?: UserProfile;
            dailyLog?: DailyLog;
          };
          if (j.ok && j.profile) {
            const serverMeals = j.dailyLog?.meals?.length ?? 0;
            const localMeals = localLog.meals.length;
            if (serverMeals > 0 || localMeals === 0) {
              startTransition(() => {
                setProfileState(j.profile!);
                setDailyLogState(j.dailyLog ?? emptyDailyLog());
              });
              setSupabaseSync(true);
            } else {
              const post = await fetch("/api/sync", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  clientId: cid,
                  profile: localProfile,
                  meals: localLog.meals,
                }),
              });
              if (post.ok) setSupabaseSync(true);
            }
          }
        }
      } catch {
        /* offline / no supabase */
      }

      if (!cancelled) startTransition(() => setHydrated(true));
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ profile, dailyLog } satisfies Persisted),
      );
    } catch {
      /* ignore */
    }
  }, [profile, dailyLog, hydrated]);

  useEffect(() => {
    if (!hydrated || !clientId || !supabaseSync) return;

    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      void fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          profile,
          meals: dailyLog.meals,
        }),
      }).catch(() => {});
    }, SYNC_DEBOUNCE_MS);

    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [hydrated, clientId, supabaseSync, profile, dailyLog]);

  const setProfile = useCallback(
    (update: Partial<UserProfile> | ((prev: UserProfile) => UserProfile)) => {
      setProfileState((prev) =>
        typeof update === "function" ? update(prev) : { ...prev, ...update },
      );
    },
    [],
  );

  const setDailyLog = useCallback(
    (update: DailyLog | ((prev: DailyLog) => DailyLog)) => {
      setDailyLogState((prev) =>
        typeof update === "function" ? update(prev) : update,
      );
    },
    [],
  );

  const completeOnboarding = useCallback((p: UserProfile) => {
    setProfileState({ ...p, onboardingComplete: true });
  }, []);

  const resetDay = useCallback(() => {
    setDailyLogState(emptyDailyLog());
  }, []);

  const removeMealById = useCallback((id: string) => {
    setDailyLogState((prev) => {
      const meals = prev.meals.filter((m) => m.id !== id);
      return buildDailyLog(meals);
    });
  }, []);

  const appendMeal = useCallback((entry: MealEntry) => {
    setDailyLogState((prev) => buildDailyLog([...prev.meals, entry]));
  }, []);

  const value = useMemo<HailMaryContextValue>(
    () => ({
      hydrated,
      clientId,
      supabaseSync,
      profile,
      dailyLog,
      setProfile,
      setDailyLog,
      completeOnboarding,
      resetDay,
      removeMealById,
      appendMeal,
    }),
    [
      hydrated,
      clientId,
      supabaseSync,
      profile,
      dailyLog,
      setProfile,
      setDailyLog,
      completeOnboarding,
      resetDay,
      removeMealById,
      appendMeal,
    ],
  );

  return (
    <HailMaryContext.Provider value={value}>{children}</HailMaryContext.Provider>
  );
}

export function useHailMary() {
  const ctx = useContext(HailMaryContext);
  if (!ctx) {
    throw new Error("useHailMary must be used within HailMaryProvider");
  }
  return ctx;
}

export { uid };
