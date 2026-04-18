"use client";

import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Bar,
  BarChart,
  CartesianGrid,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { DailyLog } from "@/lib/types";

/** Navy-to-sky blues for dashboard charts (distinct, accessible) */
const BLUE = {
  /** deep navy — protein */
  navy: "hsl(222 47% 31%)",
  /** saturated blue — carbs / primary bars */
  primary: "hsl(221 83% 53%)",
  /** sky — fat */
  sky: "hsl(199 89% 48%)",
  /** meal bar fill */
  bar: "hsl(217 91% 58%)",
  /** grid lines */
  grid: "hsl(214 32% 88%)",
} as const;

const MACRO_COLORS = {
  protein: BLUE.navy,
  carbs: BLUE.primary,
  fat: BLUE.sky,
};

type Props = {
  dailyLog: DailyLog;
};

export function MacroCharts({ dailyLog }: Props) {
  const { totalProtein, totalCarbs, totalFat, meals } = dailyLog;

  const macroCalories = {
    protein: totalProtein * 4,
    carbs: totalCarbs * 4,
    fat: totalFat * 9,
  };

  const pieData = [
    { name: "Protein", value: macroCalories.protein, key: "protein" as const },
    { name: "Carbs", value: macroCalories.carbs, key: "carbs" as const },
    { name: "Fat", value: macroCalories.fat, key: "fat" as const },
  ];

  const barData = [...meals].map((m, i) => ({
    name: `M${i + 1}`,
    full: m.name.slice(0, 18) + (m.name.length > 18 ? "…" : ""),
    kcal: m.calories,
  }));

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="border-border/60 shadow-sm lg:col-span-1">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Macro split</CardTitle>
          <CardDescription>Calories from each macro today</CardDescription>
        </CardHeader>
        <CardContent className="h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={pieData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={52}
                outerRadius={78}
                paddingAngle={3}
              >
                {pieData.map((e) => (
                  <Cell
                    key={e.key}
                    fill={MACRO_COLORS[e.key]}
                    stroke="var(--background)"
                    strokeWidth={2}
                  />
                ))}
              </Pie>
              <Tooltip
                formatter={(v) => [`${Math.round(Number(v ?? 0))} kcal`, ""]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid var(--border)",
                  background: "var(--popover)",
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="mt-2 flex flex-wrap justify-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: MACRO_COLORS.protein }}
              />
              P {Math.round(totalProtein)}g
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: MACRO_COLORS.carbs }}
              />
              C {Math.round(totalCarbs)}g
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: MACRO_COLORS.fat }}
              />
              F {Math.round(totalFat)}g
            </span>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/60 shadow-sm lg:col-span-2">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Meal energy</CardTitle>
          <CardDescription>Calories per logged meal (chronological)</CardDescription>
        </CardHeader>
        <CardContent className="h-[260px]">
          {barData.length === 0 ? (
            <p className="flex h-full items-center justify-center text-sm text-muted-foreground">
              Log a meal in Messages to see bars here.
            </p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 8, right: 8, left: 0, bottom: 32 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={BLUE.grid}
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: "hsl(215 16% 47%)" }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "hsl(215 16% 47%)" }}
                  tickLine={false}
                  axisLine={false}
                  width={40}
                />
                <Tooltip
                  labelFormatter={(_, payload) => {
                    const row = payload as unknown as
                      | { payload?: { full?: string } }[]
                      | undefined;
                    return row?.[0]?.payload?.full ?? "";
                  }}
                  formatter={(v) => [`${Number(v ?? 0)} kcal`, ""]}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid var(--border)",
                    background: "var(--popover)",
                  }}
                />
                <Bar
                  dataKey="kcal"
                  radius={[6, 6, 0, 0]}
                  fill={BLUE.bar}
                  maxBarSize={48}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
