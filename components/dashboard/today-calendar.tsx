"use client";

import { Calendar } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useHailMary } from "@/lib/hailmary-context";

type CalEvent = {
  id: string;
  startsAt: string;
  endsAt: string;
  summary: string;
  location: string | null;
};

function formatRange(startIso: string, endIso: string) {
  try {
    const s = new Date(startIso);
    const e = new Date(endIso);
    const opts: Intl.DateTimeFormatOptions = {
      hour: "numeric",
      minute: "2-digit",
    };
    return `${s.toLocaleTimeString(undefined, opts)} – ${e.toLocaleTimeString(undefined, opts)}`;
  } catch {
    return "";
  }
}

export function TodayCalendarCard() {
  const { clientId, supabaseSync } = useHailMary();
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/calendar/today?clientId=${encodeURIComponent(clientId)}`,
        );
        const j = (await res.json()) as { events?: CalEvent[] };
        if (!cancelled && Array.isArray(j.events)) setEvents(j.events);
      } catch {
        if (!cancelled) setEvents([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clientId, supabaseSync]);

  const connectHref = `/api/auth/google?clientId=${encodeURIComponent(clientId)}&returnTo=${encodeURIComponent("/dashboard")}`;

  return (
    <Card className="border-border/60 shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Calendar className="h-4 w-4 text-blue-950 dark:text-blue-400" />
          Today&apos;s schedule
        </CardTitle>
        <CardDescription>
          Events from Google Calendar for your local day. Connect once to sync.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <a
          href={connectHref}
          className="inline-flex h-8 items-center justify-center rounded-md border border-input bg-background px-3 text-xs font-medium shadow-sm hover:bg-accent hover:text-accent-foreground"
        >
          Connect Google Calendar
        </a>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading events…</p>
        ) : events.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No events for today yet, or calendar isn&apos;t connected. Use Connect above after
            setting up Supabase.
          </p>
        ) : (
          <ul className="space-y-2">
            {events.map((e) => (
              <li
                key={e.id}
                className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2.5 text-sm"
              >
                <p className="font-medium leading-snug">{e.summary || "(No title)"}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatRange(e.startsAt, e.endsAt)}
                  {e.location ? ` · ${e.location}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
