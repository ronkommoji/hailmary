import type { DailyLog, Goal, MealEntry } from "./types";

export const GOAL_CALORIES: Record<Goal, number> = {
  cut: 1800,
  maintain: 2200,
  bulk: 2800,
};

export function emptyDailyLog(): DailyLog {
  return {
    meals: [],
    totalCalories: 0,
    totalProtein: 0,
    totalCarbs: 0,
    totalFat: 0,
  };
}

export function recomputeTotals(meals: MealEntry[]): Omit<DailyLog, "meals"> {
  return meals.reduce(
    (acc, m) => ({
      totalCalories: acc.totalCalories + m.calories,
      totalProtein: acc.totalProtein + m.protein,
      totalCarbs: acc.totalCarbs + m.carbs,
      totalFat: acc.totalFat + m.fat,
    }),
    { totalCalories: 0, totalProtein: 0, totalCarbs: 0, totalFat: 0 },
  );
}

export function buildDailyLog(meals: MealEntry[]): DailyLog {
  const totals = recomputeTotals(meals);
  return { meals, ...totals };
}
