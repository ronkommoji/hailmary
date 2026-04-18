import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { runNutritionAgent } from "@/lib/nutrition-agent";
import { normalizePhoneE164 } from "@/lib/phone";
import { formatAssistantPayloadForSms } from "@/lib/sms-format";
import {
  sendblueSendMessage,
  type SendblueInboundMessage,
} from "@/lib/sendblue";
import { createSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/admin";

export const runtime = "nodejs";

function debugWebhook(message: string, extra?: Record<string, unknown>) {
  if (process.env.SENDBLUE_DEBUG_WEBHOOK === "1" || process.env.NODE_ENV === "development") {
    console.log(`[sendblue webhook] ${message}`, extra ?? "");
  }
}

/** Best-effort dedupe for warm server instances (Sendblue may retry). */
const processedHandles = new Set<string>();
const MAX_HANDLES = 5000;

function rememberHandle(handle: string | undefined): boolean {
  if (!handle) return true;
  if (processedHandles.has(handle)) return false;
  processedHandles.add(handle);
  if (processedHandles.size > MAX_HANDLES) {
    processedHandles.clear();
  }
  return true;
}

function verifyWebhookToken(req: NextRequest): boolean {
  const expected = process.env.SENDBLUE_WEBHOOK_TOKEN;
  if (!expected) return true;
  const q = req.nextUrl.searchParams.get("token");
  const auth = req.headers.get("authorization");
  const bearer =
    auth?.startsWith("Bearer ") ? auth.slice("Bearer ".length).trim() : null;
  const header = req.headers.get("x-webhook-token");
  return q === expected || bearer === expected || header === expected;
}

async function mediaUrlToBase64(
  url: string,
): Promise<{ base64: string; mediaType: string } | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(25_000) });
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") ?? "image/jpeg";
    const mediaType = ct.split(";")[0].trim();
    const buf = Buffer.from(await res.arrayBuffer());
    return { base64: buf.toString("base64"), mediaType };
  } catch {
    return null;
  }
}

/** Use GET in a browser to confirm ngrok → Next.js routing (Sendblue still uses POST). */
export async function GET() {
  return NextResponse.json({
    ok: true,
    path: "/api/webhooks/sendblue",
    hint: "Sendblue must POST JSON here. Open ngrok inspector at http://127.0.0.1:4040 to see requests.",
  });
}

export async function POST(req: NextRequest) {
  if (!verifyWebhookToken(req)) {
    debugWebhook("rejected: token mismatch");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("[sendblue webhook] Missing ANTHROPIC_API_KEY");
    return NextResponse.json(
      { error: "Missing ANTHROPIC_API_KEY on the server." },
      { status: 500 },
    );
  }

  let payload: SendblueInboundMessage;
  try {
    payload = (await req.json()) as SendblueInboundMessage;
  } catch {
    debugWebhook("invalid JSON body");
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  debugWebhook("received", {
    is_outbound: payload.is_outbound,
    status: payload.status,
    has_group_id: Boolean(payload.group_id),
    message_handle: payload.message_handle,
    keys: Object.keys(payload as object),
  });

  if (payload.is_outbound === true) {
    return new NextResponse("OK", { status: 200 });
  }

  if (payload.group_id) {
    debugWebhook("skipped: group message");
    return new NextResponse("OK", { status: 200 });
  }

  if (!rememberHandle(payload.message_handle)) {
    debugWebhook("skipped: duplicate message_handle");
    return new NextResponse("OK", { status: 200 });
  }

  const userNumber = payload.from_number ?? payload.number;
  const lineNumber =
    process.env.SENDBLUE_FROM_NUMBER?.trim() ||
    payload.sendblue_number ||
    payload.to_number;

  if (!userNumber || !lineNumber) {
    console.error("[sendblue webhook] Missing phone numbers", {
      userNumber: Boolean(userNumber),
      lineNumber: Boolean(lineNumber),
      sendblue_number: payload.sendblue_number,
      to_number: payload.to_number,
      from_number: payload.from_number,
    });
    return NextResponse.json(
      { error: "Missing from/to phone numbers in payload" },
      { status: 400 },
    );
  }

  const text = (payload.content ?? "").trim();
  const mediaUrl = (payload.media_url ?? "").trim();

  let imageBase64: string | null = null;
  let imageMediaType: string | null = null;
  if (mediaUrl) {
    const img = await mediaUrlToBase64(mediaUrl);
    if (img) {
      imageBase64 = img.base64;
      imageMediaType = img.mediaType;
    }
  }

  if (!text && !imageBase64) {
    await sendblueSendMessage({
      number: userNumber,
      from_number: lineNumber,
      content:
        "Send a text or photo and I’ll estimate nutrition and give quick tips.",
    }).catch(() => {});
    return new NextResponse("OK", { status: 200 });
  }

  const mode =
    imageBase64 && !text
      ? "meal_analysis"
      : text.toLowerCase().includes("which") &&
          (text.toLowerCase().includes("snack") ||
            text.toLowerCase().includes("option") ||
            text.toLowerCase().includes("better"))
        ? "recommendation"
        : imageBase64
          ? "meal_analysis"
          : "general";

  try {
    const data = await runNutritionAgent({
      message: text || (imageBase64 ? "Estimate nutrition for this image." : ""),
      mode,
      goal: "maintain",
      imageBase64,
      imageMediaType,
      dailyContext: {
        totalCalories: 0,
        totalProtein: 0,
        totalCarbs: 0,
        totalFat: 0,
        mealCount: 0,
      },
    });
    const reply = formatAssistantPayloadForSms(data);
    await sendblueSendMessage({
      number: userNumber,
      from_number: lineNumber,
      content: reply,
    });
    debugWebhook("reply sent");

    if (
      isSupabaseConfigured() &&
      data.type === "meal_analysis" &&
      data.should_log !== false
    ) {
      try {
        const sb = createSupabaseAdmin();
        const { data: prof } = await sb
          .from("profiles")
          .select("id")
          .eq("phone", normalizePhoneE164(userNumber))
          .maybeSingle();
        if (prof?.id) {
          await sb.from("meals").upsert(
            {
              id: randomUUID(),
              profile_id: prof.id as string,
              name: data.meal_name,
              calories: Math.round(data.estimated_calories),
              protein: Math.round(data.protein_g * 10) / 10,
              carbs: Math.round(data.carbs_g * 10) / 10,
              fat: Math.round(data.fat_g * 10) / 10,
              logged_at: new Date().toISOString(),
              source: "imessage",
            },
            { onConflict: "id" },
          );
        }
      } catch {
        /* best-effort */
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    console.error("[sendblue webhook] handler error", msg);
    try {
      await sendblueSendMessage({
        number: userNumber,
        from_number: lineNumber,
        content: `Sorry — I couldn’t process that (${msg}). Try again in a moment.`,
      });
    } catch (sendErr) {
      console.error("[sendblue webhook] failed to send error reply", sendErr);
    }
    // Always 2xx so Sendblue does not retry the same inbound event.
    return new NextResponse("OK", { status: 200 });
  }

  return new NextResponse("OK", { status: 200 });
}
