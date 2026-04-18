import { NextRequest, NextResponse } from "next/server";
import { getOrCreateProfileByClientId } from "@/lib/db/sync";
import { getOAuthClient, syncCalendarForProfile } from "@/lib/google-calendar-sync";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { encryptSecret } from "@/lib/token-crypto";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const base = new URL(req.url).origin;
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const err = req.nextUrl.searchParams.get("error");

  if (err) {
    return NextResponse.redirect(new URL(`/dashboard?cal=${encodeURIComponent(err)}`, base));
  }
  if (!code || !state) {
    return NextResponse.json({ error: "Missing code or state" }, { status: 400 });
  }

  let parsed: { clientId: string; returnTo: string };
  try {
    parsed = JSON.parse(Buffer.from(state, "base64url").toString("utf8")) as {
      clientId: string;
      returnTo: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid state" }, { status: 400 });
  }

  try {
    const oauth2 = getOAuthClient();
    const { tokens } = await oauth2.getToken(code);
    if (!tokens.refresh_token) {
      return NextResponse.redirect(
        new URL(`${parsed.returnTo}?cal=no_refresh`, base),
      );
    }

    const row = await getOrCreateProfileByClientId(parsed.clientId);
    const sb = createSupabaseAdmin();
    await sb.from("google_oauth").upsert(
      {
        profile_id: row.id,
        refresh_token_enc: encryptSecret(tokens.refresh_token),
        access_token_enc: tokens.access_token
          ? encryptSecret(tokens.access_token)
          : null,
        token_expiry: tokens.expiry_date
          ? new Date(tokens.expiry_date).toISOString()
          : null,
        scope: tokens.scope ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "profile_id" },
    );

    await syncCalendarForProfile(row.id as string);

    return NextResponse.redirect(new URL(`${parsed.returnTo}?cal=connected`, base));
  } catch (e) {
    const msg = e instanceof Error ? e.message : "oauth_error";
    return NextResponse.redirect(
      new URL(`${parsed.returnTo}?cal=${encodeURIComponent(msg)}`, base),
    );
  }
}
