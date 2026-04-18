import { NextResponse } from "next/server";
import { runNutritionAgent } from "@/lib/nutrition-agent";
import type { ChatMode, Goal } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: "Missing ANTHROPIC_API_KEY on the server." },
      { status: 500 },
    );
  }

  let body: {
    message?: string;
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
    personality?: {
      displayName?: string;
      preset?: string;
      notes?: string;
    };
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const message = (body.message ?? "").trim();
  const mode: ChatMode = body.mode ?? "general";
  const goal: Goal = body.goal ?? "maintain";
  const daily = {
    totalCalories: body.dailyContext?.totalCalories ?? 0,
    totalProtein: body.dailyContext?.totalProtein ?? 0,
    totalCarbs: body.dailyContext?.totalCarbs ?? 0,
    totalFat: body.dailyContext?.totalFat ?? 0,
    mealCount: body.dailyContext?.mealCount ?? 0,
  };

  if (!message && !body.imageBase64) {
    return NextResponse.json(
      { error: "Send a message and/or an image." },
      { status: 400 },
    );
  }

  try {
    const data = await runNutritionAgent({
      message,
      mode,
      goal,
      imageBase64: body.imageBase64 ?? null,
      imageMediaType: body.imageMediaType ?? null,
      dailyContext: daily,
      personality: body.personality,
    });
    return NextResponse.json({ ok: true, data });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    const status = msg === "Send a message and/or an image." ? 400 : 502;
    return NextResponse.json({ error: msg }, { status });
  }
}
