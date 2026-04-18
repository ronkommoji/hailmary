import { NextRequest, NextResponse } from "next/server";
import { normalizePhoneE164 } from "@/lib/phone";
import {
  appendMeal,
  deleteMeal,
  listMealsInRange,
} from "@/lib/meal-repository";
import { getSyncSecret, verifySyncRequest } from "@/lib/sync-auth";
import type { MealEntry } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  if (!getSyncSecret()) {
    return NextResponse.json(
      { error: "Missing HAILMARY_SYNC_SECRET on the server." },
      { status: 503 },
    );
  }
  if (!verifySyncRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const phone = req.nextUrl.searchParams.get("phone");
  const from = req.nextUrl.searchParams.get("from");
  const to = req.nextUrl.searchParams.get("to");
  if (!phone || !from || !to) {
    return NextResponse.json(
      { error: "Missing phone, from, or to query params (ISO timestamps)." },
      { status: 400 },
    );
  }

  try {
    const meals = await listMealsInRange(
      normalizePhoneE164(phone),
      from,
      to,
    );
    return NextResponse.json({ ok: true, meals });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!getSyncSecret()) {
    return NextResponse.json(
      { error: "Missing HAILMARY_SYNC_SECRET on the server." },
      { status: 503 },
    );
  }
  if (!verifySyncRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { phone?: string; meal?: MealEntry };
  try {
    body = (await req.json()) as { phone?: string; meal?: MealEntry };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const phone = body.phone ? normalizePhoneE164(body.phone) : "";
  const meal = body.meal;
  if (!phone || !meal?.id || !meal.name) {
    return NextResponse.json(
      { error: "Missing phone or meal fields." },
      { status: 400 },
    );
  }

  try {
    await appendMeal(phone, meal);
    return NextResponse.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!getSyncSecret()) {
    return NextResponse.json(
      { error: "Missing HAILMARY_SYNC_SECRET on the server." },
      { status: 503 },
    );
  }
  if (!verifySyncRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const phone = req.nextUrl.searchParams.get("phone");
  const mealId = req.nextUrl.searchParams.get("mealId");
  if (!phone || !mealId) {
    return NextResponse.json(
      { error: "Missing phone or mealId query params." },
      { status: 400 },
    );
  }

  try {
    await deleteMeal(normalizePhoneE164(phone), mealId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
