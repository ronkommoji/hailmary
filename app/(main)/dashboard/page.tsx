"use client";

import { Activity, Flame, Utensils } from "lucide-react";
import { MacroCharts } from "@/components/dashboard/macro-charts";
import { SmsSettingsCard } from "@/components/dashboard/sms-settings";
import { TodayCalendarCard } from "@/components/dashboard/today-calendar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useHailMary } from "@/lib/hailmary-context";
import { GOAL_CALORIES } from "@/lib/nutrition";
import {
  activityLabel,
  personalityLabel,
} from "@/lib/profile";
import type { Goal } from "@/lib/types";

function goalLabel(g: Goal): string {
  if (g === "cut") return "Cut";
  if (g === "bulk") return "Bulk";
  return "Maintain";
}

function formatMealTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function DashboardPage() {
  const { profile, dailyLog, removeMealById, resetDay, hydrated } = useHailMary();

  const goal = profile.onboardingComplete ? profile.goal : "maintain";
  const calorieTarget = GOAL_CALORIES[goal];
  const pct = Math.min(
    100,
    calorieTarget > 0 ? (dailyLog.totalCalories / calorieTarget) * 100 : 0,
  );

  if (!hydrated) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        Loading…
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            Dashboard
          </h1>
          <p className="text-muted-foreground">
            {profile.onboardingComplete && profile.displayName
              ? `${profile.displayName}, here's your day at a glance.`
              : "Log meals in Messages — numbers land here in real time."}
          </p>
        </div>
        {profile.onboardingComplete && (
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary" className="font-normal">
              {goalLabel(profile.goal)}
            </Badge>
            <Badge variant="outline" className="font-normal">
              {activityLabel(profile.activity)}
            </Badge>
            <Badge variant="outline" className="font-normal">
              {personalityLabel(profile.personalityPreset)}
            </Badge>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-border/60 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Calories</CardTitle>
            <Flame className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums">
              {Math.round(dailyLog.totalCalories)}
              <span className="text-lg font-normal text-muted-foreground">
                {" "}
                / {calorieTarget}
              </span>
            </p>
            <Progress
              className="mt-3 h-2 [&_[data-slot=progress-indicator]]:bg-blue-600 dark:[&_[data-slot=progress-indicator]]:bg-blue-500"
              value={pct}
            />
            <p className="mt-2 text-xs text-muted-foreground">
              {pct >= 95 ? "You're at or near budget." : "Room left in your target band."}
            </p>
          </CardContent>
        </Card>
        <Card className="border-border/60 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Protein</CardTitle>
            <Activity className="h-4 w-4 text-blue-950 dark:text-blue-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums">
              {Math.round(dailyLog.totalProtein)}g
            </p>
            <p className="text-xs text-muted-foreground">Logged today</p>
          </CardContent>
        </Card>
        <Card className="border-border/60 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Carbs</CardTitle>
            <Utensils className="h-4 w-4 text-sky-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums">
              {Math.round(dailyLog.totalCarbs)}g
            </p>
            <p className="text-xs text-muted-foreground">Logged today</p>
          </CardContent>
        </Card>
        <Card className="border-border/60 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Fat</CardTitle>
            <Utensils className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums">
              {Math.round(dailyLog.totalFat)}g
            </p>
            <p className="text-xs text-muted-foreground">Logged today</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <TodayCalendarCard />
        <SmsSettingsCard />
      </div>

      <MacroCharts dailyLog={dailyLog} />

      <Card className="border-border/60 shadow-sm">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Today&apos;s log</CardTitle>
            <p className="text-sm text-muted-foreground">
              Every meal you text in shows up here with macros.
            </p>
          </div>
          <button
            type="button"
            onClick={resetDay}
            className="text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Clear day
          </button>
        </CardHeader>
        <CardContent>
          {dailyLog.meals.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nothing yet. Open Messages and describe what you ate — we&apos;ll estimate and
              chart it.
            </p>
          ) : (
            <ul className="max-h-[min(50vh,400px)] space-y-2 overflow-y-auto pr-1">
              {[...dailyLog.meals].reverse().map((m) => (
                <li
                  key={m.id}
                  className="flex items-start justify-between gap-3 rounded-xl border bg-muted/40 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium">{m.name}</p>
                      <Badge variant="outline" className="text-[10px] uppercase">
                        {m.source === "imessage" ? "SMS" : "Text"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{formatMealTime(m.timestamp)}</p>
                    <p className="mt-1 text-sm tabular-nums text-muted-foreground">
                      {m.calories} kcal · P {m.protein}g · C {m.carbs}g · F {m.fat}g
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeMealById(m.id)}
                    className="shrink-0 text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
