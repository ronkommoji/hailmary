import { google, type calendar_v3 } from "googleapis";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/token-crypto";

function getOAuthClient() {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  const redirect = process.env.GOOGLE_REDIRECT_URI;
  if (!id || !secret || !redirect) {
    throw new Error("Missing GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, or GOOGLE_REDIRECT_URI");
  }
  return new google.auth.OAuth2(id, secret, redirect);
}

function eventWindow(ev: calendar_v3.Schema$Event): { startIso: string; endIso: string } {
  if (ev.start?.dateTime && ev.end?.dateTime) {
    return { startIso: ev.start.dateTime, endIso: ev.end.dateTime };
  }
  if (ev.start?.date) {
    const s = `${ev.start.date}T00:00:00.000Z`;
    const endDate = ev.end?.date ?? ev.start.date;
    const e = `${endDate}T00:00:00.000Z`;
    return { startIso: s, endIso: e };
  }
  throw new Error("event has no start");
}

export async function syncCalendarForProfile(profileId: string): Promise<number> {
  const sb = createSupabaseAdmin();
  const { data: oauth, error: oErr } = await sb
    .from("google_oauth")
    .select("*")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (oErr) throw oErr;
  if (!oauth) return 0;

  const refresh = decryptSecret(oauth.refresh_token_enc as string);
  const oauth2 = getOAuthClient();
  oauth2.setCredentials({ refresh_token: refresh });
  const cal = google.calendar({ version: "v3", auth: oauth2 });
  const timeMin = new Date().toISOString();
  const timeMax = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  const res = await cal.events.list({
    calendarId: "primary",
    timeMin,
    timeMax,
    singleEvents: true,
    maxResults: 250,
  });

  const items = res.data.items ?? [];
  let n = 0;
  for (const ev of items) {
    if (!ev.id) continue;
    try {
      const { startIso, endIso } = eventWindow(ev);
      const { error: uErr } = await sb.from("calendar_events").upsert(
        {
          profile_id: profileId,
          google_event_id: ev.id,
          starts_at: startIso,
          ends_at: endIso,
          summary: ev.summary ?? "",
          location: ev.location ?? null,
          synced_at: new Date().toISOString(),
        },
        { onConflict: "profile_id,google_event_id" },
      );
      if (!uErr) n += 1;
    } catch {
      /* skip malformed */
    }
  }
  return n;
}

export async function syncAllConnectedCalendars(): Promise<{ profiles: number; eventsUpserted: number }> {
  const sb = createSupabaseAdmin();
  const { data: rows, error } = await sb.from("google_oauth").select("profile_id");
  if (error) throw error;
  let eventsUpserted = 0;
  for (const r of rows ?? []) {
    eventsUpserted += await syncCalendarForProfile(r.profile_id as string);
  }
  return { profiles: (rows ?? []).length, eventsUpserted };
}

export { getOAuthClient };
