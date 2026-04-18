import {
  BookOpen,
  Droplets,
  HeartPulse,
  Moon,
  Salad,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const topics = [
  {
    icon: Salad,
    title: "Protein isn’t optional",
    body:
      "Aim for enough protein to protect muscle — especially in a cut. Rough guide: ~0.7–1g per lb bodyweight for many active adults, but needs vary. Spread it across meals so synthesis stays humming all day.",
    accent: "text-blue-950 dark:text-blue-400",
  },
  {
    icon: HeartPulse,
    title: "Calories are the dial",
    body:
      "Macros matter, but energy balance is the big lever. A modest, sustainable deficit beats heroic restriction that snaps back. Track trends over weeks, not single days — your dashboard charts are built for that perspective.",
    accent: "text-rose-600",
  },
  {
    icon: BookOpen,
    title: "Carbs & fats are teammates",
    body:
      "Neither is “bad.” Carbs fuel hard training; fats support hormones and satiety. Pick the mix that keeps adherence high — the best plan is the one you’ll actually follow.",
    accent: "text-sky-600",
  },
  {
    icon: Droplets,
    title: "Hydration & fiber",
    body:
      "Water and fiber quietly improve fullness, digestion, and training feel. If you’re always hungry, bump high-volume foods (veg, fruit, soups) before reaching for the next tweak.",
    accent: "text-cyan-600",
  },
  {
    icon: Moon,
    title: "Sleep is a macro too",
    body:
      "Short sleep nudges hunger hormones and decision-making. Protecting sleep is one of the highest ROI “health hacks” — it makes every other choice easier.",
    accent: "text-violet-600",
  },
];

export default function LearnPage() {
  return (
    <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Learn</h1>
        <p className="mt-1 max-w-2xl text-muted-foreground">
          Short reads that pair with your logs — education, not diagnosis. Ask HailMary in
          Messages to go deeper on any topic.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {topics.map((t) => (
          <Card
            key={t.title}
            className="group border-border/60 shadow-sm transition hover:shadow-md"
          >
            <CardHeader className="flex flex-row items-start gap-3 space-y-0">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted ${t.accent}`}
              >
                <t.icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <CardTitle className="text-lg leading-snug">{t.title}</CardTitle>
                <CardDescription className="sr-only">Health concept</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed text-muted-foreground">{t.body}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-dashed bg-muted/30">
        <CardContent className="flex flex-col gap-2 py-6 text-center md:py-8">
          <p className="text-sm font-medium">Want this tailored to you?</p>
          <p className="text-sm text-muted-foreground">
            Finish <span className="font-medium text-foreground">/setup</span> in Messages so
            your coach knows your goal, weight band, and vibe.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
