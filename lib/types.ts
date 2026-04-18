export type Goal = "cut" | "maintain" | "bulk";

export type MealEntry = {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  timestamp: string;
  source: "image" | "text" | "imessage";
};

export type DailyLog = {
  meals: MealEntry[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
};

export type ChatMode = "meal_analysis" | "recommendation" | "general";

export type MealAnalysisResponse = {
  type: "meal_analysis";
  meal_name: string;
  estimated_calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  confidence: "low" | "medium" | "high";
  advice: string;
  /** When true or omitted and this is a food log flow, client adds to daily log */
  should_log?: boolean;
};

export type RecommendationResponse = {
  type: "recommendation";
  goal: string;
  best_option: string;
  alternative_option: string;
  reasoning: string;
  advice: string;
};

export type GeneralResponse = {
  type: "general";
  title?: string;
  summary: string;
  tips?: string[];
  advice: string;
};

export type AssistantPayload =
  | MealAnalysisResponse
  | RecommendationResponse
  | GeneralResponse;
