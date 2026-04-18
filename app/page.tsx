"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildDailyLog, emptyDailyLog, GOAL_CALORIES } from "@/lib/nutrition";
import type {
  AssistantPayload,
  ChatMode,
  DailyLog,
  Goal,
  MealEntry,
} from "@/lib/types";

const STORAGE_KEY = "hailmary-session-v1";

type ChatMessage =
  | {
      id: string;
      role: "user";
      text: string;
      imageUrl?: string;
    }
  | {
      id: string;
      role: "assistant";
      payload: AssistantPayload;
    }
  | {
      id: string;
      role: "error";
      text: string;
    };

function uid() {
  return crypto.randomUUID();
}

function parseDataUrl(dataUrl: string): { base64: string; mediaType: string } | null {
  const m = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(dataUrl);
  if (!m) return null;
  return { mediaType: m[1].toLowerCase(), base64: m[2] };
}

function goalLabel(g: Goal): string {
  if (g === "cut") return "Cut";
  if (g === "bulk") return "Bulk";
  return "Maintain";
}

function formatMealTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function Home() {
  const [goal, setGoal] = useState<Goal>("maintain");
  const [dailyLog, setDailyLog] = useState<DailyLog>(() => emptyDailyLog());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [pendingMedia, setPendingMedia] = useState<{
    base64: string;
    mediaType: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          goal?: Goal;
          dailyLog?: DailyLog;
        };
        if (parsed.goal === "cut" || parsed.goal === "maintain" || parsed.goal === "bulk") {
          setGoal(parsed.goal);
        }
        if (parsed.dailyLog?.meals && Array.isArray(parsed.dailyLog.meals)) {
          setDailyLog(buildDailyLog(parsed.dailyLog.meals));
        }
      }
    } catch {
      /* ignore */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ goal, dailyLog }),
      );
    } catch {
      /* ignore */
    }
  }, [goal, dailyLog, hydrated]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const calorieTarget = GOAL_CALORIES[goal];

  const dailyContext = useMemo(
    () => ({
      totalCalories: dailyLog.totalCalories,
      totalProtein: dailyLog.totalProtein,
      totalCarbs: dailyLog.totalCarbs,
      totalFat: dailyLog.totalFat,
      mealCount: dailyLog.meals.length,
    }),
    [dailyLog],
  );

  const appendMealFromAnalysis = useCallback(
    (payload: Extract<AssistantPayload, { type: "meal_analysis" }>, source: "image" | "text") => {
      const shouldLog = payload.should_log !== false;
      if (!shouldLog) return;

      const entry: MealEntry = {
        id: uid(),
        name: payload.meal_name,
        calories: Math.round(payload.estimated_calories),
        protein: Math.round(payload.protein_g * 10) / 10,
        carbs: Math.round(payload.carbs_g * 10) / 10,
        fat: Math.round(payload.fat_g * 10) / 10,
        timestamp: new Date().toISOString(),
        source,
      };

      setDailyLog((prev) => {
        const meals = [...prev.meals, entry];
        return buildDailyLog(meals);
      });
    },
    [],
  );

  const send = useCallback(
    async (mode: ChatMode, text: string) => {
      const trimmed = text.trim();
      const hasImage = !!pendingMedia;
      if (!trimmed && !hasImage) return;

      const userText = trimmed || (mode === "recommendation" ? "Analyze this image for snacks." : mode === "meal_analysis" ? "Estimate this meal." : "Help me.");

      const userMsg: ChatMessage = {
        id: uid(),
        role: "user",
        text: userText,
        imageUrl: imagePreview ?? undefined,
      };
      setMessages((m) => [...m, userMsg]);
      setInput("");
      setImagePreview(null);
      const mediaSnapshot = pendingMedia;
      setPendingMedia(null);
      setLoading(true);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: userText,
            mode,
            goal,
            dailyContext,
            imageBase64: mediaSnapshot?.base64 ?? null,
            imageMediaType: mediaSnapshot?.mediaType ?? null,
          }),
        });

        const json = (await res.json()) as
          | { ok: true; data: AssistantPayload }
          | { error: string };

        if (!res.ok || !("ok" in json) || !json.ok) {
          const err = "error" in json ? json.error : "Request failed";
          setMessages((m) => [...m, { id: uid(), role: "error", text: err }]);
          return;
        }

        const data = json.data;
        setMessages((m) => [...m, { id: uid(), role: "assistant", payload: data }]);

        if (data.type === "meal_analysis") {
          const src: "image" | "text" = mediaSnapshot ? "image" : "text";
          appendMealFromAnalysis(data, src);
        }
      } catch (e) {
        setMessages((m) => [
          ...m,
          {
            id: uid(),
            role: "error",
            text: e instanceof Error ? e.message : "Network error",
          },
        ]);
      } finally {
        setLoading(false);
      }
    },
    [appendMealFromAnalysis, dailyContext, goal, imagePreview, pendingMedia],
  );

  const resetDay = () => {
    setDailyLog(emptyDailyLog());
  };

  const removeLastMeal = () => {
    setDailyLog((prev) => {
      if (prev.meals.length === 0) return prev;
      const meals = prev.meals.slice(0, -1);
      return buildDailyLog(meals);
    });
  };

  const removeMealById = (id: string) => {
    setDailyLog((prev) => {
      const meals = prev.meals.filter((m) => m.id !== id);
      return buildDailyLog(meals);
    });
  };

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const parsed = parseDataUrl(dataUrl);
      if (!parsed) return;
      setImagePreview(dataUrl);
      setPendingMedia({ base64: parsed.base64, mediaType: parsed.mediaType });
    };
    reader.readAsDataURL(file);
  };

  const starterPrompts = [
    "I had a Chipotle bowl with chicken, rice, beans, and cheese",
    "How many calories is in this meal?",
    "What should I eat tonight for more protein without blowing calories?",
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#f5f5f7] text-[#1d1d1f]">
      <header className="border-b border-black/5 bg-white/80 px-4 py-4 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl flex-col gap-0.5">
          <h1 className="text-xl font-semibold tracking-tight text-[#1d1d1f]">
            HailMary
          </h1>
          <p className="text-sm text-[#6e6e73]">AI nutrition assistant</p>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-4">
        <section className="rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-[#86868b]">
              Today
            </p>
            <div className="flex flex-wrap gap-2">
              {(["cut", "maintain", "bulk"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGoal(g)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    goal === g
                      ? "bg-[#34c759] text-white shadow-sm"
                      : "bg-[#f5f5f7] text-[#1d1d1f] hover:bg-[#e8e8ed]"
                  }`}
                >
                  {goalLabel(g)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <p className="text-xs text-[#86868b]">Calories</p>
              <p className="text-lg font-semibold tabular-nums">
                {Math.round(dailyLog.totalCalories)}{" "}
                <span className="text-sm font-normal text-[#86868b]">
                  / {calorieTarget}
                </span>
              </p>
            </div>
            <div>
              <p className="text-xs text-[#86868b]">Protein</p>
              <p className="text-lg font-semibold tabular-nums">
                {Math.round(dailyLog.totalProtein)}g
              </p>
            </div>
            <div>
              <p className="text-xs text-[#86868b]">Carbs</p>
              <p className="text-lg font-semibold tabular-nums">
                {Math.round(dailyLog.totalCarbs)}g
              </p>
            </div>
            <div>
              <p className="text-xs text-[#86868b]">Fat</p>
              <p className="text-lg font-semibold tabular-nums">
                {Math.round(dailyLog.totalFat)}g
              </p>
            </div>
          </div>

          <div className="mt-4 border-t border-black/5 pt-4">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#86868b]">
              Today&apos;s meals
            </p>
            {dailyLog.meals.length === 0 ? (
              <p className="text-sm text-[#86868b]">
                Nothing logged yet. Analyze a meal in chat (photo or text) and it will show up here.
              </p>
            ) : (
              <ul className="max-h-[min(40vh,320px)] space-y-2 overflow-y-auto pr-1">
                {[...dailyLog.meals].reverse().map((m) => (
                  <li
                    key={m.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-black/5 bg-[#f5f5f7] px-3 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-medium text-[#1d1d1f]">{m.name}</p>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${
                            m.source === "image"
                              ? "bg-[#e8f0ff] text-[#0071e3]"
                              : "bg-white text-[#86868b]"
                          }`}
                        >
                          {m.source === "image" ? "Photo" : "Text"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#86868b]">
                        {formatMealTime(m.timestamp)}
                      </p>
                      <p className="mt-1 text-sm tabular-nums text-[#3c3c43]">
                        {m.calories} kcal · P {m.protein}g · C {m.carbs}g · F {m.fat}g
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeMealById(m.id)}
                      className="shrink-0 text-xs font-medium text-[#86868b] hover:text-[#1d1d1f]"
                      aria-label={`Remove ${m.name}`}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-2 border-t border-black/5 pt-3">
            <span className="inline-flex items-center rounded-full bg-[#e8f7ed] px-2.5 py-0.5 text-xs font-medium text-[#1a7f37]">
              Goal: {goalLabel(goal)}
            </span>
            <button
              type="button"
              onClick={removeLastMeal}
              className="text-xs font-medium text-[#0071e3] hover:underline"
            >
              Remove last meal
            </button>
            <button
              type="button"
              onClick={resetDay}
              className="text-xs font-medium text-[#86868b] hover:text-[#1d1d1f]"
            >
              Reset day
            </button>
          </div>
        </section>

        <section className="flex min-h-0 flex-1 flex-col rounded-2xl border border-black/5 bg-white shadow-sm">
          <div className="max-h-[min(55vh,480px)] flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length === 0 && (
              <div className="rounded-xl bg-[#f5f5f7] p-4 text-sm text-[#6e6e73]">
                <p className="mb-2 font-medium text-[#1d1d1f]">Try a starter prompt</p>
                <ul className="space-y-2">
                  {starterPrompts.map((p) => (
                    <li key={p}>
                      <button
                        type="button"
                        className="text-left text-[#0071e3] hover:underline"
                        onClick={() => setInput(p)}
                      >
                        {p}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {messages.map((msg) => {
              if (msg.role === "user") {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] space-y-2">
                      {msg.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={msg.imageUrl}
                          alt=""
                          className="max-h-48 w-auto max-w-full rounded-xl border border-black/10 object-cover"
                        />
                      )}
                      <div className="rounded-2xl rounded-br-md bg-[#0071e3] px-4 py-2.5 text-[15px] leading-relaxed text-white">
                        {msg.text}
                      </div>
                    </div>
                  </div>
                );
              }
              if (msg.role === "error") {
                return (
                  <div
                    key={msg.id}
                    className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
                  >
                    {msg.text}
                  </div>
                );
              }
              return <AssistantBubble key={msg.id} payload={msg.payload} />;
            })}

            {loading && (
              <div className="flex items-center gap-2 text-sm text-[#86868b]">
                <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-[#34c759]" />
                HailMary is thinking…
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="border-t border-black/5 p-3">
            <p className="mb-2 text-xs font-medium text-[#86868b]">Quick actions</p>
            <div className="mb-3 flex flex-wrap gap-2">
              <Chip
                label="Analyze this meal"
                onClick={() => void send("meal_analysis", "How many calories is this? Estimate macros and give brief advice.")}
                disabled={loading}
              />
              <Chip
                label="Log by text"
                onClick={() => setInput((t) => (t.trim() ? t : "I had "))}
                disabled={loading}
              />
              <Chip
                label="What should I eat next?"
                onClick={() =>
                  void send(
                    "general",
                    "What should I eat next given my goal and today's totals so far?",
                  )
                }
                disabled={loading}
              />
              <Chip
                label="Scan vending machine"
                onClick={() =>
                  void send(
                    "recommendation",
                    "What should I get if I want high protein? Compare visible options.",
                  )
                }
                disabled={loading}
              />
              <Chip
                label="How am I doing today?"
                onClick={() =>
                  void send(
                    "general",
                    "How am I doing today based on my logged meals and calories?",
                  )
                }
                disabled={loading}
              />
            </div>

            {imagePreview && (
              <div className="mb-2 flex items-start gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imagePreview}
                  alt="Selected"
                  className="h-20 w-20 rounded-lg border object-cover"
                />
                <button
                  type="button"
                  className="text-xs text-[#0071e3]"
                  onClick={() => {
                    setImagePreview(null);
                    setPendingMedia(null);
                  }}
                >
                  Remove image
                </button>
              </div>
            )}

            <div className="flex gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={onFile}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex h-11 shrink-0 items-center justify-center rounded-xl border border-black/10 bg-[#f5f5f7] px-3 text-sm font-medium hover:bg-[#e8e8ed]"
                aria-label="Upload image"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor" />
                  <path d="M21 15l-5-5L5 21" />
                </svg>
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send("meal_analysis", input);
                  }
                }}
                placeholder="Describe a meal or ask anything…"
                className="min-w-0 flex-1 rounded-xl border border-black/10 bg-[#f5f5f7] px-3 py-2.5 text-[15px] outline-none ring-[#0071e3] focus:bg-white focus:ring-2"
              />
              <button
                type="button"
                disabled={loading || (!input.trim() && !pendingMedia)}
                onClick={() => void send("meal_analysis", input)}
                className="h-11 shrink-0 rounded-xl bg-[#1d1d1f] px-4 text-sm font-semibold text-white disabled:opacity-40"
              >
                Send
              </button>
            </div>
            <p className="mt-2 text-center text-[11px] text-[#86868b]">
              Demo only — not medical advice. Session stored on this device.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}

function Chip({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="rounded-full border border-black/10 bg-[#f5f5f7] px-3 py-1.5 text-xs font-medium text-[#1d1d1f] hover:bg-[#e8e8ed] disabled:opacity-40"
    >
      {label}
    </button>
  );
}

function AssistantBubble({ payload }: { payload: AssistantPayload }) {
  if (payload.type === "meal_analysis") {
    return (
      <div className="flex justify-start">
        <div className="max-w-[90%] space-y-2">
          <div className="rounded-2xl rounded-bl-md border border-black/5 bg-[#f5f5f7] p-4">
            <div className="mb-2 flex items-start justify-between gap-2">
              <h3 className="font-semibold text-[#1d1d1f]">{payload.meal_name}</h3>
              <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#86868b]">
                {payload.confidence} confidence
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <Macro label="Calories" value={`${Math.round(payload.estimated_calories)}`} />
              <Macro label="Protein" value={`${Math.round(payload.protein_g)}g`} />
              <Macro label="Carbs" value={`${Math.round(payload.carbs_g)}g`} />
              <Macro label="Fat" value={`${Math.round(payload.fat_g)}g`} />
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#6e6e73]">{payload.advice}</p>
          </div>
          <p className="text-xs text-[#86868b]">Logged to today&apos;s summary when applicable.</p>
        </div>
      </div>
    );
  }

  if (payload.type === "recommendation") {
    return (
      <div className="flex justify-start">
        <div className="max-w-[90%] rounded-2xl rounded-bl-md border border-[#d4edda] bg-[#f0fdf4] p-4">
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-[#1a7f37]">
            Pick for: {payload.goal}
          </p>
          <p className="font-semibold text-[#1d1d1f]">{payload.best_option}</p>
          <p className="mt-1 text-sm text-[#6e6e73]">
            Alt: <span className="text-[#1d1d1f]">{payload.alternative_option}</span>
          </p>
          <p className="mt-2 text-sm leading-relaxed text-[#3c3c43]">{payload.reasoning}</p>
          <p className="mt-2 text-sm text-[#6e6e73]">{payload.advice}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start">
      <div className="max-w-[90%] space-y-2 rounded-2xl rounded-bl-md border border-black/5 bg-[#f5f5f7] p-4">
        {payload.title && (
          <h3 className="font-semibold text-[#1d1d1f]">{payload.title}</h3>
        )}
        <p className="text-sm leading-relaxed text-[#3c3c43]">{payload.summary}</p>
        {payload.tips && payload.tips.length > 0 && (
          <ul className="list-inside list-disc space-y-1 text-sm text-[#6e6e73]">
            {payload.tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
        <p className="text-sm font-medium text-[#1d1d1f]">{payload.advice}</p>
      </div>
    </div>
  );
}

function Macro({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wide text-[#86868b]">{label}</p>
      <p className="font-semibold tabular-nums text-[#1d1d1f]">{value}</p>
    </div>
  );
}
