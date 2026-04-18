import { NextRequest, NextResponse } from "next/server";
import { getOAuthClient } from "@/lib/google-calendar-sync";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const clientId = req.nextUrl.searchParams.get("clientId");
  const returnTo = req.nextUrl.searchParams.get("returnTo") ?? "/dashboard";
  if (!clientId) {
    return NextResponse.json({ error: "clientId required" }, { status: 400 });
  }

  const id = process.env.GOOGLE_CLIENT_ID;
  const redirect = process.env.GOOGLE_REDIRECT_URI;
  if (!id || !redirect) {
    return NextResponse.json(
      { error: "Google OAuth not configured (GOOGLE_CLIENT_ID / GOOGLE_REDIRECT_URI)" },
      { status: 503 },
    );
  }

  const state = Buffer.from(
    JSON.stringify({ clientId, returnTo }),
    "utf8",
  ).toString("base64url");

  const oauth2 = getOAuthClient();
  const url = oauth2.generateAuthUrl({
    access_type: "offline",
    scope: ["https://www.googleapis.com/auth/calendar.readonly"],
    prompt: "consent",
    state,
  });

  return NextResponse.redirect(url);
}
