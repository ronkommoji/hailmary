"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useHailMary, uid } from "@/lib/hailmary-context";
import { GOAL_CALORIES } from "@/lib/nutrition";
import {
  activityLabel,
  defaultUserProfile,
  parseActivityFromText,
  parseGoalFromText,
  parsePersonalityPresetFromText,
  personalityLabel,
  type UserProfile,
} from "@/lib/profile";
import type { AssistantPayload, ChatMode, Goal, MealEntry } from "@/lib/types";

type SetupPhase =
  | "idle"
  | "name"
  | "goal"
  | "weight"
  | "activity"
  | "personality"
  | "personality_notes"
  | "preview";

type ChatMessage =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; payload: AssistantPayload }
  | { id: string; role: "error"; text: string }
  | { id: string; role: "assistant_text"; text: string };

function parseWeightLbs(s: string): number | null {
  const t = s.trim().toLowerCase();
  const kg = /(\d+(?:\.\d+)?)\s*kg/.exec(t);
  if (kg) return Math.round(parseFloat(kg[1]) * 2.20462);
  const lb = /(\d+(?:\.\d+)?)\s*(lb|lbs)?/.exec(t);
  if (lb) return Math.round(parseFloat(lb[1]));
  const n = parseFloat(t.replace(/[^\d.]/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n < 90 && /kg/.test(t)) return Math.round(n * 2.20462);
  return Math.round(n);
}

function goalLabel(g: Goal): string {
  if (g === "cut") return "Cut";
  if (g === "bulk") return "Bulk";
  return "Maintain";
}

export default function MessagesPage() {
  const router = useRouter();
  const {
    profile,
    dailyLog,
    appendMeal,
    completeOnboarding,
    hydrated,
  } = useHailMary();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [setupPhase, setSetupPhase] = useState<SetupPhase>("idle");
  const [draft, setDraft] = useState<Partial<UserProfile>>({});

  const bottomRef = useRef<HTMLDivElement>(null);

  const goal = profile.onboardingComplete ? profile.goal : draft.goal ?? "maintain";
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

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, setupPhase]);

  const pushAssistantText = useCallback((text: string) => {
    setMessages((m) => [...m, { id: uid(), role: "assistant_text", text }]);
  }, []);

  const appendMealFromAnalysis = useCallback(
    (payload: Extract<AssistantPayload, { type: "meal_analysis" }>) => {
      if (payload.should_log === false) return;
      const entry: MealEntry = {
        id: uid(),
        name: payload.meal_name,
        calories: Math.round(payload.estimated_calories),
        protein: Math.round(payload.protein_g * 10) / 10,
        carbs: Math.round(payload.carbs_g * 10) / 10,
        fat: Math.round(payload.fat_g * 10) / 10,
        timestamp: new Date().toISOString(),
        source: "text",
      };
      appendMeal(entry);
    },
    [appendMeal],
  );

  const advanceSetup = useCallback(
    (text: string, phase: SetupPhase) => {
      const t = text.trim();
      if (phase === "name") {
        const name = t.slice(0, 48) || "friend";
        setDraft((d) => ({ ...d, displayName: name }));
        setSetupPhase("goal");
        pushAssistantText(
          `Love it — hi ${name}. Are we cutting, maintaining, or bulking? (Say cut, maintain, or bulk.)`,
        );
        return true;
      }
      if (phase === "goal") {
        const g = parseGoalFromText(t);
        if (!g) {
          pushAssistantText(
            "Didn’t catch that — reply with **cut**, **maintain**, or **bulk**.",
          );
          return true;
        }
        setDraft((d) => ({ ...d, goal: g }));
        setSetupPhase("weight");
        pushAssistantText(
          `Got it — ${goalLabel(g)}. Rough weight? (lbs is fine, or say e.g. 80 kg.)`,
        );
        return true;
      }
      if (phase === "weight") {
        const w = parseWeightLbs(t);
        if (!w || w < 60 || w > 500) {
          pushAssistantText("Hmm, need a number between ~60–500 lbs (or kg). Try again?");
          return true;
        }
        setDraft((d) => ({ ...d, weightLbs: w }));
        setSetupPhase("activity");
        pushAssistantText(
          "How active is your typical week? Reply: **sedentary**, **light**, **moderate**, **active**, or **athlete**.",
        );
        return true;
      }
      if (phase === "activity") {
        const a = parseActivityFromText(t);
        if (!a) {
          pushAssistantText(
            "Pick one word: sedentary, light, moderate, active, or athlete.",
          );
          return true;
        }
        setDraft((d) => ({ ...d, activity: a }));
        setSetupPhase("personality");
        pushAssistantText(
          "Last fun bit: pick your coach vibe — **1** Coach · **2** Cheerleader · **3** Scientist · **4** Blunt · **5** Warm · **6** Custom (you’ll describe it next).",
        );
        return true;
      }
      if (phase === "personality") {
        const preset = parsePersonalityPresetFromText(t);
        if (!preset) {
          pushAssistantText("Reply with a number 1–6 (or say coach, cheerleader, etc.).");
          return true;
        }
        setDraft((d) => ({ ...d, personalityPreset: preset }));
        if (preset === "custom") {
          setSetupPhase("personality_notes");
          pushAssistantText(
            "Tell me how you want me to sound — 1–2 sentences. (Sarcastic? Soft? Sports analogies?)",
          );
        } else {
          setSetupPhase("preview");
          pushAssistantText(
            "Here’s the snapshot — approve when it feels right, or say /setup to restart.",
          );
        }
        return true;
      }
      if (phase === "personality_notes") {
        setDraft((d) => ({ ...d, personalityNotes: t.slice(0, 400) }));
        setSetupPhase("preview");
        pushAssistantText(
          "Here’s the snapshot — approve when it feels right, or say /setup to restart.",
        );
        return true;
      }
      return false;
    },
    [pushAssistantText],
  );

  const handleSetupCommand = useCallback(() => {
    setDraft({});
    setSetupPhase("name");
    pushAssistantText(
      "I’m HailMary — what should I call you? (First name is perfect.)",
    );
  }, [pushAssistantText]);

  const buildPreviewProfile = useCallback((): UserProfile => {
    const base = defaultUserProfile();
    return {
      ...base,
      ...draft,
      displayName: draft.displayName?.trim() || "friend",
      weightLbs: draft.weightLbs ?? 170,
      goal: draft.goal ?? "maintain",
      activity: draft.activity ?? "moderate",
      personalityPreset: draft.personalityPreset ?? "coach",
      personalityNotes: draft.personalityNotes ?? "",
      onboardingComplete: false,
      timezone: draft.timezone ?? base.timezone,
      phone: draft.phone ?? base.phone ?? "",
    };
  }, [draft]);

  const approveSetup = useCallback(() => {
    const p = buildPreviewProfile();
    completeOnboarding({ ...p, onboardingComplete: true });
    setSetupPhase("idle");
    setDraft({});
    pushAssistantText(
      "You’re in. Opening your dashboard — chat here anytime for advice, questions, or meal logs.",
    );
    router.push("/dashboard");
  }, [buildPreviewProfile, completeOnboarding, pushAssistantText, router]);

  const sendChat = useCallback(
    async (mode: ChatMode, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const lower = trimmed.toLowerCase();
      if (setupPhase === "idle" && (lower === "/setup" || lower === "setup")) {
        setMessages((m) => [...m, { id: uid(), role: "user", text: trimmed }]);
        handleSetupCommand();
        setInput("");
        return;
      }

      if (setupPhase !== "idle" && setupPhase !== "preview") {
        setMessages((m) => [...m, { id: uid(), role: "user", text: trimmed }]);
        setInput("");
        if (lower === "/setup" || lower === "setup") {
          handleSetupCommand();
          return;
        }
        advanceSetup(trimmed, setupPhase);
        return;
      }

      if (setupPhase === "preview") {
        setMessages((m) => [...m, { id: uid(), role: "user", text: trimmed }]);
        setInput("");
        if (/^(yes|y|approve|looks good|lock it|confirm)/i.test(trimmed)) {
          approveSetup();
        } else if (/^\/setup|^setup$/i.test(trimmed)) {
          handleSetupCommand();
        } else {
          pushAssistantText('Tap **Approve plan** or say "yes" — or `/setup` to restart.');
        }
        return;
      }

      setMessages((m) => [...m, { id: uid(), role: "user", text: trimmed }]);
      setInput("");
      setLoading(true);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: trimmed,
            mode,
            goal: profile.onboardingComplete ? profile.goal : goal,
            dailyContext,
            imageBase64: null,
            imageMediaType: null,
            personality: profile.onboardingComplete
              ? {
                  displayName: profile.displayName,
                  preset: personalityLabel(profile.personalityPreset),
                  notes: profile.personalityNotes || undefined,
                }
              : {
                  preset: "Friendly default (finish /setup to personalize)",
                },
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
          appendMealFromAnalysis(data);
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
    [
      setupPhase,
      advanceSetup,
      dailyContext,
      goal,
      profile,
      appendMealFromAnalysis,
      handleSetupCommand,
      approveSetup,
      pushAssistantText,
    ],
  );

  if (!hydrated) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        Loading…
      </div>
    );
  }

  const preview = setupPhase === "preview" ? buildPreviewProfile() : null;

  return (
    <div className="flex flex-1 flex-col bg-muted/40">
      <div className="border-b bg-card px-4 py-4 shadow-sm">
        <div className="mx-auto flex max-w-3xl items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-950 via-blue-900 to-slate-950 text-sm font-bold text-white shadow-sm">
            H
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold tracking-tight">Assistant</h1>
            <p className="text-sm text-muted-foreground">
              Chat with HailMary — log meals, ask questions, run{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                /setup
              </code>{" "}
              anytime.
              {profile.onboardingComplete ? (
                <span className="text-foreground"> Profile saved.</span>
              ) : (
                <span> Not personalized yet.</span>
              )}
            </p>
          </div>
        </div>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-6">
          {!profile.onboardingComplete && setupPhase === "idle" && messages.length === 0 && (
            <Card className="border-blue-200/80 bg-blue-50/60 shadow-sm dark:border-blue-900/50 dark:bg-blue-950/30">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Welcome</CardTitle>
                <CardDescription className="text-pretty">
                  Describe meals, ask for advice, or learn as you go. Start with{" "}
                  <span className="font-mono font-medium text-foreground">/setup</span> so we
                  capture your name, goals, weight, and coach personality.
                </CardDescription>
              </CardHeader>
            </Card>
          )}

          {messages.map((msg) => {
            if (msg.role === "user") {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-lg rounded-br-sm border border-primary/15 bg-primary px-4 py-2.5 text-[15px] leading-relaxed text-primary-foreground shadow-sm">
                    {msg.text}
                  </div>
                </div>
              );
            }
            if (msg.role === "error") {
              return (
                <div
                  key={msg.id}
                  className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                >
                  {msg.text}
                </div>
              );
            }
            if (msg.role === "assistant_text") {
              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="max-w-[88%] rounded-lg rounded-bl-sm border bg-card px-4 py-3 text-[15px] leading-relaxed text-foreground shadow-sm">
                    <MessageText text={msg.text} />
                  </div>
                </div>
              );
            }
            return <AssistantBubble key={msg.id} payload={msg.payload} />;
          })}

          {loading && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="inline-flex gap-1">
                <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.2s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.1s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground" />
              </span>
              HailMary is typing…
            </div>
          )}

          {preview && (
            <Card className="border-border shadow-md">
              <CardHeader>
                <CardTitle className="text-lg">Your plan preview</CardTitle>
                <CardDescription>
                  Targets use demo bands — you can refine anytime in chat.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/40 p-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Name
                    </p>
                    <p className="font-medium">{preview.displayName}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Weight
                    </p>
                    <p className="font-medium tabular-nums">{preview.weightLbs} lb</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Goal
                    </p>
                    <p className="font-medium">{goalLabel(preview.goal)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Activity
                    </p>
                    <p className="font-medium">{activityLabel(preview.activity)}</p>
                  </div>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Coach vibe
                  </p>
                  <p className="font-medium">{personalityLabel(preview.personalityPreset)}</p>
                  {preview.personalityNotes ? (
                    <p className="mt-1 text-muted-foreground">“{preview.personalityNotes}”</p>
                  ) : null}
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Calorie band (demo)
                  </p>
                  <p className="text-lg font-semibold tabular-nums">
                    {GOAL_CALORIES[preview.goal]} kcal / day
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button type="button" className="flex-1" onClick={approveSetup}>
                    Approve plan
                  </Button>
                  <Button type="button" variant="secondary" onClick={handleSetupCommand}>
                    Start over
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      <div className="border-t bg-card p-4 shadow-[0_-4px_24px_-8px_rgba(0,0,0,0.08)]">
        <div className="mx-auto max-w-3xl space-y-3">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Quick sends
          </p>
          <div className="flex flex-wrap gap-2">
            <QuickChip
              label="Log: lunch"
              onClick={() => void sendChat("meal_analysis", "I had grilled salmon, rice, and broccoli for lunch.")}
              disabled={loading || setupPhase !== "idle"}
            />
            <QuickChip
              label="Advice"
              onClick={() =>
                void sendChat(
                  "general",
                  "Give me one practical tip for hitting protein today without boring food.",
                )
              }
              disabled={loading || setupPhase !== "idle"}
            />
            <QuickChip
              label="Teach me"
              onClick={() =>
                void sendChat(
                  "general",
                  "Explain energy balance in plain English — short and memorable.",
                )
              }
              disabled={loading || setupPhase !== "idle"}
            />
            <QuickChip
              label="How am I?"
              onClick={() =>
                void sendChat(
                  "general",
                  `How am I doing today? I'm at ${Math.round(dailyLog.totalCalories)} kcal of about ${calorieTarget}.`,
                )
              }
              disabled={loading || setupPhase !== "idle"}
            />
          </div>

          <div className="flex gap-2">
            <Input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendChat("meal_analysis", input);
                }
              }}
              placeholder={
                setupPhase !== "idle"
                  ? "Reply to setup…"
                  : "Type a meal, question, or /setup…"
              }
              className="h-11 min-w-0 flex-1 text-[15px]"
            />
            <Button
              type="button"
              disabled={loading || !input.trim()}
              onClick={() => void sendChat("meal_analysis", input)}
              className="h-11 shrink-0 px-6"
            >
              Send
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function MessageText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <span className="whitespace-pre-wrap">
      {parts.map((part, i) => {
        const m = /^\*\*([^*]+)\*\*$/.exec(part);
        if (m) {
          return (
            <strong key={i} className="font-semibold text-blue-900 dark:text-blue-300">
              {m[1]}
            </strong>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </span>
  );
}

function QuickChip({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled}
      onClick={onClick}
      className="h-8 rounded-md text-xs font-medium"
    >
      {label}
    </Button>
  );
}

function AssistantBubble({ payload }: { payload: AssistantPayload }) {
  if (payload.type === "meal_analysis") {
    return (
      <div className="flex justify-start">
        <div className="max-w-[90%] space-y-2">
          <div className="rounded-lg rounded-bl-sm border bg-card p-4 text-foreground shadow-sm">
            <div className="mb-2 flex items-start justify-between gap-2">
              <h3 className="font-semibold">{payload.meal_name}</h3>
              <span className="shrink-0 rounded-full border bg-muted px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                {payload.confidence}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <Macro label="Cal" value={`${Math.round(payload.estimated_calories)}`} />
              <Macro label="P" value={`${Math.round(payload.protein_g)}g`} />
              <Macro label="C" value={`${Math.round(payload.carbs_g)}g`} />
              <Macro label="F" value={`${Math.round(payload.fat_g)}g`} />
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{payload.advice}</p>
          </div>
        </div>
      </div>
    );
  }

  if (payload.type === "recommendation") {
    return (
      <div className="flex justify-start">
        <div className="max-w-[90%] rounded-lg rounded-bl-sm border border-blue-200 bg-blue-50/90 p-4 text-slate-950 shadow-sm dark:border-blue-900 dark:bg-blue-950/50 dark:text-slate-50">
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-blue-900/90 dark:text-blue-300/90">
            Pick · {payload.goal}
          </p>
          <p className="font-semibold">{payload.best_option}</p>
          <p className="mt-1 text-sm text-slate-800/90 dark:text-slate-100/90">
            Alt: {payload.alternative_option}
          </p>
          <p className="mt-2 text-sm leading-relaxed">{payload.reasoning}</p>
          <p className="mt-2 text-sm">{payload.advice}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start">
      <div className="max-w-[90%] space-y-2 rounded-lg rounded-bl-sm border bg-card p-4 shadow-sm">
        {payload.title && <h3 className="font-semibold">{payload.title}</h3>}
        <p className="text-sm leading-relaxed text-muted-foreground">{payload.summary}</p>
        {payload.tips && payload.tips.length > 0 && (
          <ul className="list-inside list-disc space-y-1 text-sm text-muted-foreground">
            {payload.tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
        <p className="text-sm font-medium text-foreground">{payload.advice}</p>
      </div>
    </div>
  );
}

function Macro({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="font-semibold tabular-nums">{value}</p>
    </div>
  );
}
