import type { AssistantPayload } from "@/lib/types";

const MAX_SMS_CHARS = 4000;

/** Turn structured assistant output into a plain-text reply for iMessage/SMS. */
export function formatAssistantPayloadForSms(data: AssistantPayload): string {
  let text: string;
  if (data.type === "meal_analysis") {
    text = [
      `🍽 ${data.meal_name}`,
      `~${data.estimated_calories} kcal · P ${data.protein_g}g / C ${data.carbs_g}g / F ${data.fat_g}g`,
      `Confidence: ${data.confidence}`,
      data.advice,
    ].join("\n");
  } else if (data.type === "recommendation") {
    text = [
      `Goal: ${data.goal}`,
      `Best: ${data.best_option}`,
      `Alt: ${data.alternative_option}`,
      data.reasoning,
      data.advice,
    ].join("\n");
  } else {
    const lines = [data.title, data.summary, ...(data.tips ?? []), data.advice].filter(
      Boolean,
    ) as string[];
    text = lines.join("\n");
  }
  if (text.length > MAX_SMS_CHARS) {
    return `${text.slice(0, MAX_SMS_CHARS - 1)}…`;
  }
  return text;
}
