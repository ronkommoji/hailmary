import { getDayBoundsUtc, getLocalDateKey, getLocalHour } from "@/lib/day-bounds";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { sendblueSendMessage } from "@/lib/sendblue";

const DEFAULT_PROTEIN_TARGET = 120;

const TRAVEL_HINT =
  /flight|travel|boarding|✈|trip to|\bSFO\b|\bLAX\b|\bJFK\b|airport|flying to/i;

export async function runEveningProteinNudges(): Promise<{ sent: number; note?: string }> {
  const line = process.env.SENDBLUE_FROM_NUMBER?.trim();
  if (!line) return { sent: 0, note: "missing SENDBLUE_FROM_NUMBER" };

  const sb = createSupabaseAdmin();
  const { data: profiles, error } = await sb
    .from("profiles")
    .select("*")
    .eq("opt_in_proactive", true)
    .not("phone", "is", null);
  if (error) throw error;

  let sent = 0;
  for (const p of profiles ?? []) {
    const tz = (p.timezone as string) || "America/Los_Angeles";
    if (getLocalHour(tz) !== 20) continue;

    const target =
      p.protein_target_g != null
        ? Number(p.protein_target_g)
        : DEFAULT_PROTEIN_TARGET;

    const { startUtc, endUtc } = getDayBoundsUtc(tz);
    const { data: meals } = await sb
      .from("meals")
      .select("protein")
      .eq("profile_id", p.id)
      .gte("logged_at", startUtc.toISOString())
      .lte("logged_at", endUtc.toISOString());

    const totalP = (meals ?? []).reduce(
      (acc, m) => acc + Number((m as { protein: number }).protein),
      0,
    );
    if (totalP >= target) continue;

    const dateKey = getLocalDateKey(tz);
    const nudgeKey = `evening_protein_${dateKey}`;
    const { data: existing } = await sb
      .from("nudge_log")
      .select("id")
      .eq("profile_id", p.id)
      .eq("nudge_key", nudgeKey)
      .maybeSingle();
    if (existing) continue;

    const name = String(p.display_name ?? "").trim();
    const msg = `Hey${name ? ` ${name}` : ""} — day’s winding down. You’re at ${Math.round(totalP)}g protein (goal ~${Math.round(target)}g). If you’re short: Greek yogurt + protein powder, or a quick chicken/turkey wrap.`;

    await sendblueSendMessage({
      number: p.phone as string,
      from_number: line,
      content: msg,
    });
    await sb.from("nudge_log").insert({
      profile_id: p.id,
      nudge_key: nudgeKey,
      channel: "sms",
    });
    sent += 1;
  }
  return { sent };
}

export async function runPreEventTravelNudges(): Promise<{ sent: number; note?: string }> {
  const line = process.env.SENDBLUE_FROM_NUMBER?.trim();
  if (!line) return { sent: 0, note: "missing SENDBLUE_FROM_NUMBER" };

  const sb = createSupabaseAdmin();
  const now = new Date();
  const soon = new Date(now.getTime() + 2 * 60 * 60 * 1000);

  const { data: profiles, error } = await sb
    .from("profiles")
    .select("*")
    .eq("opt_in_proactive", true)
    .not("phone", "is", null);
  if (error) throw error;

  let sent = 0;
  for (const p of profiles ?? []) {
    const tz = (p.timezone as string) || "America/Los_Angeles";
    const { data: evs } = await sb
      .from("calendar_events")
      .select("*")
      .eq("profile_id", p.id)
      .gte("starts_at", now.toISOString())
      .lte("starts_at", soon.toISOString());

    for (const ev of evs ?? []) {
      const blob = `${(ev as { summary?: string }).summary ?? ""} ${(ev as { location?: string }).location ?? ""}`;
      if (!TRAVEL_HINT.test(blob)) continue;

      const gid = (ev as { google_event_id: string }).google_event_id;
      const nudgeKey = `pre_event_${gid}_${getLocalDateKey(tz)}`;
      const { data: existing } = await sb
        .from("nudge_log")
        .select("id")
        .eq("profile_id", p.id)
        .eq("nudge_key", nudgeKey)
        .maybeSingle();
      if (existing) continue;

      const summary = (ev as { summary?: string }).summary?.slice(0, 80) ?? "your plans";
      const msg = `Heads up — "${summary}" is coming up. Try a protein-forward meal before you go if you haven’t eaten yet. Safe travels.`;

      await sendblueSendMessage({
        number: p.phone as string,
        from_number: line,
        content: msg,
      });
      await sb.from("nudge_log").insert({
        profile_id: p.id,
        nudge_key: nudgeKey,
        channel: "sms",
      });
      sent += 1;
    }
  }
  return { sent };
}
