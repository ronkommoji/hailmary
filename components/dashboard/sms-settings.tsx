"use client";

import { Smartphone } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useHailMary } from "@/lib/hailmary-context";

export function SmsSettingsCard() {
  const { profile, setProfile, supabaseSync } = useHailMary();

  return (
    <Card className="border-border/60 shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Smartphone className="h-4 w-4" />
          SMS nudges
        </CardTitle>
        <CardDescription>
          Add your phone in E.164 (e.g. +14155551234) for evening protein and travel reminders via
          Sendblue. Requires Supabase sync{supabaseSync ? " (on)." : " (configure Supabase)."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          <Label htmlFor="dash-phone">Phone</Label>
          <Input
            id="dash-phone"
            type="tel"
            placeholder="+1…"
            value={profile.phone ?? ""}
            onChange={(e) => setProfile({ phone: e.target.value })}
          />
        </div>
      </CardContent>
    </Card>
  );
}
