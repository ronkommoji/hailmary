import Anthropic from "@anthropic-ai/sdk";
import type { ContentBlockParam } from "@anthropic-ai/sdk/resources/messages/messages";
import { normalizeImageForVision } from "@/lib/normalize-image-for-vision";
import type { AssistantPayload, ChatMode, Goal } from "@/lib/types";

/** Default: Claude Sonnet 4.6 (see https://docs.anthropic.com/en/docs/about-claude/models) */
const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6";

export type AgentPersonality = {
  displayName?: string;
  preset?: string;
  notes?: string;
};

function personalityBlock(p: AgentPersonality | undefined): string {
  if (!p?.preset && !p?.notes && !p?.displayName) {
    return "Voice: friendly, concise, lightly witty — like a sharp friend who actually reads labels.";
  }
  const name = p.displayName?.trim()
    ? ` The user's name is ${p.displayName.trim()}.`
    : "";
  const preset = p.preset?.trim()
    ? ` Personality preset: ${p.preset.trim()}. Lean into that vibe in tone (not in JSON structure).`
    : "";
  const notes = p.notes?.trim()
    ? ` Extra style notes from the user: ${p.notes.trim()}`
    : "";
  return `Voice & character:${name}${preset}${notes}

Stay in character for any human-readable strings (advice, reasoning, summaries). JSON field names stay English.`;
}

export function buildSystemPrompt(
  mode: ChatMode,
  goal: Goal,
  daily: {
    totalCalories: number;
    totalProtein: number;
    totalCarbs: number;
    totalFat: number;
    mealCount: number;
  },
  personality?: AgentPersonality,
): string {
  const goalLine =
    goal === "cut"
      ? "cut (calorie deficit, prioritize protein, moderate carbs)"
      : goal === "bulk"
        ? "bulk (calorie surplus, prioritize protein and overall calories)"
        : "maintain (balanced intake)";

  const dailyBlock = `Today's running totals so far: ${daily.totalCalories} kcal, protein ${daily.totalProtein}g, carbs ${daily.totalCarbs}g, fat ${daily.totalFat}g, meals logged: ${daily.mealCount}. User goal: ${goalLine}.`;

  const voice = personalityBlock(personality);

  const base = `You are HailMary, an AI nutrition assistant for a demo app.

${voice}

Your job is to help users:
1. Estimate calories and macros from food photos or text descriptions
2. Recommend smarter eating options based on a user's goal
3. Answer questions, teach concepts, and coach without being preachy

Rules:
- Always estimate nutrition in a reasonable, clearly approximate way
- Never claim medical certainty
- If the image or meal is unclear, make a best-effort estimate and set confidence to low
- Respond with valid JSON only — no markdown fences, no prose outside JSON
- Keep advice short and useful (but let personality show in "advice" and "summary" strings)
- Prioritize protein-aware suggestions when relevant
- Assume common goals are cut, maintain, or bulk
- Do not give medical advice
- ${dailyBlock}`;

  if (mode === "meal_analysis") {
    return `${base}

For this request, output ONLY a single JSON object with this exact shape:
{
  "type": "meal_analysis",
  "meal_name": string,
  "estimated_calories": number,
  "protein_g": number,
  "carbs_g": number,
  "fat_g": number,
  "confidence": "low" | "medium" | "high",
  "advice": string,
  "should_log": boolean
}

Set should_log to true when the user is describing food they ate or a meal in a photo to log. Set should_log to false only if they are clearly not asking to estimate/log food (rare in this mode).`;
  }

  if (mode === "recommendation") {
    return `${base}

For this request, output ONLY a single JSON object with this exact shape:
{
  "type": "recommendation",
  "goal": string,
  "best_option": string,
  "alternative_option": string,
  "reasoning": string,
  "advice": string
}

Identify visible snack options when possible. Match recommendations to the user's stated preference in their message (e.g. high protein, lower calorie).`;
  }

  return `${base}

For this request, output ONLY a single JSON object with this exact shape:
{
  "type": "general",
  "title": string (optional),
  "summary": string,
  "tips": string[] (optional, max 4 short items),
  "advice": string
}

Use the running totals to answer questions like "how am I doing today" or evening meal suggestions. Be specific and practical.`;
}

function extractJson(text: string): string {
  const trimmed = text.trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)```$/m.exec(trimmed);
  if (fence) return fence[1].trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start !== -1 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

function parsePayload(raw: string): AssistantPayload {
  const parsed = JSON.parse(raw) as AssistantPayload;
  if (
    parsed &&
    typeof parsed === "object" &&
    "type" in parsed &&
    (parsed.type === "meal_analysis" ||
      parsed.type === "recommendation" ||
      parsed.type === "general")
  ) {
    return parsed;
  }
  throw new Error("Invalid assistant payload shape");
}

export type RunNutritionAgentParams = {
  message: string;
  mode?: ChatMode;
  goal?: Goal;
  imageBase64?: string | null;
  imageMediaType?: string | null;
  dailyContext?: {
    totalCalories?: number;
    totalProtein?: number;
    totalCarbs?: number;
    totalFat?: number;
    mealCount?: number;
  };
  personality?: AgentPersonality;
};

export async function runNutritionAgent(
  params: RunNutritionAgentParams,
): Promise<AssistantPayload> {
  const message = (params.message ?? "").trim();
  const mode: ChatMode = params.mode ?? "general";
  const goal: Goal = params.goal ?? "maintain";
  const daily = {
    totalCalories: params.dailyContext?.totalCalories ?? 0,
    totalProtein: params.dailyContext?.totalProtein ?? 0,
    totalCarbs: params.dailyContext?.totalCarbs ?? 0,
    totalFat: params.dailyContext?.totalFat ?? 0,
    mealCount: params.dailyContext?.mealCount ?? 0,
  };

  if (!message && !params.imageBase64) {
    throw new Error("Send a message and/or an image.");
  }

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const system = buildSystemPrompt(mode, goal, daily, params.personality);

  const userText =
    message ||
    (mode === "recommendation"
      ? "Recommend the best option from this image for my goal."
      : mode === "meal_analysis"
        ? "Estimate nutrition for this food image."
        : "Help me with nutrition guidance.");

  const content: ContentBlockParam[] = [];

  if (params.imageBase64) {
    const normalized = await normalizeImageForVision(
      params.imageBase64,
      params.imageMediaType ?? null,
    );
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: normalized.mediaType,
        data: normalized.base64,
      },
    });
  }

  content.push({ type: "text", text: userText });

  const res = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 1024,
    system,
    messages: [{ role: "user", content }],
  });

  const textBlock = res.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("No text response from model.");
  }

  const jsonStr = extractJson(textBlock.text);
  return parsePayload(jsonStr);
}
